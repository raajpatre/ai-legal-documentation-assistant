// Imported only by the disposable E2E process; production never imports this module.
import assert from 'node:assert/strict';
import {signCloudinary,validAsset} from '../storage/cloudinaryPhotos.js';

const cloud='synthetic-profile-photos',key='synthetic-key',secret='synthetic-photo-secret';
assert.equal(process.env.NODE_ENV,'test');
assert.equal(process.env.CLOUDINARY_CLOUD_NAME,cloud);
assert.equal(process.env.CLOUDINARY_API_KEY,key);
assert.equal(process.env.CLOUDINARY_API_SECRET,secret);
const originalFetch=globalThis.fetch;
let version=100;
globalThis.fetch=async(input,options)=>{
  const url=String(input),prefix=`https://api.cloudinary.com/v1_1/${cloud}/image/`;
  if(!url.startsWith(prefix))return originalFetch(input,options);
  assert.equal(options.method,'POST');assert.equal(options.redirect,'error');
  const form=options.body,fields=Object.fromEntries([...form.entries()].filter(([name])=>!['file','api_key','signature'].includes(name)));
  assert.equal(form.get('api_key'),key);assert.equal(form.get('signature'),signCloudinary(fields,secret));assert.ok(validAsset(fields.public_id));
  if(url===`${prefix}destroy`){assert.equal(fields.invalidate,'true');return Response.json({result:'ok'});}
  assert.equal(url,`${prefix}upload`);assert.equal(fields.overwrite,'false');assert.equal(fields.allowed_formats,'jpg,png,webp');
  assert.equal(fields.transformation,'c_fill,g_auto,h_512,w_512/f_webp,q_auto,fl_strip_profile');
  assert.equal(form.get('file').type,'image/png');assert.equal(Buffer.from(await form.get('file').arrayBuffer()).subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  const current=++version;
  return Response.json({public_id:fields.public_id,version:current,signature:signCloudinary({public_id:fields.public_id,version:current},secret),resource_type:'image',format:'webp',width:512,height:512});
};
