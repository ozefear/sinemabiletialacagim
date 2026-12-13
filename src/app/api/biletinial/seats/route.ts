import {NextRequest,NextResponse} from "next/server";
import {spawn} from "node:child_process";
import {join} from "node:path";
import {z} from "zod";
import {listBiletinialShowtimes} from "@/lib/biletinial/catalog";
import {parseSnapshot} from "@/lib/biletinial/seatSnapshot";
import {DateInput,TimeInput} from "@/lib/cineverse/searchInput";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const Body=z.object({city:z.string().min(1),film:z.string().min(1),first:DateInput,last:DateInput,start:TimeInput,end:TimeInput,ids:z.array(z.string().regex(/^\d{1,20}$/)).min(1)});
let active=false;
export async function POST(req:NextRequest){
 const host=req.headers.get("host"),origin=req.headers.get("origin");
 if(process.env.BILETINIAL_LOCAL_BROWSER!=="1"||!["localhost:3000","127.0.0.1:3000"].includes(host??"")||origin!=="http://"+host)return NextResponse.json({error:"Yerel tarayıcı taraması yalnızca etkinleştirilmiş localhost ortamında kullanılabilir."},{status:403});
 if(active)return NextResponse.json({error:"Bir tarama zaten devam ediyor."},{status:409});
 active=true;
 try{
  const q=Body.parse(await req.json()),catalog=await listBiletinialShowtimes(q.city,q.film,q.first,q.last,q.start,q.end);
  if(req.signal.aborted){active=false;return new Response(null,{status:499});}
  if(catalog.errors.length){active=false;return NextResponse.json({error:"Seans listesi tam doğrulanamadı; yeniden seans araması yap."},{status:502});}
  const wanted=new Set(q.ids),sessions=catalog.sessions.filter(s=>wanted.has(s.id)).map(s=>({id:s.id,filmUrl:s.filmUrl}));
  if(!sessions.length){active=false;return NextResponse.json({error:"Güncel seans bulunamadı."},{status:400});}
  const encoder=new TextEncoder();
  let child:ReturnType<typeof spawn>|undefined;
  let cancelScan=()=>{};
  const stream=new ReadableStream<Uint8Array>({
   start(controller){
    let ended=false,buffer="",done=false;
    const send=(v:unknown)=>{if(!ended&&!req.signal.aborted)try{controller.enqueue(encoder.encode(JSON.stringify(v)+"\n"));}catch{child?.kill();}};
    const finish=()=>{if(ended)return;ended=true;active=false;req.signal.removeEventListener("abort",abort);try{controller.close();}catch{}};
    const abort=()=>{if(ended)return;child?.kill();};
    cancelScan=abort;
    req.signal.addEventListener("abort",abort,{once:true});
    try{
     child=spawn(process.execPath,[join(process.cwd(),"scripts","biletinial-browser.mjs")],{stdio:["pipe","pipe","ignore"],windowsHide:false});
     child.stdin?.on("error",()=>{});
     child.stdout?.setEncoding("utf8");
     child.stdout?.on("data",(chunk:string)=>{
      if(ended)return;
      buffer+=chunk;
      if(buffer.length>10000000){send({type:"stopped",message:"Tarayıcı yanıtı çok büyük."});abort();return;}
      let newline:number;
      while((newline=buffer.indexOf("\n"))>=0){
       const line=buffer.slice(0,newline);buffer=buffer.slice(newline+1);
       try{
        const event=JSON.parse(line);
        if(event.type==="snapshot"){
         try{const snapshot=parseSnapshot(event.snapshot,event.id);send({type:"snapshot",id:event.id,snapshot});}
         catch(e){send({type:"issue",id:event.id,message:e instanceof Error?e.message:"Salon ayrıştırılamadı."});}
        }else if(["progress","issue","stopped","done"].includes(event.type)){if(event.type==="done")done=true;send(event);}
       }catch{send({type:"stopped",message:"Tarayıcı çıktısı ayrıştırılamadı."});abort();return;}
      }
     });
     child.on("error",()=>{send({type:"stopped",message:"Tarayıcı işlemi başlatılamadı."});finish();});
     child.on("close",code=>{if(!done)send({type:"stopped",message:"Tarayıcı işlemi tamamlanmadı. Playwright kurulumunu veya açık tarayıcıyı kontrol et."});finish();});
     child.stdin?.end(JSON.stringify(sessions));
     if(req.signal.aborted)abort();
    }catch{send({type:"stopped",message:"Yerel tarayıcı başlatılamadı."});finish();}
   },
   cancel(){cancelScan();}
  });
  return new Response(stream,{headers:{"Content-Type":"application/x-ndjson","Cache-Control":"no-store"}});
 }catch(e){active=false;return NextResponse.json({error:e instanceof Error?e.message:String(e)},{status:400});}
}
