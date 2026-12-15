const API="https://platform.api.bubilet.com.tr";
const WEB="https://www.bubilet.com.tr";
import {cityId,categoryId,mainCategories} from "./options";
export {cities,categories} from "./options";
type Obj=Record<string,unknown>;
const obj=(v:unknown):Obj=>v&&typeof v==="object"&&!Array.isArray(v)?v as Obj:{};
const list=(v:unknown):unknown[]=>Array.isArray(v)?v:[];
const str=(v:unknown)=>typeof v==="string"?v:"";
const num=(v:unknown)=>typeof v==="number"&&Number.isFinite(v)&&v>=0?v:null;
const id=(v:unknown)=>typeof v==="number"&&Number.isSafeInteger(v)&&v>0?String(v):"";
const validSlug=(v:string)=>/^[a-z0-9][a-z0-9-]{0,179}$/.test(v);
const dateTime=(v:unknown)=>{const s=str(v);return /^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:\d{2})$/.test(s)&&Number.isFinite(Date.parse(s))?s:"";};
function localDate(v:string){return new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Istanbul",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(v));}
function localTime(v:string){return new Intl.DateTimeFormat("tr-TR",{timeZone:"Europe/Istanbul",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(new Date(v));}
const eventUrl=(slug:string,city:string)=>WEB+"/"+city+"/etkinlik/"+slug;
export interface EventSession {id:string;url:string;label:string;date:string;time:string;venue:string;price:number|null;soldOut:boolean;promoteOnly:boolean}
export interface EventCard {slug:string;id:string;city:string;category:string;title:string;url:string;poster?:string;display:string;price:number|null;status:"coming-soon"|"unknown";sessions:EventSession[]}
export interface EventDetail {title:string;url:string;seating:"numbered"|"unknown";sessions:EventSession[];publicText:string}
export interface Ticket {id:string;name:string;price:number|null;serviceFee:number|null;remaining:number|null;active:boolean;appOffer:number|null;webOffer:number|null}
export interface SeatSummary {total:number;selectable:number;sold:number;reserved:number;other:number;blocks:{name:string;total:number;selectable:number}[]}
export interface SessionDetail {url:string;title:string;date:string|null;time:string|null;publicText:string;seatAvailability:"unverified"|"snapshot";tickets:Ticket[];seatSummary?:SeatSummary;seatError?:string;capturedAt:string}
const cache=new Map<string,{until:number;promise:Promise<unknown>}>();
async function json(path:string,ttl=30000):Promise<unknown>{
 const old=cache.get(path);if(old&&old.until>Date.now())return old.promise;
 if(cache.size>=100)cache.delete(cache.keys().next().value!);
 const promise=(async()=>{const r=await fetch(API+path,{headers:{Accept:"application/json","x-language":"tr-TR"},redirect:"error",cache:"no-store",signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error("Bubilet veri API HTTP "+r.status+(r.status===401?" — yetkili API erişimi gerekiyor.":r.status===403?" — erişim reddedildi.":"."));if(!r.headers.get("content-type")?.includes("json"))throw Error("Bubilet JSON yerine farklı bir yanıt döndürdü.");return r.json();})();
 cache.set(path,{until:Date.now()+ttl,promise});try{return await promise;}catch(e){if(cache.get(path)?.promise===promise)cache.delete(path);throw e;}
}
function offer(v:unknown,channel:"app"|"web"){const c=obj(obj(v)[channel]);return c.isDepleted===false?num(c.price):null;}
function session(raw:unknown,slug:string,city:string,detail=false):EventSession|null{
 const s=obj(raw),key=id(detail?s.sessionId:s.id),date=dateTime(s.date);
 if(!key||!date||s.cityId!==cityId(city)||s.hideSession===true)return null;
 const venue=str(s.venueName),promoteOnly=s.promoteOnly===true,soldOut=s.isSoldOut===true||s.isMarkedSoldOut===true;
 const p=num(detail?s.discountedPrice:s.minDiscountedPrice)??num(detail?s.price:s.minPrice);
 return {id:key,url:eventUrl(slug,city)+"/seans/"+key,label:localDate(date)+" "+localTime(date)+" · "+venue,date:localDate(date),time:localTime(date),venue,price:promoteOnly?null:p,soldOut,promoteOnly};
}
export function parseEvents(raw:unknown,city="ankara",category="konser"):EventCard[]{
 if(!Array.isArray(raw))throw Error("Etkinlik listesi JSON şeması değişmiş.");
 return raw.flatMap(v=>{const e=obj(v),slug=str(e.slug),title=str(e.name),key=id(e.id);if(!validSlug(slug)||!title||!key)return [];
 const sessions=uniqueSessions(list(e.sessions).map(s=>session(s,slug,city)).filter((s):s is EventSession=>s!==null));
 const img=list(e.files).map(obj).find(f=>f.displayArea==="dikeyResim")??list(e.files).map(obj)[0];
 const path=str(img?.url),poster=path.startsWith("/files/")&&!path.includes("..")?"https://cdn.bubilet.com.tr"+path:undefined;
 const upcoming=e.promoteOnly===true,price=upcoming?null:num(e.discountedPrice)??num(e.price);
 return [{slug,id:key,city,category,title,url:eventUrl(slug,city),poster,display:sessions.slice(0,3).map(s=>s.label).join(" · "),price,status:upcoming?"coming-soon" as const:"unknown" as const,sessions}];
 });
}
export function parseEvent(raw:unknown,e:EventCard):EventDetail{
 const d=obj(raw);if(!Array.isArray(d.sessions))throw Error("Seans JSON şeması değişmiş.");
 if(obj(d.queue).hasQueue===true&&obj(d.queue).isAdmitted!==true)throw Error("Etkinlik bekleme sırası gerektiriyor.");
 const sessions=uniqueSessions(d.sessions.map(s=>session(s,e.slug,e.city,true)).filter((s):s is EventSession=>s!==null));
 return {title:e.title,url:e.url,seating:d.sessions.some(v=>obj(v).cityId===cityId(e.city)&&obj(v).hasSeatSelection===true)?"numbered":"unknown",sessions,publicText:""};
}
export function parseTickets(raw:unknown){
 const d=obj(raw);if(!Array.isArray(d.sessionTickets))throw Error("Bilet kategorileri JSON şeması değişmiş.");
 if(obj(d.queue).hasQueue===true&&obj(d.queue).isAdmitted!==true)throw Error("Seans bekleme sırası gerektiriyor.");
 const tickets:Ticket[]=d.sessionTickets.flatMap(v=>{const t=obj(v),key=id(t.ticketId);if(!key)return [];
 return [{id:key,name:str(t.seatGroupName)||str(t.ticketCategoryName)||"Bilet",price:num(t.discountedPrice)??num(t.price),serviceFee:num(t.serviceFee),remaining:num(t.remainingTickets),active:t.isActive===true&&t.isSelectable===true&&t.isMarkedSoldOut!==true&&t.promoteOnly!==true,appOffer:offer(t.discountCampaign,"app"),webOffer:offer(t.discountCampaign,"web")}];});
 return {data:d,tickets};
}
export function parseSeatSummary(raw:unknown):SeatSummary{
 const d=obj(raw);
 if(d.reservationsDegraded!==false||!Array.isArray(d.groups)||!Array.isArray(d.selectableSeatDetailIds)||!Array.isArray(d.soldSeatDetailIds)||!Array.isArray(d.reservedSeatDetailIds)||!Array.isArray(d.mustBuySeatDetailIds)||d.hasCombinedTicket===true)throw Error("Koltuk müsaitliği güvenilir biçimde doğrulanamadı.");
 const set=(v:unknown)=>new Set(list(v).map(id).filter(Boolean));
 const selectable=set(d.selectableSeatDetailIds),sold=set(d.soldSeatDetailIds),reserved=set(d.reservedSeatDetailIds),required=set(d.mustBuySeatDetailIds);
 let total=0,free=0,soldCount=0,reservedCount=0;
 const seen=new Set<string>(),blocks:SeatSummary["blocks"]=[];
 for(const rawGroup of d.groups){const g=obj(rawGroup);let n=0,a=0;
  for(const rawRow of list(g.rows)){const row=obj(rawRow);if(!str(row.r)||str(row.r).startsWith("__"))continue;
   const ids=list(row.d),types=list(row.t);if(ids.length!==types.length)throw Error("Koltuk dizileri eşleşmiyor.");
   for(let i=0;i<ids.length;i++){const key=id(ids[i]),typed=!!id(types[i]);
    // Sold seats may have no ticket category (t=0); explicit status IDs still identify physical seats.
    if(!key||seen.has(key)||(!typed&&!sold.has(key)&&!reserved.has(key)&&!required.has(key)&&!selectable.has(key)))continue;
    seen.add(key);n++;total++;
    if(sold.has(key)){soldCount++;continue;}if(reserved.has(key)){reservedCount++;continue;}
    if(typed&&selectable.has(key)&&!required.has(key)){a++;free++;}
   }
  }
  if(n)blocks.push({name:str(g.name)||"Blok",total:n,selectable:a});
 }
 if(!total)throw Error("Numaralı koltuk bulunamadı.");
 return {total,selectable:free,sold:soldCount,reserved:reservedCount,other:total-free-soldCount-reservedCount,blocks};
}
function uniqueSessions(sessions:EventSession[]):EventSession[]{
 return [...new Map(sessions.map(s=>[s.id,s])).values()].sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time)||a.id.localeCompare(b.id));
}
export function validateDateRange(first="",last=""){
 for(const d of [first,last])if(d){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(d))throw Error("Geçersiz tarih.");
  const value=new Date(d+"T00:00:00Z");
  if(!Number.isFinite(value.getTime())||value.toISOString().slice(0,10)!==d)throw Error("Geçersiz tarih.");
 }
 if(first&&last&&first>last)throw Error("Başlangıç tarihi bitiş tarihinden sonra olamaz.");
}
export function filterEvents(all:EventCard[],query="",maxPrice?:number,first="",last=""){
 validateDateRange(first,last);
 if(maxPrice!==undefined&&(!Number.isFinite(maxPrice)||maxPrice<0))throw Error("Geçersiz fiyat.");
 const needle=query.trim().toLocaleLowerCase("tr-TR");
 return all.flatMap(e=>{
  const sessions=e.sessions.filter(s=>(!first||s.date>=first)&&(!last||s.date<=last)&&(maxPrice===undefined||(!s.soldOut&&!s.promoteOnly&&s.price!==null&&s.price<=maxPrice)));
  if(!sessions.length||needle&&!(e.title+" "+sessions.map(s=>s.label).join(" ")).toLocaleLowerCase("tr-TR").includes(needle))return [];
  const prices=sessions.filter(s=>!s.soldOut&&!s.promoteOnly&&s.price!==null).map(s=>s.price!);
  return [{...e,sessions,display:sessions.slice(0,3).map(s=>s.label).join(" · "),price:prices.length?Math.min(...prices):null,status:sessions.every(s=>s.promoteOnly)?"coming-soon" as const:"unknown" as const}];
 }).sort((a,b)=>(a.sessions[0]!.date+a.sessions[0]!.time).localeCompare(b.sessions[0]!.date+b.sessions[0]!.time)||a.title.localeCompare(b.title,"tr"));
}
async function catalog(city:string,category:string){
 const cid=cityId(city),tag=categoryId(category);
 if(tag===0)throw Error("Tek bir kaynak kategori seçilmeli.");
 return parseEvents(await json("/v3/event/city/"+cid+"/tag/"+tag),city,category);
}
export async function listEvents(city:string,category="konser",query="",maxPrice?:number,first="",last=""){
 cityId(city);categoryId(category);validateDateRange(first,last);
 const requested=category==="all"?mainCategories.map(c=>c[0]):[category],all=new Map<string,EventCard>();
 const errors:{category:string;message:string}[]=[],scannedCategories:string[]=[];
 for(const cat of requested){
  try{
   for(const e of await catalog(city,cat)){
    const old=all.get(e.id);
    all.set(e.id,old?{...old,sessions:uniqueSessions([...old.sessions,...e.sessions])}:e);
   }
   scannedCategories.push(cat);
  }catch(err){errors.push({category:cat,message:err instanceof Error?err.message:String(err)});break;}
 }
 if(!scannedCategories.length&&errors.length)throw Error(errors[0]!.message);
 const local=[...all.values()].filter(e=>e.sessions.length>0);
 return {events:filterEvents(local,query,maxPrice,first,last),listed:local.length,scope:"city-category-api",complete:false,scannedCategories,requestedCategories:requested,errors,priceNote:"Seçilen şehir ve tarih aralığındaki seansların en düşük API liste fiyatı; hizmet bedeli ve uygulamaya özel kampanyalar dahil değildir. Fiyat filtresinde tükenmiş ve ön duyuru seansları elenir."};
}
async function lookup(city:string,event:string,category:string){
 cityId(city);categoryId(category);if(!validSlug(event))throw Error("Geçersiz etkinlik.");
 const requested=category==="all"?mainCategories.map(c=>c[0]):[category];
 for(const cat of requested){const e=(await catalog(city,cat)).find(v=>v.slug===event&&v.sessions.length>0);if(e)return e;}
 throw Error("Etkinlik seçilen şehir ve kategoride bulunamadı.");
}
export async function getEvent(city:string,event:string,category="konser"){
 const e=await lookup(city,event,category);return parseEvent(await json("/v3/event/"+e.id+"/city/"+cityId(city)+"/sessions",15000),e);
}
export async function getSession(city:string,event:string,key:string,category="konser"):Promise<SessionDetail>{
 if(!/^\d{1,20}$/.test(key))throw Error("Geçersiz seans.");
 const e=await lookup(city,event,category),detail=parseEvent(await json("/v3/event/"+e.id+"/city/"+cityId(city)+"/sessions",15000),e),s=detail.sessions.find(v=>v.id===key);
 if(!s)throw Error("Seans bu etkinliğe ait değil.");
 const {data,tickets}=parseTickets(await json("/v2/session/"+key+"/city/"+cityId(city)+"/tickets",10000));
 if(id(data.eventId)!==e.id)throw Error("Etkinlik eşleşmesi doğrulanamadı.");
 let seatSummary:SeatSummary|undefined,seatError:string|undefined;
 if(data.hasSeatSelection===true&&data.isNewSeatingStructure===true&&data.isSessionActive===true&&data.isMarkedSoldOut!==true){
  try{const plan=await json("/session/"+key+"/design/detail",10000);if(obj(plan).seatingPlanId!==data.seatingPlanId)throw Error("Salon planı eşleşmedi.");seatSummary=parseSeatSummary(plan);}catch(err){seatError=err instanceof Error?err.message:String(err);}
 }
 const date=dateTime(data.eventDate);
 return {url:s.url,title:e.title,date:date?localDate(date):s.date,time:date?localTime(date):s.time,publicText:s.venue,seatAvailability:seatSummary?"snapshot":"unverified",tickets,seatSummary,seatError,capturedAt:new Date().toISOString()};
}
