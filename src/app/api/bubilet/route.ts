import {NextRequest,NextResponse} from "next/server";
import {z} from "zod";
import {cities,categories,listEvents,getEvent,getSession} from "@/lib/bubilet/catalog";
export const dynamic="force-dynamic";
export const runtime="nodejs";
export async function GET(req:NextRequest){
 const p=req.nextUrl.searchParams,stage=p.get("stage"),city=p.get("city")??"",event=p.get("event")??"";
 try{
  if(stage==="options")return NextResponse.json({cities,categories});
  if(stage==="events"){const max=p.get("maxPrice");return NextResponse.json(await listEvents(city,p.get("category")??"",p.get("query")??"",max===null||max===""?undefined:z.coerce.number().finite().min(0).parse(max)));}
  if(stage==="event")return NextResponse.json(await getEvent(city,event));
  if(stage==="session")return NextResponse.json(await getSession(city,event,p.get("id")??""));
  return NextResponse.json({error:"Geçersiz adım."},{status:400});
 }catch(e){return NextResponse.json({error:e instanceof Error?e.message:String(e)},{status:502});}
}
