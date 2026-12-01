import {useEffect,useId,useRef,useState} from 'react';
import {Camera,Check,LoaderCircle,Trash2} from 'lucide-react';
import {useAuth} from '../../auth/AuthContext';
import {call} from '../../api/client';
import Avatar from '../Avatar';
import Button from '../Button';
const accepted=['image/jpeg','image/png','image/webp'],maxBytes=5*1024*1024;

export default function ProfilePhotoSection() {
  const {user,setUser}=useAuth();
  const allowed=!user?.roles?.includes('ADMIN')&&user?.roles?.some(role=>['CLIENT','EXPERT'].includes(role));
  const inputId=useId(),fileInput=useRef(null),[selection,setSelection]=useState(null);
  const file=selection?.file,preview=selection?.preview;
  const [storage,setStorage]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('');
  const checking=!storage||storage.userId!==user?.id,configured=!checking&&storage.configured;
  useEffect(()=>{
    if(!allowed)return;
    let active=true;call('/me/photo').then(result=>{if(active)setStorage({userId:user.id,configured:result.configured});}).catch(e=>{if(active){setStorage({userId:user.id,configured:false});setError(e.message);}});return()=>{active=false;};
  },[allowed,user?.id]);
  useEffect(()=>()=>{if(preview)URL.revokeObjectURL(preview);},[preview]);
  if(!allowed)return null;

  function choose(event) {
    const selected=event.target.files?.[0];event.target.value='';setError('');setMessage('');if(!selected)return;
    if(!accepted.includes(selected.type)){setError('Choose a JPEG, PNG or WebP photo.');return;}
    if(selected.size>maxBytes){setError('Choose a photo smaller than 5 MB.');return;}
    setSelection({file:selected,preview:URL.createObjectURL(selected)});
  }
  async function save() {
    if(!file||busy)return;setBusy(true);setError('');setMessage('');
    try{
      const image=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(new Error('The photo could not be read. Choose it again.'));reader.readAsDataURL(file);});
      const result=await call('/me/photo',{method:'PUT',body:{image}});setUser(current=>({...current,profilePhotoUrl:result.profilePhotoUrl}));setSelection(null);setMessage('Profile photo updated.');
    }catch(e){setError(e.message||'Your photo could not be saved. Please try again.');}finally{setBusy(false);}
  }
  async function remove() {
    setBusy(true);setError('');setMessage('');try{await call('/me/photo',{method:'DELETE'});setUser(current=>({...current,profilePhotoUrl:null}));setSelection(null);setMessage('Profile photo removed.');}catch(e){setError(e.message||'Your photo could not be removed.');}finally{setBusy(false);}
  }
  return <section aria-label="Profile photo" className="surface-card mb-5 p-5 sm:p-6">
    <div className="flex flex-wrap items-center gap-5">
      <div className="relative"><Avatar name={user.fullName} src={preview||user.profilePhotoUrl} preview={Boolean(preview)} alt={preview?'Selected photo preview':'Your profile photo'} className="h-20 w-20 text-xl ring-4 ring-[#f0f4ea] dark:ring-[#24321f]"/><span aria-hidden="true" className="absolute -bottom-0.5 -right-0.5 flex h-7 w-7 items-center justify-center rounded-full border-2 border-white bg-[#dce8d2] text-[#638052] dark:border-[#1b231c] dark:bg-[#405633] dark:text-[#ccdfb9]"><Camera size={13}/></span></div>
      <div className="min-w-0 flex-1"><h2 className="text-sm font-semibold text-[#435b37] dark:text-[#d3e2c7]">Profile photo</h2><p className="mt-1 text-xs leading-5 text-[#7e8b73] dark:text-[#a8b79b]">Help others recognize you in reviews and conversations.</p><p className="mt-1 text-[10px] text-[#8c9980] dark:text-[#93a485]">JPEG, PNG or WebP · Up to 5 MB</p>
        <input ref={fileInput} id={inputId} aria-label="Choose profile photo" type="file" accept={accepted.join(',')} onChange={choose} disabled={busy} className="sr-only" />
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button type="button" size="sm" variant="outline" disabled={busy} onClick={()=>fileInput.current?.click()}><Camera size={14} aria-hidden="true"/>{user.profilePhotoUrl||file?'Change photo':'Choose photo'}</Button>
          {file&&<><Button type="button" size="sm" disabled={busy||checking||!configured} onClick={save}>{busy?<LoaderCircle size={14} aria-hidden="true" className="animate-spin motion-reduce:animate-none"/>:<Check size={14} aria-hidden="true"/>}{busy?'Saving photo…':'Save photo'}</Button><button type="button" className="px-2 py-2 text-xs text-[#849478] hover:underline dark:text-[#a3b695]" disabled={busy} onClick={()=>{setSelection(null);setError('');}}>Cancel</button></>}
          {!file&&user.profilePhotoUrl&&<button type="button" onClick={remove} disabled={busy} className="inline-flex items-center gap-1.5 rounded-lg px-2 py-2 text-xs text-[#a47c67] hover:bg-[#f6eee8] disabled:opacity-50 dark:text-[#ccab94] dark:hover:bg-[#372b22]"><Trash2 size={13} aria-hidden="true"/>Remove photo</button>}
        </div>
      </div>
    </div>
    {!checking&&!configured&&<p className="mt-4 border-t border-[#e4eadd] pt-3 text-xs leading-5 text-[#8a977e] dark:border-[#35432d] dark:text-[#a2b393]">Photo uploads will be available when photo storage is connected. You can preview a photo now.</p>}
    {error&&<p role="alert" className="mt-3 text-xs leading-5 text-[#a06b54] dark:text-[#d6ae94]">{error}</p>}
    {message&&<p role="status" className="mt-3 flex items-center gap-1.5 text-xs text-[#668650] dark:text-[#b3d09e]"><Check size={13} aria-hidden="true"/>{message}</p>}
  </section>;
}
