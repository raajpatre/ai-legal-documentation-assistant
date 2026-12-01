import 'dotenv/config';
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import pg from 'pg';
import {PrismaClient} from '@prisma/client';
import {PrismaPg} from '@prisma/adapter-pg';
import express from 'express';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import {createProfilePhotoRouter} from '../routes/profilePhotoRoutes.js';
import {createAuthRouter} from '../routes/authRoutes.js';
import {signToken} from '../middlewares/authMiddleware.js';
import {requestSecurity} from '../security/requestSecurity.js';
import {drainProfilePhotoCleanup,saveProfilePhoto,removeProfilePhoto} from './profilePhotoService.js';
import {expertDirectory} from './expertDirectoryService.js';
import {changeUserRole,deleteUserAccount} from './userAdministrationService.js';

const body={image:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a6GQAAAAASUVORK5CYII='};
test('profile photos enforce ownership and roles, persist atomically, and durably clean up Cloudinary assets',{
  skip:process.env.RUN_DATABASE_TESTS!=='true'&&'Enable RUN_DATABASE_TESTS',
},async t=>{
  const schema=`photo_test_${randomUUID().replaceAll('-','')}`,sql=new pg.Client({connectionString:process.env.DATABASE_URL});
  await sql.connect();let db;
  try {
    await sql.query(`CREATE SCHEMA "${schema}"`);
    const url=new URL(process.env.DATABASE_URL);url.searchParams.set('schema',schema);
    await promisify(execFile)(process.execPath,['src/scripts/setupDb.js'],{cwd:new URL('../../',import.meta.url),env:{...process.env,DATABASE_URL:url.toString()},timeout:30000});
    db=new PrismaClient({adapter:new PrismaPg({connectionString:process.env.DATABASE_URL,options:'-c timezone=UTC'},{schema})});
    const admin=await db.user.findUnique({where:{email:'admin@saraldocs.in'}}),expert=await db.user.findUnique({where:{email:'advocate.priya@saraldocs.in'}});
    const clientRole=await db.role.findUnique({where:{roleName:'CLIENT'}}),adminRole=await db.role.findUnique({where:{roleName:'ADMIN'}});
    const client=()=>db.user.create({data:{fullName:'Synthetic Photo Client',email:`${randomUUID()}@synthetic.invalid`,passwordHash:'not-a-login-hash',userRoles:{create:{roleId:clientRole.roleId}}}});
    const uploaded=[],destroyed=[];
    const storage={config:()=>({cloudName:'synthetic-photos'}),upload:async(file,publicId)=>{
      assert.equal(file.mime,'image/png');const photo={publicId,cloudName:'synthetic-photos',url:`https://res.cloudinary.com/synthetic-photos/image/upload/v123/${publicId}.webp`};uploaded.push(photo);return photo;
    },destroy:async asset=>{destroyed.push(asset.publicId);}};

    await t.test('saving persists only the authenticated owner URL and replacing queues the previous asset',async()=>{
      const user=await client(),first=await saveProfilePhoto(user.userId,body,{db,storage});
      let row=await db.profilePhoto.findUnique({where:{userId:user.userId}});
      assert.equal(first.profilePhotoUrl,row.url);assert.equal(await db.profilePhotoDeletion.count({where:{publicId:row.publicId}}),0);
      const old=row.publicId,second=await saveProfilePhoto(user.userId,body,{db,storage});
      row=await db.profilePhoto.findUnique({where:{userId:user.userId}});assert.notEqual(first.profilePhotoUrl,second.profilePhotoUrl);
      assert.equal(await db.profilePhotoDeletion.count({where:{publicId:old}}),1);
      await drainProfilePhotoCleanup({db,storage});assert.ok(destroyed.includes(old));assert.ok(!destroyed.includes(row.publicId));
      assert.deepEqual(await removeProfilePhoto(user.userId,{db}),{profilePhotoUrl:null});assert.equal(await db.profilePhoto.count({where:{userId:user.userId}}),0);
      assert.equal(await db.profilePhotoDeletion.count({where:{publicId:row.publicId}}),1);await drainProfilePhotoCleanup({db,storage});assert.ok(destroyed.includes(row.publicId));
      const audit=JSON.stringify(await db.auditLog.findMany({where:{userId:user.userId}}));assert.ok(!audit.includes('base64'));assert.ok(!audit.includes('synthetic-secret'));
    });

    await t.test('admin and unknown roles cannot upload or remove, and missing credentials do not create jobs',async()=>{
      const user=await client(),before=uploaded.length;
      await assert.rejects(saveProfilePhoto(admin.userId,body,{db,storage}),{status:403});await assert.rejects(removeProfilePhoto(admin.userId,{db}),{status:403});
      await assert.rejects(saveProfilePhoto(user.userId,body,{db,storage:{config:()=>null}}),{status:503,code:'photo_storage_not_configured'});
      await assert.rejects(saveProfilePhoto(user.userId,{...body,userId:admin.userId},{db,storage}),{status:400});assert.equal(uploaded.length,before);
      assert.equal(await db.profilePhotoDeletion.count(),0);
    });

    await t.test('verified expert photos are included in the directory',async()=>{
      const saved=await saveProfilePhoto(expert.userId,body,{db,storage});
      assert.equal((await expertDirectory({db})).find(row=>row.userId===expert.userId).profilePhotoUrl,saved.profilePhotoUrl);
    });

    await t.test('provider failure retains a durable cleanup job and a retry never deletes an active photo',async()=>{
      const user=await client();let abandoned;
      await assert.rejects(saveProfilePhoto(user.userId,body,{db,storage:{...storage,upload:async(_file,id)=>{abandoned=id;throw new Error('Synthetic transport failure');}}}));
      const job=await db.profilePhotoDeletion.findFirst({where:{publicId:abandoned}});assert.ok(job);
      await drainProfilePhotoCleanup({db,storage:{...storage,destroy:async()=>{throw new Error('Synthetic unavailable');}}});
      const retry=await db.profilePhotoDeletion.findUnique({where:{cleanupId:job.cleanupId}});assert.equal(retry.attempts,1);assert.ok(retry.nextAttemptAt>Date.now());
      await db.profilePhotoDeletion.update({where:{cleanupId:job.cleanupId},data:{nextAttemptAt:new Date(0)}});await drainProfilePhotoCleanup({db,storage});assert.ok(destroyed.includes(abandoned));
      const active=await db.profilePhoto.findUnique({where:{userId:expert.userId}});await db.profilePhotoDeletion.create({data:{publicId:active.publicId,cloudName:active.cloudName}});
      await drainProfilePhotoCleanup({db,storage});assert.ok(!destroyed.includes(active.publicId));assert.ok(await db.profilePhoto.findUnique({where:{userId:expert.userId}}));
    });

    await t.test('an audit failure rolls back the photo and preserves cleanup for the uncommitted upload',async()=>{
      const user=await client();await saveProfilePhoto(user.userId,body,{db,storage});const original=await db.profilePhoto.findUnique({where:{userId:user.userId}});
      await sql.query(`CREATE FUNCTION "${schema}".fail_photo_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.action='PROFILE_PHOTO_UPDATED' THEN RAISE EXCEPTION 'Synthetic audit failure'; END IF; RETURN NEW; END $$`);
      await sql.query(`CREATE TRIGGER fail_photo_audit BEFORE INSERT ON "${schema}".audit_logs FOR EACH ROW EXECUTE FUNCTION "${schema}".fail_photo_audit()`);
      try {await assert.rejects(saveProfilePhoto(user.userId,body,{db,storage}));assert.equal((await db.profilePhoto.findUnique({where:{userId:user.userId}})).publicId,original.publicId);assert.ok(await db.profilePhotoDeletion.findFirst({where:{publicId:uploaded.at(-1).publicId}}));}
      finally {await sql.query(`DROP TRIGGER fail_photo_audit ON "${schema}".audit_logs`);}
      await drainProfilePhotoCleanup({db,storage});assert.ok(!destroyed.includes(original.publicId));
    });

    await t.test('two concurrent saves reject the stale change and clean up only the losing upload',async()=>{
      const user=await client();let started=0,release;const ready=new Promise(resolve=>{release=resolve;});
      const concurrent={...storage,upload:async(...args)=>{const photo=await storage.upload(...args);if(++started===2)release();await ready;return photo;}};
      const result=await Promise.allSettled([saveProfilePhoto(user.userId,body,{db,storage:concurrent}),saveProfilePhoto(user.userId,body,{db,storage:concurrent})]);
      assert.equal(result.filter(row=>row.status==='fulfilled').length,1);assert.equal(result.find(row=>row.status==='rejected').reason.status,409);
      const active=await db.profilePhoto.findUnique({where:{userId:user.userId}});await drainProfilePhotoCleanup({db,storage});assert.ok(!destroyed.includes(active.publicId));
    });

    await t.test('role changes while uploading are rechecked and failed uploads remain queued for cleanup',async()=>{
      const user=await client();let pending;
      const changing={...storage,upload:async(...args)=>{const photo=await storage.upload(...args);pending=photo.publicId;await db.userRole.update({where:{userId:user.userId},data:{roleId:adminRole.roleId}});return photo;}};
      await assert.rejects(saveProfilePhoto(user.userId,body,{db,storage:changing}),{status:403});assert.equal(await db.profilePhoto.count({where:{userId:user.userId}}),0);assert.equal(await db.profilePhotoDeletion.count({where:{publicId:pending}}),1);
      await drainProfilePhotoCleanup({db,storage});assert.ok(destroyed.includes(pending));
    });

    await t.test('promotion to admin removes the former photo and queues its asset',async()=>{
      const user=await client();await saveProfilePhoto(user.userId,body,{db,storage});const photo=await db.profilePhoto.findUnique({where:{userId:user.userId}});
      await changeUserRole(admin.userId,user.userId,{role:'ADMIN',confirmEmail:user.email},{db});assert.equal(await db.profilePhoto.count({where:{userId:user.userId}}),0);assert.equal(await db.profilePhotoDeletion.count({where:{publicId:photo.publicId}}),1);
      await drainProfilePhotoCleanup({db,storage});assert.ok(destroyed.includes(photo.publicId));
    });

    await t.test('account deletion queues the photo before retiring the user',async()=>{
      const user=await client();await saveProfilePhoto(user.userId,body,{db,storage});const photo=await db.profilePhoto.findUnique({where:{userId:user.userId}});
      await deleteUserAccount(admin.userId,user.userId,{confirmEmail:user.email},{db});assert.equal(await db.profilePhoto.count({where:{userId:user.userId}}),0);assert.equal(await db.profilePhotoDeletion.count({where:{publicId:photo.publicId}}),1);
      await drainProfilePhotoCleanup({db,storage});assert.ok(destroyed.includes(photo.publicId));
    });

    await t.test('HTTP routes enforce login, cookie CSRF, server role checks and current-user-only updates',async()=>{
      const user=await client(),cookie=`saraldocs_token=${signToken(user)}`,adminCookie=`saraldocs_token=${signToken(admin)}`,origin='http://127.0.0.1:5173';
      const app=express();app.use(cookieParser(),requestSecurity({NODE_ENV:'test',CLIENT_URL:origin}));app.use('/api/me/photo',createProfilePhotoRouter({db,storage}));app.use(express.json({limit:'128kb'}));app.use('/api',createAuthRouter({db}));app.use((error,_req,res,_next)=>res.status(error.status||500).json({error:'Invalid request'}));
      assert.equal((await request(app).get('/api/me/photo')).status,401);
      for(const method of ['get','put','delete'])assert.equal((await request(app)[method]('/api/me/photo').set('Cookie',adminCookie).set('Origin',origin).send(method==='put'?body:undefined)).status,403);
      assert.equal((await request(app).put('/api/me/photo').set('Cookie',cookie).send(body)).status,403);
      assert.equal((await request(app).put('/api/me/photo').set('Cookie',cookie).set('Origin','https://untrusted.invalid').send(body)).status,403);
      const config=await request(app).get('/api/me/photo').set('Cookie',cookie);assert.equal(config.status,200);assert.deepEqual(Object.keys(config.body).sort(),['configured','maxBytes','mimeTypes']);
      assert.equal((await request(app).put('/api/me/photo').set('Cookie',cookie).set('Origin',origin).send({...body,userId:admin.userId})).status,400);
      const saved=await request(app).put('/api/me/photo').set('Cookie',cookie).set('Origin',origin).send(body);assert.equal(saved.status,200,saved.text);assert.match(saved.headers['cache-control'],/no-store/);
      assert.equal((await request(app).get('/api/me').set('Cookie',cookie)).body.user.profilePhotoUrl,saved.body.profilePhotoUrl);
      const updated=await request(app).put('/api/me').set('Cookie',cookie).set('Origin',origin).send({fullName:'Updated Synthetic Photo Client'});assert.equal(updated.status,200);assert.equal(updated.body.user.profilePhotoUrl,saved.body.profilePhotoUrl);
      assert.equal((await request(app).delete('/api/me/photo').set('Cookie',cookie).set('Origin',origin)).status,200);
      assert.equal((await request(app).get('/api/me').set('Cookie',cookie)).body.user.profilePhotoUrl,null);
    });
  } finally {
    if(db)await db.$disconnect();await sql.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);await sql.end();
  }
});
