// Local, visible browser. Uses the ordinary site navigation; no CAPTCHA
// token handling, no stealth, no seat clicks and no basket requests.
import {chromium} from "playwright";
import {readFileSync} from "node:fs";
const BASE="https://biletinial.com";
const action=BASE+"/tr-tr/sinema/koltuk_secimi";
const send=v=>process.stdout.write(JSON.stringify(v)+"\n");
let browser;
const close=async()=>{if(browser)await browser.close().catch(()=>{});};
process.on("SIGTERM",()=>{void close().finally(()=>process.exit(1));});
process.on("SIGINT",()=>{void close().finally(()=>process.exit(1));});
try{
 const sessions=JSON.parse(readFileSync(0,"utf8"));
 if(!Array.isArray(sessions)||!sessions.length||sessions.some(s=>!/^\d{1,20}$/.test(s.id)||!/^https:\/\/biletinial\.com\/tr-tr\/sinema\/[a-z0-9-]+$/.test(s.filmUrl)))throw Error("Geçersiz seans listesi.");
 browser=await chromium.launch({headless:false});
 const context=await browser.newContext({locale:"tr-TR",timezoneId:"Europe/Istanbul"});
 const page=await context.newPage();
 let blocked=false;
 page.on("response",res=>{try{if(new URL(res.url()).origin===BASE&&[401,403,429,503].includes(res.status()))blocked=true;}catch{}});
 for(const [index,s] of sessions.entries()){
   if(blocked){send({type:"stopped",message:"Sağlayıcı erişim kısıtlaması döndürdü."});break;}
   send({type:"progress",id:s.id,index:index+1,total:sessions.length});
   try{
     const response=await page.goto(s.filmUrl,{waitUntil:"domcontentloaded",timeout:20000});
     if(blocked||!response?.ok()||new URL(page.url()).origin!==BASE)throw Error("Resmî film ekranına erişilemedi.");
     // Same user-facing booking form used by public referral sites. The
     // subsequent verification and navigation are entirely Biletinial's own.
     await page.evaluate(({action,id})=>{
       const form=document.createElement("form");
       form.action=action;form.method="POST";
       const field=document.createElement("input");field.type="hidden";field.name="seanceId";field.value=id;
       form.append(field);document.body.append(form);setTimeout(()=>form.submit(),0);
     },{action,id:s.id});
     const boot=page.locator("script#seatv2-boot");
     // The site's own verification can complete normally. If it presents
     // an interactive challenge, the visible browser is available to the user.
     await boot.waitFor({state:"attached",timeout:60000});
     if(blocked||new URL(page.url()).origin!==BASE||new URL(page.url()).pathname.replace(/\/$/,"")!=="/tr-tr/sinema/koltuk_secimi")throw Error("Koltuk ekranı doğrulanamadı.");
     const raw=await boot.textContent({timeout:5000});
     if(!raw||raw.length>8000000)throw Error("Koltuk verisi okunamadı.");
     const b=JSON.parse(raw);
     if(String(b.seanceId)!==s.id||!Array.isArray(b.rows)||b.rows.length>20000)throw Error("Seans eşleşmesi doğrulanamadı.");
     // Only geometry, public prices and restrictions leave the browser.
     const scalar=v=>typeof v==="number"&&Number.isFinite(v)?v:typeof v==="string"?v.slice(0,160):null;
     const num=v=>typeof v==="number"&&Number.isFinite(v)?v:null;
     const color=v=>typeof v==="string"&&/^#[a-f0-9]{6}$/i.test(v)?v:null;
     const snapshot={seanceId:s.id,layout:scalar(b.layout),stageReversed:b.stageReversed,selectionLimit:num(b.selectionLimit),capturedAt:new Date().toISOString(),warning:!!b.warning,disabledMessage:!!b.disabledMessage,subscription:{active:b.subscription?.active===true},restrictedSeatIds:Array.isArray(b.restrictedSeatIds)?b.restrictedSeatIds.slice(0,20000).map(scalar).filter(v=>v!==null):[],rows:b.rows.map(r=>({id:scalar(r?.id),rowKey:scalar(r?.rowKey),row:scalar(r?.row),name:scalar(r?.name),type:num(r?.type),status:num(r?.status),closed:r?.closed===false?false:r?.closed===true?true:null,group:scalar(r?.group),color:color(r?.color)})),categories:Array.isArray(b.categories)?b.categories.slice(0,100).map(c=>({name:scalar(c?.name),amount:num(c?.amount),remaining:num(c?.remaining),min:num(c?.min),coef:num(c?.coef),color:color(c?.color)})):[]};
     send({type:"snapshot",id:s.id,snapshot});
     if(index+1<sessions.length)await new Promise(resolve=>setTimeout(resolve,2000));
   }catch{
     send({type:"issue",id:s.id,message:"Koltuk ekranı alınamadı; satış kapanmış, site doğrulaması tamamlanmamış veya erişim kısıtlanmış olabilir."});
     send({type:"stopped",message:"Belirsiz yanıt sonrası tarama durduruldu. Kalan seansların koltuk durumu bilinmiyor."});break;
   }
 }
 await context.close();
 send({type:"done"});
}catch(e){send({type:"stopped",message:"Yerel tarayıcı başlatılamadı. Playwright ve Chromium kurulumunu kontrol et."});send({type:"done"});process.exitCode=1;}
finally{await close();}
