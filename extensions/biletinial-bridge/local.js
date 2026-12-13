const CHANNEL="sb-alacagim-biletinial-v1";
const post=(type,extra={})=>window.postMessage({channel:CHANNEL,from:"bridge",type,...extra},location.origin);
window.addEventListener("message",event=>{
  if(event.source!==window||event.origin!==location.origin||event.data?.channel!==CHANNEL||event.data?.from!=="app")return;
  const msg=event.data;
  if(msg.type==="hello"){post("ready");return;}
  if(msg.type==="arm"&&typeof msg.sessionId==="string"&&typeof msg.requestId==="string"){
    chrome.runtime.sendMessage({type:"arm",sessionId:msg.sessionId,requestId:msg.requestId}).then(result=>post(result?.ok?"armed":"error",{requestId:msg.requestId,sessionId:msg.sessionId}),()=>post("error",{requestId:msg.requestId,sessionId:msg.sessionId}));
  }
});
chrome.runtime.onMessage.addListener((msg,sender)=>{
  if(sender.id===chrome.runtime.id&&msg?.type==="snapshot")post("snapshot",{requestId:msg.requestId,sessionId:msg.sessionId,snapshot:msg.snapshot});
});
post("ready");
