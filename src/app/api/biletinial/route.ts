import {NextRequest,NextResponse} from "next/server";
import {listBiletinialCities,listBiletinialFilms,biletinialDates,listBiletinialShowtimes} from "@/lib/biletinial/catalog";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function GET(req:NextRequest){
  const p=req.nextUrl.searchParams,stage=p.get("stage"),city=p.get("city")??"",film=p.get("film")??"";
  try{
    if(stage==="cities")return NextResponse.json({cities:await listBiletinialCities()});
    if(stage==="films")return NextResponse.json({films:await listBiletinialFilms(city)});
    if(stage==="dates")return NextResponse.json(await biletinialDates(city,film));
    if(stage==="showtimes")return NextResponse.json(await listBiletinialShowtimes(city,film,p.get("first")??"",p.get("last")??"",p.get("start")??"00:00",p.get("end")??"23:59"));
    return NextResponse.json({error:"Geçersiz adım."},{status:400});
  }catch(e){return NextResponse.json({error:e instanceof Error?e.message:String(e)},{status:502});}
}
