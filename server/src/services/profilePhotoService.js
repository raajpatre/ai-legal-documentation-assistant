import {randomUUID} from 'node:crypto';
import {prisma} from '../lib/db.js';
import {serializable} from './draftStateService.js';
import {createCloudinaryPhotos,decodePhoto,photoError,PHOTO_NAMESPACE} from '../storage/cloudinaryPhotos.js';
import {log} from '../observability/logger.js';
export const profilePhotoSelect={select:{url:true}};
export function profilePhotoUrl(user,roles=user?.userRoles?.map(link=>link.role.roleName)||[]){return roles.includes('ADMIN')?null:user?.profilePhoto?.url||null;}
export function canManageProfilePhoto(roles=[]){return !roles.includes('ADMIN')&&roles.some(role=>['CLIENT','EXPERT'].includes(role));}
export function assertPhotoRole(roles){if(!canManageProfilePhoto(roles))throw photoError('Profile photos are available to clients and experts.',403,'photo_role_forbidden');}
async function owner(db,userId){const user=await db.user.findFirst({where:{userId,deletedAt:null},include:{userRoles:{include:{role:true}},profilePhoto:true}});if(!user)throw photoError('Account not found.',404,'account_not_found');assertPhotoRole(user.userRoles.map(row=>row.role.roleName));return user;}
async function enqueue(asset,db){try{await db.profilePhotoDeletion.upsert({where:{cloudName_publicId:{cloudName:asset.cloudName,publicId:asset.publicId}},create:{cloudName:asset.cloudName,publicId:asset.publicId},update:{nextAttemptAt:new Date()}});}catch{log('error','photo_cleanup_enqueue_failed',{code:'photo_cleanup_enqueue_failed'});}}
export async function saveProfilePhoto(userId,body,{db=prisma,storage=createCloudinaryPhotos()}={}){
 const candidate=await owner(db,userId),file=decodePhoto(body),config=storage.config();if(!config)throw photoError('Photo storage is not connected yet.',503,'photo_storage_not_configured');
 const pending={publicId:`${PHOTO_NAMESPACE}/${userId}/${randomUUID()}`,cloudName:config.cloudName};let photo;
 await db.profilePhotoDeletion.create({data:{...pending,nextAttemptAt:new Date(Date.now()+600000)}});
 try{photo=await storage.upload(file,pending.publicId);}catch(error){await enqueue(pending,db);throw error;}
 try{return await serializable(db,async tx=>{
  const current=await owner(tx,userId);if((current.profilePhoto?.publicId||null)!==(candidate.profilePhoto?.publicId||null))throw photoError('Your photo changed in another session. Reload and try again.',409,'photo_conflict');
  await tx.profilePhoto.upsert({where:{userId},create:{userId,...photo},update:photo});await tx.profilePhotoDeletion.deleteMany({where:pending});await tx.auditLog.create({data:{userId,action:'PROFILE_PHOTO_UPDATED',entityType:'User',entityId:userId}});return {profilePhotoUrl:photo.url};
 });}catch(error){await enqueue(pending,db);throw error;}
}
export async function removeProfilePhoto(userId,{db=prisma}={}){return serializable(db,async tx=>{await owner(tx,userId);await tx.profilePhoto.deleteMany({where:{userId}});await tx.auditLog.create({data:{userId,action:'PROFILE_PHOTO_REMOVED',entityType:'User',entityId:userId}});return {profilePhotoUrl:null};});}
export async function drainProfilePhotoCleanup({db=prisma,storage=createCloudinaryPhotos()}={}){
 const config=storage.config();if(!config)return;
 const now=new Date(),jobs=await db.profilePhotoDeletion.findMany({where:{cloudName:config.cloudName,nextAttemptAt:{lte:now}},take:3,orderBy:{createdAt:'asc'}});
 await Promise.all(jobs.map(async job=>{
  const claim=await db.profilePhotoDeletion.updateMany({where:{cleanupId:job.cleanupId,nextAttemptAt:{lte:now}},data:{nextAttemptAt:new Date(Date.now()+60000),attempts:{increment:1}}});if(!claim.count)return;
  try{if(!await db.profilePhoto.findUnique({where:{cloudName_publicId:{cloudName:job.cloudName,publicId:job.publicId}}}))await storage.destroy(job);await db.profilePhotoDeletion.deleteMany({where:{cleanupId:job.cleanupId}});}catch{await db.profilePhotoDeletion.updateMany({where:{cleanupId:job.cleanupId},data:{nextAttemptAt:new Date(Date.now()+Math.min(3600000,60000*2**Math.min(job.attempts,6)))}});log('warn','photo_cleanup_retry',{code:'photo_cleanup_retry'});}
 }));
}
export function startProfilePhotoCleanup(options={}){let running=null;const run=()=>{if(!running)running=drainProfilePhotoCleanup(options).catch(()=>log('warn','photo_cleanup_retry',{code:'photo_cleanup_retry'})).finally(()=>{running=null;});};const timer=setInterval(run,60000);timer.unref();run();return async()=>{clearInterval(timer);await running;};}
