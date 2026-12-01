import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {cloudinaryConfig,createCloudinaryPhotos,decodePhoto,MAX_PHOTO_BYTES,signCloudinary} from './cloudinaryPhotos.js';

const env={CLOUDINARY_CLOUD_NAME:'synthetic-photos',CLOUDINARY_API_KEY:'synthetic-key',CLOUDINARY_API_SECRET:'synthetic-secret'};
const publicId='saraldocs/profile-photos/00000000-0000-4000-8000-000000000001/00000000-0000-4000-8000-000000000002';
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a6GQAAAAASUVORK5CYII=','base64');
const body={image:`data:image/png;base64,${png.toString('base64')}`};
function response(overrides={}) {
  return {public_id:publicId,version:123,signature:signCloudinary({public_id:publicId,version:123},env.CLOUDINARY_API_SECRET),resource_type:'image',format:'webp',width:512,height:512,...overrides};
}

test('Cloudinary signatures sort parameters and append the server secret',()=>{
  assert.equal(signCloudinary({timestamp:123,public_id:'sample'},'secret'),createHash('sha1').update('public_id=sample&timestamp=123secret').digest('hex'));
  assert.equal(cloudinaryConfig({}),null);
  assert.equal(cloudinaryConfig({...env,CLOUDINARY_CLOUD_NAME:'cloud/other'}),null);
});

test('photo decoding accepts supported bytes and rejects URLs, SVG, spoofed MIME, malformed base64 and oversized files',()=>{
  assert.deepEqual(decodePhoto(body),{bytes:png,mime:'image/png'});
  for(const [mime,bytes] of [['image/jpeg',Buffer.from([255,216,255,224])],['image/webp',Buffer.from('RIFF0000WEBP')]])assert.equal(decodePhoto({image:`data:${mime};base64,${bytes.toString('base64')}`}).mime,mime);
  for(const input of [null,{}, {...body,userId:'other'}, {image:'https://example.invalid/photo.png'}, {image:'data:image/svg+xml;base64,PHN2Zz4='},{image:`data:image/jpeg;base64,${png.toString('base64')}`},{image:'data:image/png;base64,AAAA='},{image:'data:image/png;base64,%%%%'}])assert.throws(()=>decodePhoto(input),{status:400,code:'invalid_photo'});
  assert.throws(()=>decodePhoto({image:`data:image/png;base64,${Buffer.alloc(MAX_PHOTO_BYTES+1).toString('base64')}`}),error=>[400,413].includes(error.status));
});

test('upload signs the fixed Cloudinary endpoint and only returns a verified, derived image URL',async()=>{
  let calls=0;
  const storage=createCloudinaryPhotos({env,fetchImpl:async(url,options)=>{
    calls++;assert.equal(url,'https://api.cloudinary.com/v1_1/synthetic-photos/image/upload');assert.equal(options.redirect,'error');
    const form=options.body,fields=Object.fromEntries([...form.entries()].filter(([key])=>!['file','api_key','signature'].includes(key)));
    assert.equal(form.get('signature'),signCloudinary(fields,env.CLOUDINARY_API_SECRET));assert.equal(form.get('api_key'),env.CLOUDINARY_API_KEY);
    assert.equal(fields.overwrite,'false');assert.equal(fields.allowed_formats,'jpg,png,webp');assert.match(fields.transformation,/c_fill.*h_512,w_512\/f_webp/);
    assert.equal(form.get('file').type,'image/png');assert.deepEqual(Buffer.from(await form.get('file').arrayBuffer()),png);
    return Response.json(response({secure_url:'https://untrusted.invalid/ignore-this'}));
  }});
  assert.deepEqual(await storage.upload(decodePhoto(body),publicId),{publicId,cloudName:'synthetic-photos',url:`https://res.cloudinary.com/synthetic-photos/image/upload/v123/${publicId}.webp`});
  assert.equal(calls,1);
  await assert.rejects(storage.upload(decodePhoto(body),'another-app/photo'),{status:400});assert.equal(calls,1);
});

test('upload rejects forged or malformed provider responses and sanitizes provider errors',async()=>{
  for(const invalid of [{signature:'0'.repeat(40)},{signature:'bad'},{version:0},{version:'123'},{public_id:publicId+'x'},{resource_type:'raw'},{format:'svg'},{width:800}]){
    const storage=createCloudinaryPhotos({env,fetchImpl:async()=>Response.json(response(invalid))});
    await assert.rejects(storage.upload(decodePhoto(body),publicId),{status:502,code:'invalid_photo_response'});
  }
  for(const [status,expected] of [[400,400],[401,503],[500,503]]){
    const storage=createCloudinaryPhotos({env,fetchImpl:async()=>Response.json({error:{message:'provider-secret-and-private-details'}},{status})});
    await assert.rejects(storage.upload(decodePhoto(body),publicId),error=>error.status===expected&&!error.message.includes('provider-secret'));
  }
  await assert.rejects(createCloudinaryPhotos({env,fetchImpl:async()=>{throw new Error('private-network-details');}}).upload(decodePhoto(body),publicId),error=>error.status===503&&!error.message.includes('private-network'));
  await assert.rejects(createCloudinaryPhotos({env:{},fetchImpl:async()=>assert.fail('must not send a request')}).upload(decodePhoto(body),publicId),{status:503,code:'photo_storage_not_configured'});
});

test('destroy signs invalidation and refuses assets outside the configured namespace or cloud',async()=>{
  let calls=0;
  const storage=createCloudinaryPhotos({env,fetchImpl:async(url,options)=>{
    calls++;assert.equal(url,'https://api.cloudinary.com/v1_1/synthetic-photos/image/destroy');
    const fields=Object.fromEntries([...options.body.entries()].filter(([key])=>!['api_key','signature'].includes(key)));
    assert.equal(fields.invalidate,'true');assert.equal(options.body.get('signature'),signCloudinary(fields,env.CLOUDINARY_API_SECRET));
    return Response.json({result:calls===1?'ok':'not found'});
  }});
  await storage.destroy({publicId,cloudName:'synthetic-photos'});await storage.destroy({publicId,cloudName:'synthetic-photos'});
  await assert.rejects(storage.destroy({publicId,cloudName:'another-cloud'}));await assert.rejects(storage.destroy({publicId:'another-app/photo',cloudName:'synthetic-photos'}));assert.equal(calls,2);
});
