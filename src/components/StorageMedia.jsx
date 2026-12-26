import {forwardRef,useEffect,useState} from 'react';
import {supabase} from '../lib/supabase';
import {privateStorageUrl,storageReference} from '../lib/private-storage';
const origin=import.meta.env.VITE_SUPABASE_URL||'';
function useStorageUrl(value){
 const[resolved,setResolved]=useState(()=>storageReference(value,origin)?'':value);
 useEffect(()=>{let active=true;const update=()=>privateStorageUrl(supabase,value,origin).then(url=>{if(active)setResolved(url);}).catch(()=>{if(active)setResolved('');});
  setResolved(storageReference(value,origin)?'':value);update();const timer=setInterval(update,40000);window.addEventListener('focus',update);window.addEventListener('online',update);
  const {data:{subscription}={}}=supabase.auth.onAuthStateChange?.(()=>{setResolved('');update();})||{};
  return()=>{active=false;clearInterval(timer);subscription?.unsubscribe();window.removeEventListener('focus',update);window.removeEventListener('online',update);};
 },[value]);return resolved;
}
export const StorageImage=forwardRef(function StorageImage({src,...props},ref){const value=useStorageUrl(src);return <img {...props} ref={ref} src={value||undefined}/>;});
export const StorageFrame=forwardRef(function StorageFrame({src,...props},ref){const value=useStorageUrl(src);return <iframe {...props} ref={ref} src={value||undefined}/>;});
export const StorageLink=forwardRef(function StorageLink({href,...props},ref){const value=useStorageUrl(href);return <a {...props} ref={ref} href={value||undefined} aria-disabled={!value||undefined}/>;});
