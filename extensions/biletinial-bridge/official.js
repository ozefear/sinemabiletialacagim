// Runs only on the normal, user-opened official seat page. Does not submit
// forms, click seats, access cookies, solve challenges, or make network requests.
const scalar=v=>typeof v==="number"&&Number.isFinite(v)?v:typeof v==="string"?v.slice(0,160):null;
const number=v=>typeof v==="number"&&Number.isFinite(v)?v:null;
const color=v=>typeof v==="string"&&/^#[a-f0-9]{6}$/i.test(v)?v:null;
(async()=>{
  const node=document.getElementById("seatv2-boot");
  if(!node||node.tagName!=="SCRIPT"||!node.textContent||node.textContent.length>8000000)return;
  let b;try{b=JSON.parse(node.textContent);}catch{return;}
  const sessionId=String(b?.seanceId??"");
  if(!/^\d{1,20}$/.test(sessionId)||!Array.isArray(b.rows)||b.rows.length>20000)return;
  const claim=await chrome.runtime.sendMessage({type:"claim",sessionId});
  if(!claim?.ok)return;
  const snapshot={
    seanceId:sessionId,layout:scalar(b.layout),stageReversed:b.stageReversed,
    selectionLimit:number(b.selectionLimit),capturedAt:new Date().toISOString(),
    warning:!!b.warning,disabledMessage:!!b.disabledMessage,
    subscription:{active:b.subscription?.active===true},
    restrictedSeatIds:Array.isArray(b.restrictedSeatIds)?b.restrictedSeatIds.slice(0,20000).map(scalar).filter(v=>v!==null):[],
    rows:b.rows.map(r=>({id:scalar(r?.id),rowKey:scalar(r?.rowKey),row:scalar(r?.row),name:scalar(r?.name),type:number(r?.type),status:number(r?.status),closed:r?.closed===false?false:r?.closed===true?true:null,group:scalar(r?.group),color:color(r?.color)})),
    categories:Array.isArray(b.categories)?b.categories.slice(0,100).map(c=>({name:scalar(c?.name),amount:number(c?.amount),remaining:number(c?.remaining),min:number(c?.min),coef:number(c?.coef),color:color(c?.color)})):[]
  };
  await chrome.runtime.sendMessage({type:"deliver",requestId:claim.requestId,sessionId,snapshot});
})().catch(()=>{});
