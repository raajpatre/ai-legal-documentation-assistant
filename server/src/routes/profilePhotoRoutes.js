import {Router,json} from 'express';
import rateLimit from 'express-rate-limit';
import {prisma} from '../lib/db.js';
import {createAuthMiddleware} from '../middlewares/authMiddleware.js';
import {createCloudinaryPhotos,MAX_PHOTO_BYTES,PHOTO_TYPES} from '../storage/cloudinaryPhotos.js';
import {assertPhotoRole,saveProfilePhoto,removeProfilePhoto,drainProfilePhotoCleanup} from '../services/profilePhotoService.js';
export function createProfilePhotoRouter({db=prisma,authenticate=createAuthMiddleware({db}),storage=createCloudinaryPhotos()}={}){
 const router=Router();router.use(authenticate);router.use((req,res,next)=>{res.setHeader('Cache-Control','private, no-store');try{assertPhotoRole(req.user.roles);next();}catch(e){res.status(e.status).json({error:e.message,code:e.code});}});
 const limit=rateLimit({windowMs:60000,limit:5,keyGenerator:req=>req.user.id,standardHeaders:'draft-8',legacyHeaders:false,skip:()=>process.env.NODE_ENV==='test',message:{error:'Please wait a minute before changing your photo again.'}});
 router.get('/',(_req,res)=>res.json({configured:Boolean(storage.config()),maxBytes:MAX_PHOTO_BYTES,mimeTypes:PHOTO_TYPES}));
 const endpoint=work=>async(req,res)=>{try{res.json(await work(req));void drainProfilePhotoCleanup({db,storage}).catch(()=>{});}catch(e){res.status(e.status||500).json({error:e.status?e.message:'Your profile photo could not be saved. Please try again.',code:e.code&&e.status?e.code:'photo_failed'});}};
 router.put('/',limit,json({limit:'7mb'}),endpoint(req=>saveProfilePhoto(req.user.id,req.body,{db,storage})));
 router.delete('/',limit,endpoint(req=>removeProfilePhoto(req.user.id,{db})));
 return router;
}
