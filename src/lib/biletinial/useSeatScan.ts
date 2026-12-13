"use client";
import {useEffect,useRef,useState} from "react";
import type {Snapshot} from "./seatSnapshot";
export function useSeatScan(){
 const [snapshots,setSnapshots]=useState<Record<string,Snapshot>>({}),[states,setStates]=useState<Record<string,string>>({}),[running,setRunning]=useState(false),[notice,setNotice]=useState("");
 const current=useRef<AbortController|null>(null);
 useEffect(()=>()=>current.current?.abort(),[]);
 function stop(){current.current?.abort();}
 function reset(){const old=current.current;current.current=null;old?.abort();setRunning(false);setSnapshots({});setStates({});setNotice("");}
 async function scan(query:{city:string;film:string;first:string;last:string;start:string;end:string;ids:string[]}){
  if(current.current||!query.ids.length)return;
  const ctrl=new AbortController();current.current=ctrl;setRunning(true);setNotice("");
  setSnapshots(old=>Object.fromEntries(Object.entries(old).filter(([id])=>!query.ids.includes(id))));
  setStates(old=>({...old,...Object.fromEntries(query.ids.map(id=>[id,"Bekliyor"]))}));
  try{
   const res=await fetch("/api/biletinial/seats",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(query),signal:ctrl.signal});
   if(!res.ok){const err=await res.json();throw Error(err.error??"Tarama başlatılamadı.");}
   if(!res.body)throw Error("Tarama yanıtı yok.");
   const reader=res.body.getReader(),decoder=new TextDecoder();let buffer="";
   const consume=(line:string)=>{
    if(!line.trim()||current.current!==ctrl)return;
    const e=JSON.parse(line);
    if(e.type==="progress"){setStates(v=>({...v,[e.id]:"Resmî ekran açılıyor…"}));setNotice(e.index+"/"+e.total+" seans kontrol ediliyor. Doğrulama görünürse açılan tarayıcıda tamamla.");}
    if(e.type==="snapshot"){setSnapshots(v=>({...v,[e.id]:e.snapshot as Snapshot}));setStates(v=>({...v,[e.id]:""}));}
    if(e.type==="issue")setStates(v=>({...v,[e.id]:e.message}));
    if(e.type==="stopped")setNotice(e.message);
   };
   while(true){const {done,value}=await reader.read();if(done)break;buffer+=decoder.decode(value,{stream:true});let n:number;while((n=buffer.indexOf("\n"))>=0){consume(buffer.slice(0,n));buffer=buffer.slice(n+1);}}
   buffer+=decoder.decode();consume(buffer);
   if(current.current===ctrl)setNotice(v=>v.includes("durduruldu")||v.includes("başlatılamadı")||v.includes("tamamlanmadı")||v.includes("çok büyük")?v:"Tarama sona erdi. Alınamayan haritalar bilinmiyor.");
  }catch(e){if(current.current===ctrl)setNotice(ctrl.signal.aborted?"Tarama durduruldu.":e instanceof Error?e.message:String(e));}
  finally{if(current.current===ctrl){current.current=null;setRunning(false);setStates(v=>Object.fromEntries(Object.entries(v).map(([id,state])=>[id,state==="Bekliyor"||state==="Resmî ekran açılıyor…"?"Kontrol edilemedi":state])));}}
 }
 return {snapshots,states,running,notice,scan,stop,reset};
}
