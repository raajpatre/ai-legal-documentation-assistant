import {useState} from 'react';
import {UserRound} from 'lucide-react';

function isProfilePhotoUrl(src) {
  if(typeof src!=='string')return false;
  return /^https:\/\/res\.cloudinary\.com\/[a-zA-Z0-9_-]+\/image\/upload\/v\d+\/saraldocs\/profile-photos\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.webp$/.test(src);
}

export default function Avatar({name='',src,preview=false,className='h-9 w-9 text-xs',alt=''}) {
  const [failed,setFailed]=useState(null);
  const photo=(isProfilePhotoUrl(src)||preview&&typeof src==='string'&&src.startsWith('blob:'))&&src!==failed;
  const initials=String(name).replace(/^advocate\s+/i,'').trim().split(/\s+/).filter(Boolean).slice(0,2).map(part=>part[0]).join('').toUpperCase();
  return <span data-profile-avatar className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#e6eee1] font-semibold text-[#56704a] dark:bg-[#2c3c27] dark:text-[#c5d8b8] ${className}`} {...(alt?{role:'img','aria-label':alt}:{'aria-hidden':true})}>
    {photo?<img src={src} alt="" referrerPolicy="no-referrer" decoding="async" onError={()=>setFailed(src)} className="h-full w-full object-cover"/>:initials||<UserRound size={18} aria-hidden="true"/>}
  </span>;
}
