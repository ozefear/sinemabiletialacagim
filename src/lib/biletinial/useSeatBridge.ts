"use client";
import {useEffect,useRef,useState} from "react";
import {parseSnapshot,type Snapshot} from "./seatSnapshot";
const CHANNEL="sb-alacagim-biletinial-v1";
type Pending={requestId:string;expires:number};
export function useSeatBridge(){
 const [ready,setReady]=useState(false),[snapshots,setSnapshots]=useState<Record<string,Snapshot>>({}),[states,setStates]=useState<Record<string,string>>({});
 const requests=useRef(new Map<string,Pending>());
 useEffect(()=>{
   const listener=(event:MessageEvent)=>{
     if(event.source!==window||event.origin!==location.origin||event.data?.channel!==CHANNEL||event.data?.from!=="bridge")return;
     const msg=event.data;
     if(msg.type==="ready"){setReady(true);return;}
     const id=typeof msg.sessionId==="string"?msg.sessionId:"",pending=requests.current.get(id);
     if(!pending||pending.requestId!==msg.requestId||pending.expires<Date.now())return;
     if(msg.type==="armed")return;
     if(msg.type==="error"){requests.current.delete(id);setStates(v=>({...v,[id]:"Köprüye bağlanılamadı. Eklentiyi kontrol et."}));return;}
     if(msg.type!=="snapshot")return;
     requests.current.delete(id);
     try{const snapshot=parseSnapshot(msg.snapshot,id);setSnapshots(v=>({...v,[id]:snapshot}));setStates(v=>({...v,[id]:""}));}
     catch(e){setStates(v=>({...v,[id]:e instanceof Error?e.message:String(e)}));}
   };
   window.addEventListener("message",listener);
   window.postMessage({channel:CHANNEL,from:"app",type:"hello"},location.origin);
   const timer=setInterval(()=>{
     for(const [id,p] of requests.current)if(p.expires<Date.now()){requests.current.delete(id);setStates(v=>({...v,[id]:"Harita alınamadı. Resmî ekranı tekrar aç."}));}
   },15000);
   return()=>{window.removeEventListener("message",listener);clearInterval(timer);};
 },[]);
 function arm(sessionId:string){
   if(!ready)return;
   const requestId=crypto.randomUUID();
   requests.current.set(sessionId,{requestId,expires:Date.now()+600000});
   setStates(v=>({...v,[sessionId]:"Resmî koltuk ekranı bekleniyor…"}));
   window.postMessage({channel:CHANNEL,from:"app",type:"arm",sessionId,requestId},location.origin);
 }
 return {ready,snapshots,states,arm};
}
