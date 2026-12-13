const PREFIX="seat-request:";
const TTL=10*60*1000;
function local(sender){
  try{const u=new URL(sender.url);return sender.frameId===0&&u.protocol==="http:"&&["localhost","127.0.0.1"].includes(u.hostname)&&u.port==="3000"&&u.pathname==="/biletinial"&&Number.isInteger(sender.tab?.id);}catch{return false;}
}
function official(sender){
  try{const u=new URL(sender.url);return sender.frameId===0&&u.origin==="https://biletinial.com"&&u.pathname.replace(/\/$/,"")==="/tr-tr/sinema/koltuk_secimi"&&Number.isInteger(sender.tab?.id);}catch{return false;}
}
const validId=v=>typeof v==="string"&&/^\d{1,20}$/.test(v);
const validRequest=v=>typeof v==="string"&&/^[a-f0-9-]{36}$/i.test(v);
async function pending(){
  const all=await chrome.storage.session.get(null),now=Date.now();
  const expired=Object.keys(all).filter(k=>k.startsWith(PREFIX)&&(!all[k]||all[k].expires<now));
  if(expired.length)await chrome.storage.session.remove(expired);
  return Object.entries(all).filter(([k,v])=>k.startsWith(PREFIX)&&v&&v.expires>=now).map(([,v])=>v);
}
async function match(sender,sessionId){
  const requests=(await pending()).filter(x=>x.sessionId===sessionId);
  const opener=sender.tab?.openerTabId;
  if(Number.isInteger(opener)){
    const exact=requests.filter(x=>x.tabId===opener);
    if(exact.length===1)return exact[0];
    return null;
  }
  return requests.length===1?requests[0]:null;
}
async function handle(msg,sender){
  if(msg?.type==="arm"&&local(sender)&&validId(msg.sessionId)&&validRequest(msg.requestId)){
    const requests=await pending();
    const previous=requests.filter(x=>x.tabId===sender.tab.id&&x.sessionId===msg.sessionId);
    if(previous.length)await chrome.storage.session.remove(previous.map(x=>PREFIX+x.requestId));
    await chrome.storage.session.set({[PREFIX+msg.requestId]:{requestId:msg.requestId,sessionId:msg.sessionId,tabId:sender.tab.id,expires:Date.now()+TTL}});
    return {ok:true};
  }
  if(!official(sender)||!validId(msg?.sessionId))return {ok:false};
  if(msg.type==="claim"){
    const req=await match(sender,msg.sessionId);
    return req?{ok:true,requestId:req.requestId}:{ok:false};
  }
  if(msg.type==="deliver"&&validRequest(msg.requestId)){
    const req=await match(sender,msg.sessionId);
    if(!req||req.requestId!==msg.requestId||String(msg.snapshot?.seanceId)!==req.sessionId||!Array.isArray(msg.snapshot?.rows)||msg.snapshot.rows.length>20000)return {ok:false};
    // Only the content script's allowlisted geometry is forwarded. Nothing is uploaded or persisted.
    await chrome.tabs.sendMessage(req.tabId,{type:"snapshot",requestId:req.requestId,sessionId:req.sessionId,snapshot:msg.snapshot});
    await chrome.storage.session.remove(PREFIX+req.requestId);
    return {ok:true};
  }
  return {ok:false};
}
chrome.runtime.onMessage.addListener((msg,sender,respond)=>{handle(msg,sender).then(respond,()=>respond({ok:false}));return true;});
