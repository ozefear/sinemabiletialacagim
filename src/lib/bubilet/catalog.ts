import * as cheerio from "cheerio";
const BASE="https://www.bubilet.com.tr";
const slugPattern=/^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const clean=(s:string)=>s.replace(/\s+/g," ").trim();
export const cities=[["ankara","Ankara"],["istanbul","İstanbul"],["izmir","İzmir"],["antalya","Antalya"],["bursa","Bursa"],["eskisehir","Eskişehir"]] as const;
export const categories=[["","Şehir vitrini"],["konser","Konser"],["tiyatro","Tiyatro"],["stand-up","Stand Up"]] as const;
export interface EventCard {slug:string;title:string;url:string;poster?:string;display:string;price:number|null;status:"coming-soon"|"unknown"}
export interface EventSession {id:string;url:string;label:string}
export interface EventDetail {title:string;url:string;seating:"numbered"|"unknown";sessions:EventSession[];publicText:string}
export interface SessionDetail {url:string;title:string;date:string|null;time:string|null;publicText:string;seatAvailability:"unverified"}
function slug(v:string){if(!slugPattern.test(v)||v.length>180)throw Error("Geçersiz adres.");return v;}
function citySlug(v:string){const key=slug(v);if(!cities.some(c=>c[0]===key))throw Error("Bu şehir deneysel sürümde desteklenmiyor.");return key;}
function official(raw:string){try{const u=new URL(raw,BASE);return u.origin===BASE?u:null;}catch{return null;}}
function poster(raw?:string){if(!raw)return undefined;try{const u=new URL(raw,BASE);return u.protocol==="https:"&&u.hostname==="cdn.bubilet.com.tr"?u.href:undefined;}catch{return undefined;}}
const cache=new Map<string,{expires:number;promise:Promise<string>}>();
async function html(path:string){
 const existing=cache.get(path);if(existing&&existing.expires>Date.now())return existing.promise;
 if(cache.size>=100)cache.delete(cache.keys().next().value!);
 const promise=(async()=>{const r=await fetch(BASE+path,{headers:{Accept:"text/html","Accept-Language":"tr-TR,tr;q=0.9"},redirect:"error",cache:"no-store",signal:AbortSignal.timeout(12000)});if(!r.ok)throw Error("Bubilet HTTP "+r.status+".");const h=await r.text();if(/<title[^>]*>[^<]*(just a moment|access denied|request rejected)/i.test(h))throw Error("Bubilet erişim doğrulaması istiyor.");return h;})();
 cache.set(path,{expires:Date.now()+30000,promise});try{return await promise;}catch(e){if(cache.get(path)?.promise===promise)cache.delete(path);throw e;}
}
function price(s:string):number|null{
 // Multiple displayed prices may be old/new or multiple categories; don't guess.
 const matches=[...s.matchAll(/(?<![\d.,])(\d+(?:\.\d{3})*(?:,\d{1,2})?)\s*₺/g)];
 if(matches.length!==1)return null;
 const value=Number(matches[0]![1]!.replace(/\./g,"").replace(",","."));
 return Number.isFinite(value)?value:null;
}
export function parseEvents(source:string,city:string):EventCard[]{
 const $=cheerio.load(source),out=new Map<string,EventCard>();
 $("a[href]").each((_,el)=>{
  const a=$(el),url=official(a.attr("href")??"");
  if(!url)return;
  const parts=url.pathname.split("/").filter(Boolean);
  if(parts.length!==3||parts[0]!==city||parts[1]!=="etkinlik"||!slugPattern.test(parts[2]!))return;
  const id=parts[2]!,label=clean(a.text()),image=a.find("img").first(),alt=clean(image.attr("alt")??""),heading=clean(a.find("h2,h3,h4").first().text());
  const plain=label&&!/\d{1,2}\s+(Ocak|Şubat|Mart|Nisan|Mayıs|Haziran|Temmuz|Ağustos|Eylül|Ekim|Kasım|Aralık)|₺|Yakında Satışta|^\d+\s/.test(label)?label:"";
  const old=out.get(id);
  const title=heading||((alt&&alt!=="Image")?alt:"")||plain||old?.title||id.replace(/-/g," ");
  const display=label.length>(old?.display.length??0)?label:old?.display??label;
  out.set(id,{slug:id,title:heading||((alt&&alt!=="Image")?alt:"")||plain||old?.title||title,url:BASE+url.pathname,poster:poster(image.attr("src"))??old?.poster,display,price:price(display),status:/Yakında Satışta/i.test(display)?"coming-soon":"unknown"});
 });
 if(!out.size)throw Error("Etkinlik bağlantıları kaynak HTML'de bulunamadı; liste boş veya istemci tarafında yükleniyor olabilir.");
 return [...out.values()];
}
function visibleText($:ReturnType<typeof cheerio.load>){
 const root=$("body").clone();root.find("script,style,noscript,svg,nav,footer,header").remove();
 // Preserve boundaries between visible labels instead of joining numbers.
 root.find("*").each((_,el)=>{$(el).append(" ");});
 return clean(root.text()).slice(0,3500);
}
export function parseEvent(source:string,city:string,event:string):EventDetail{
 const $=cheerio.load(source),title=clean($("h1").first().text()),path="/"+city+"/etkinlik/"+event;
 if(!title)throw Error("Etkinlik başlığı doğrulanamadı.");
 const sessions=new Map<string,EventSession>();
 $("a[href]").each((_,el)=>{const a=$(el),u=official(a.attr("href")??"");if(!u||!u.pathname.startsWith(path+"/seans/"))return;const id=u.pathname.slice((path+"/seans/").length).replace(/\/$/,"");if(/^\d+$/.test(id))sessions.set(id,{id,url:BASE+u.pathname,label:clean(a.text())||"Biletler"});});
 const publicText=visibleText($);
 return {title,url:BASE+path,seating:/Koltuk Seçmeli/i.test(publicText)?"numbered":"unknown",sessions:[...sessions.values()],publicText};
}
const months=["ocak","şubat","mart","nisan","mayıs","haziran","temmuz","ağustos","eylül","ekim","kasım","aralık"];
export function parseSession(source:string,city:string,event:string,id:string):SessionDetail{
 const $=cheerio.load(source),title=clean($("h1").first().text());
 if(!title)throw Error("Seans başlığı doğrulanamadı.");
 const publicText=visibleText($),header=publicText.slice(0,600);
 const match=header.match(/\b(\d{1,2})\s+(Ocak|Şubat|Mart|Nisan|Mayıs|Haziran|Temmuz|Ağustos|Eylül|Ekim|Kasım|Aralık)\s+(\d{4})\s*,?\s*((?:[01]\d|2[0-3]):[0-5]\d)?/i);
 let date:string|null=null;
 if(match){const month=months.indexOf(match[2]!.toLocaleLowerCase("tr-TR"))+1;const candidate=match[3]+"-"+String(month).padStart(2,"0")+"-"+match[1]!.padStart(2,"0");const d=new Date(candidate+"T00:00:00Z");if(month>0&&Number.isFinite(d.valueOf())&&d.toISOString().slice(0,10)===candidate)date=candidate;}
 return {url:BASE+"/"+city+"/etkinlik/"+event+"/seans/"+id,title,date,time:match?.[4]??null,publicText,seatAvailability:"unverified"};
}
export async function listEvents(city:string,category="",query="",maxPrice?:number){
 const c=citySlug(city);if(!categories.some(x=>x[0]===category))throw Error("Kategori desteklenmiyor.");
 const all=parseEvents(await html("/"+c+(category?"/etiket/"+category:"")),c);
 const needle=query.trim().toLocaleLowerCase("tr-TR");
 return {events:all.filter(e=>(!needle||(e.title+" "+e.display).toLocaleLowerCase("tr-TR").includes(needle))&&(maxPrice===undefined||(e.price!==null&&e.price<=maxPrice))),listed:all.length,scope:"public-page-links",complete:false,priceNote:"Liste fiyatı tahminidir; birden çok fiyat varsa bilinmiyor. Seans fiyatı ve müsaitlik ayrıca doğrulanmalıdır."};
}
export async function getEvent(city:string,event:string){const c=citySlug(city),e=slug(event);return parseEvent(await html("/"+c+"/etkinlik/"+e),c,e);}
export async function getSession(city:string,event:string,id:string){const c=citySlug(city),e=slug(event);if(!/^\d{1,20}$/.test(id))throw Error("Geçersiz seans.");return parseSession(await html("/"+c+"/etkinlik/"+e+"/seans/"+id),c,e,id);}
