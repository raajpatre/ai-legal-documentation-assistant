import {createHash,timingSafeEqual} from 'node:crypto';
export const MAX_PHOTO_BYTES=5*1024*1024;
export const PHOTO_TYPES=['image/jpeg','image/png','image/webp'];
export const PHOTO_NAMESPACE='saraldocs/profile-photos';
export function photoError(message,status=503,code='photo_storage_unavailable'){return Object.assign(new Error(message),{status,code});}
export function cloudinaryConfig(env=process.env){
 const cloudName=env.CLOUDINARY_CLOUD_NAME?.trim(),apiKey=env.CLOUDINARY_API_KEY?.trim(),apiSecret=env.CLOUDINARY_API_SECRET?.trim();
 if(!cloudName||!apiKey||!apiSecret)return null;
 if(!/^[a-zA-Z0-9_-]+$/.test(cloudName)||!/^[a-zA-Z0-9_-]+$/.test(apiKey))return null;
 return {cloudName,apiKey,apiSecret};
}
export function signCloudinary(params,secret){return createHash('sha1').update(Object.keys(params).sort().map(key=>`${key}=${params[key]}`).join('&')+secret).digest('hex');}
export function validAsset(publicId){return /^saraldocs\/profile-photos\/[0-9a-f-]{36}\/[0-9a-f-]{36}$/.test(publicId||'');}
export function decodePhoto(body){
 if(!body||Object.keys(body).length!==1||typeof body.image!=='string'||body.image.length>Math.ceil(MAX_PHOTO_BYTES/3)*4+64)throw photoError('Choose a JPEG, PNG or WebP photo up to 5 MB.',400,'invalid_photo');
 const match=/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(body.image);
 if(!match)throw photoError('Choose a JPEG, PNG or WebP photo.',400,'invalid_photo');
 const bytes=Buffer.from(match[2],'base64');
 if(bytes.length>MAX_PHOTO_BYTES)throw photoError('Choose a photo smaller than 5 MB.',413,'photo_too_large');
 if(bytes.toString('base64')!==match[2])throw photoError('The photo data is invalid. Choose the file again.',400,'invalid_photo');
 const mime=match[1];const valid=mime==='image/png'?bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])):mime==='image/jpeg'?bytes[0]===255&&bytes[1]===216&&bytes[2]===255:bytes.subarray(0,4).toString()==='RIFF'&&bytes.subarray(8,12).toString()==='WEBP';
 if(!valid)throw photoError('The file content does not match a supported photo format.',400,'invalid_photo');
 return {bytes,mime};
}
export function createCloudinaryPhotos({env=process.env,fetchImpl=fetch}={}){
 const config=()=>cloudinaryConfig(env);
 async function request(action,params,file){
  const c=config();if(!c)throw photoError('Photo storage is not connected yet.',503,'photo_storage_not_configured');
  const fields={...params,timestamp:String(Math.floor(Date.now()/1000))};const form=new FormData();for(const [key,value] of Object.entries(fields))form.set(key,String(value));form.set('api_key',c.apiKey);form.set('signature',signCloudinary(fields,c.apiSecret));if(file)form.set('file',new Blob([file.bytes],{type:file.mime}),'profile-photo');
  let response;try{response=await fetchImpl(`https://api.cloudinary.com/v1_1/${c.cloudName}/image/${action}`,{method:'POST',body:form,signal:AbortSignal.timeout(action==='destroy'?5000:20000),redirect:'error'});}catch{throw photoError('Photo storage could not be reached. Please try again.');}
  const data=await response.json().catch(()=>null);
  if(!response.ok){if(response.status===400&&action==='upload')throw photoError('This file could not be read as a photo. Try another JPEG, PNG or WebP image.',400,'invalid_photo');throw photoError('Photo storage is temporarily unavailable. Please try again.');}
  return {data,c};
 }
 return {config,
  async upload(file,publicId){
   if(!validAsset(publicId))throw photoError('Invalid photo destination.',400,'invalid_photo');
   const {data,c}=await request('upload',{public_id:publicId,overwrite:'false',allowed_formats:'jpg,png,webp',transformation:'c_fill,g_auto,h_512,w_512/f_webp,q_auto,fl_strip_profile'},file);
   const expected=data&&signCloudinary({public_id:publicId,version:String(data.version)},c.apiSecret);
   if(!data||data.public_id!==publicId||data.resource_type!=='image'||data.format!=='webp'||data.width!==512||data.height!==512||!Number.isSafeInteger(data.version)||data.version<=0||typeof data.signature!=='string'||!/^[a-f0-9]{40}$/.test(data.signature)||!timingSafeEqual(Buffer.from(data.signature),Buffer.from(expected)))throw photoError('Photo storage returned an invalid response. Please try again.',502,'invalid_photo_response');
   return {publicId,cloudName:c.cloudName,url:`https://res.cloudinary.com/${c.cloudName}/image/upload/v${data.version}/${publicId}.webp`};
  },
  async destroy(asset){
   if(!validAsset(asset.publicId)||asset.cloudName!==config()?.cloudName)throw photoError('Photo cleanup belongs to another storage environment.');
   const {data}=await request('destroy',{public_id:asset.publicId,invalidate:'true'});
   if(!['ok','not found'].includes(data?.result))throw photoError('Photo cleanup could not be confirmed.');
  },
 };
}
