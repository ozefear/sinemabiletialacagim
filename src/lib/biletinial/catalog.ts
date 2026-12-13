import * as cheerio from "cheerio";
import {hasFutureStart} from "./showtimeClock";
import {dateRange,todayInTurkey,trSort,timeMatches} from "../cineverse/filters";
import type {BiletinialCity,BiletinialFilm,BiletinialShowtime,BiletinialDates} from "./types";
const BASE="https://biletinial.com";
const CATALOG="/tr-tr/sinema/";
const slugPattern=/^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const clean=(v:string)=>v.replace(/\s+/g," ").trim();
function checkedSlug(value:string){if(!slugPattern.test(value)||value.length>180)throw Error("Geçersiz adres.");return value;}
const cache=new Map<string,{until:number;promise:Promise<string>}>();
async function getHtml(path:string):Promise<string>{
  const hit=cache.get(path);if(hit&&hit.until>Date.now())return hit.promise;
  if(cache.size>=200){for(const [key,val] of cache)if(val.until<=Date.now())cache.delete(key);}
  if(cache.size>=200)cache.delete(cache.keys().next().value!);
  const promise=(async()=>{
    const res=await fetch(BASE+path,{headers:{Accept:"text/html","Accept-Language":"tr-TR,tr;q=0.9"},redirect:"error",cache:"no-store",signal:AbortSignal.timeout(12000)});
    if(!res.ok)throw Error("Biletinial HTTP "+res.status+". Sorgu durduruldu.");
    const html=await res.text();
    if(/<title[^>]*>[^<]*(?:just a moment|access denied|request rejected)/i.test(html))throw Error("Biletinial erişimi doğrulama istiyor.");
    return html;
  })();
  cache.set(path,{until:Date.now()+(path.startsWith("/dynamic/get_seances/")?15000:60000),promise});
  try{return await promise;}catch(e){if(cache.get(path)?.promise===promise)cache.delete(path);throw e;}
}
export function parseCities(html:string):BiletinialCity[]{
  const $=cheerio.load(html),out=new Map<string,BiletinialCity>();
  $('select[name="city"] option[data-id][data-country="3"]').each((_,el)=>{
    const o=$(el),slug=o.attr("value")??"",id=o.attr("data-id")??"",name=clean(o.attr("data-name")??o.text());
    if(slugPattern.test(slug)&&/^\d+$/.test(id)&&name&&slug!=="istanbul")out.set(slug,{id,slug,name});
  });
  if(!out.size)throw Error("Şehir listesi kaynak HTML'de bulunamadı.");
  return [...out.values()].sort((a,b)=>trSort(a.name,b.name));
}
function officialPoster(raw?:string){
  if(!raw)return undefined;
  try{const url=new URL(raw,BASE);return url.protocol==="https:"&&(url.hostname==="b6s54eznn8xq.merlincdn.net"||url.hostname==="biletinial.com")&&/\/Uploads\/Films\//i.test(url.pathname)?url.href:undefined;}catch{return undefined;}
}
export function parseFilms(html:string):BiletinialFilm[]{
  const $=cheerio.load(html),out=new Map<string,BiletinialFilm>();
  $(".hpv2-event-card").each((_,el)=>{
    const card=$(el),link=card.find("h3 a[href]").first(),href=link.attr("href")??"",title=clean(link.text());
    if(!href.startsWith(CATALOG)||!title)return;
    const slug=href.slice(CATALOG.length);
    if(!slugPattern.test(slug))return;
    const posterUrl=card.find(".hpv2-event-card__visual img").toArray().map(img=>officialPoster($(img).attr("src"))).find(Boolean);
    const startingPrice=clean(card.find(".hpv2-event-card__price strong").text())||undefined;
    out.set(slug,{slug,title,posterUrl,startingPrice,url:BASE+href});
  });
  if(!out.size&&!$("h1").text().includes("Film"))throw Error("Film listesi doğrulanamadı.");
  return [...out.values()];
}
export function parseEvent(html:string):{eventId:string;presale:boolean|null}{
  const $=cheerio.load(html);
  for(const script of $("script:not([src])").toArray()){
    const value=$(script).text(),id=value.match(/\bvar\s+eventId\s*=\s*(\d+)\s*;/)?.[1];
    if(id){const vision=value.match(/\bisInVision\s*:\s*(true|false)\b/);return {eventId:id,presale:vision?vision[1]==="false":null};}
  }
  throw Error("Film kimliği kaynak sayfada bulunamadı.");
}
export function parseDates(html:string):string[]{
  const $=cheerio.load(html);
  if(!$("#yn_dateList").length)throw Error("Tarih listesi doğrulanamadı.");
  return [...new Set($("#yn_dateList a[data-date]").toArray().map(el=>$(el).attr("data-date")??"").filter(d=>/^\d{4}-\d{2}-\d{2}$/.test(d)))].sort();
}
export function parseShowtimes(html:string,date:string,filmUrl:string):BiletinialShowtime[]{
  const $=cheerio.load(html),out=new Map<string,BiletinialShowtime>();
  $(".yn_cinema").each((_,el)=>{
    const card=$(el),link=card.find(".yn_cinema_info_titleh2 a").first(),cinema=clean(link.text()),venuePath=link.attr("href")??"";
    if(!cinema)return;
    card.find(".yn_cinema_salon_info").each((_,hallEl)=>{
      const row=$(hallEl),hall=clean(row.find("h2").first().text()),format=clean(row.find("span").first().text());
      row.find("button[data-title]").each((_,btn)=>{
        const b=$(btn),id=b.attr("data-title")??"",time=clean(b.text());
        if(!/^\d+$/.test(id)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)||b.is(":disabled")||b.attr("aria-disabled")==="true"||/\b(disabled|sold-out|soldout|passive)\b/i.test(b.attr("class")??""))return;
        out.set(id,{id,cinema,venuePath,hall,format,date,time,filmUrl,showtimesUrl:filmUrl.split('#')[0]+'#tickets_section',booking:{method:"POST",action:BASE+"/tr-tr/sinema/koltuk_secimi",fields:{seanceId:id}}});
      });
    });
  });
  if(!$(".yn_cinema").length)throw Error("Seans listesi doğrulanamadı; bu gün için veri dönmemiş olabilir.");
  return [...out.values()].sort((a,b)=>a.time.localeCompare(b.time)||trSort(a.cinema,b.cinema));
}
export async function listBiletinialCities(){return parseCities(await getHtml(CATALOG+"ankara"));}
async function cityFor(slug:string){const city=(await listBiletinialCities()).find(c=>c.slug===slug);if(!city)throw Error("Şehir bulunamadı.");return city;}
export async function listBiletinialFilms(city:string){await cityFor(checkedSlug(city));return parseFilms(await getHtml(CATALOG+city));}
export async function biletinialDates(citySlug:string,filmSlug:string):Promise<BiletinialDates>{
  const city=await cityFor(checkedSlug(citySlug));
  const film=checkedSlug(filmSlug);
  const event=parseEvent(await getHtml(CATALOG+film));
  const dates=parseDates(await getHtml("/details/GetDateListForCity?"+new URLSearchParams({eventId:event.eventId,langId:"1",cityId:city.id})));
  return {...event,dates:dates.filter(d=>d>=todayInTurkey())};
}
export async function listBiletinialShowtimes(citySlug:string,filmSlug:string,first:string,last:string,start="00:00",end="23:59"){
  const days=dateRange(first,last);
  const clock=/^(?:[01]\d|2[0-3]):[0-5]\d$/;
  if(!clock.test(start)||!clock.test(end))throw Error("Geçersiz saat.");
  const city=await cityFor(checkedSlug(citySlug)),film=checkedSlug(filmSlug),available=await biletinialDates(citySlug,film);
  const minutes=(time:string)=>Number(time.slice(0,2))*60+Number(time.slice(3));
  const sessions:BiletinialShowtime[]=[],errors:{date:string;message:string}[]=[];
  for(const day of days.filter(d=>available.dates.includes(d))){
    try{
      const html=await getHtml("/dynamic/get_seances/"+available.eventId+"/"+city.id+"/"+day+"/1/tr");
      sessions.push(...parseShowtimes(html,day,BASE+CATALOG+film).filter(s=>timeMatches(minutes(s.time),minutes(start),minutes(end))));
    }catch(e){errors.push({date:day,message:e instanceof Error?e.message:String(e)});break;}
  }
  const now=Date.now();
  return {sessions:sessions.filter(s=>hasFutureStart(s,now)),errors,seatAvailability:"unverified" as const};
}
