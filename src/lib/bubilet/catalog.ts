const API="https://platform.api.bubilet.com.tr";
const WEB="https://www.bubilet.com.tr";
export const cities=[["ankara","Ankara"]] as const;
export const categories=[["konser","Konser"]] as const;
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
const eventUrl=(slug:string)=>WEB+"/ankara/etkinlik/"+slug;
function validate(city:string,category="konser"){if(city!=="ankara"||(category!==""&&category!=="konser"))throw Error("HAR ile doğrulanan kapsam: Ankara / Konser. Diğer şehir ve kategorilerin kimlikleri henüz doğrulanmadı.");}
export interface EventSession {id:string;url:string;label:string;date:string;time:string;venue:string;price:number|null;soldOut:boolean;promoteOnly:boolean}
export interface EventCard {slug:string;id:string;title:string;url:string;poster?:string;display:string;price:number|null;status:"coming-soon"|"unknown";sessions:EventSession[]}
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
function session(raw:unknown,slug:string,detail=false):EventSession|null{
 const s=obj(raw),key=id(detail?s.sessionId:s.id),date=dateTime(s.date);
 if(!key||!date||s.cityId!==6||s.hideSession===true)return null;
 const venue=str(s.venueName),promoteOnly=s.promoteOnly===true,soldOut=s.isSoldOut===true||s.isMarkedSoldOut===true;
 const p=num(detail?s.discountedPrice:s.minDiscountedPrice)??num(detail?s.price:s.minPrice);
 return {id:key,url:eventUrl(slug)+"/seans/"+key,label:localDate(date)+" "+localTime(date)+" · "+venue,date:localDate(date),time:localTime(date),venue,price:promoteOnly?null:p,soldOut,promoteOnly};
}
export function parseEvents(raw:unknown):EventCard[]{
 if(!Array.isArray(raw))throw Error("Etkinlik listesi JSON şeması değişmiş.");
 return raw.flatMap(v=>{const e=obj(v),slug=str(e.slug),title=str(e.name),key=id(e.id);if(!validSlug(slug)||!title||!key)return [];
 const sessions=list(e.sessions).map(s=>session(s,slug)).filter((s):s is EventSession=>s!==null);
 const img=list(e.files).map(obj).find(f=>f.displayArea==="dikeyResim")??list(e.files).map(obj)[0];
 const path=str(img?.url),poster=path.startsWith("/files/")&&!path.includes("..")?"https://cdn.bubilet.com.tr"+path:undefined;
 const upcoming=e.promoteOnly===true,price=upcoming?null:num(e.discountedPrice)??num(e.price);
 return [{slug,id:key,title,url:eventUrl(slug),poster,display:sessions.slice(0,3).map(s=>s.label).join(" · "),price,status:upcoming?"coming-soon" as const:"unknown" as const,sessions}];
 });
}
export function parseEvent(raw:unknown,e:EventCard):EventDetail{
 const d=obj(raw);if(!Array.isArray(d.sessions))throw Error("Seans JSON şeması değişmiş.");
 if(obj(d.queue).hasQueue===true&&obj(d.queue).isAdmitted!==true)throw Error("Etkinlik bekleme sırası gerektiriyor.");
 const sessions=d.sessions.map(s=>session(s,e.slug,true)).filter((s):s is EventSession=>s!==null);
 return {title:e.title,url:e.url,seating:d.sessions.some(v=>obj(v).hasSeatSelection===true)?"numbered":"unknown",sessions,publicText:""};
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
async function catalog(){return parseEvents(await json("/v3/event/city/6/tag/2"));}
export async function listEvents(city:string,category="konser",query="",maxPrice?:number){
 validate(city,category);const all=await catalog(),needle=query.trim().toLocaleLowerCase("tr-TR");
 return {events:all.filter(e=>(!needle||(e.title+" "+e.display).toLocaleLowerCase("tr-TR").includes(needle))&&(maxPrice===undefined||(e.price!==null&&e.price<=maxPrice))),listed:all.length,scope:"ankara-concert-api",complete:false,priceNote:"API liste fiyatı; hizmet bedeli ve uygulamaya özel kampanyalar dahil değildir."};
}
async function lookup(city:string,event:string){validate(city);if(!validSlug(event))throw Error("Geçersiz etkinlik.");const e=(await catalog()).find(v=>v.slug===event);if(!e)throw Error("Etkinlik Ankara konser kataloğunda bulunamadı.");return e;}
export async function getEvent(city:string,event:string){const e=await lookup(city,event);return parseEvent(await json("/v3/event/"+e.id+"/city/6/sessions",15000),e);}
export async function getSession(city:string,event:string,key:string):Promise<SessionDetail>{
 if(!/^\d{1,20}$/.test(key))throw Error("Geçersiz seans.");
 const e=await lookup(city,event),detail=await getEvent(city,event),s=detail.sessions.find(v=>v.id===key);
 if(!s)throw Error("Seans bu etkinliğe ait değil.");
 const {data,tickets}=parseTickets(await json("/v2/session/"+key+"/city/6/tickets",10000));
 if(id(data.eventId)!==e.id)throw Error("Etkinlik eşleşmesi doğrulanamadı.");
 let seatSummary:SeatSummary|undefined,seatError:string|undefined;
 if(data.hasSeatSelection===true&&data.isNewSeatingStructure===true&&data.isSessionActive===true&&data.isMarkedSoldOut!==true){
  try{const plan=await json("/session/"+key+"/design/detail",10000);if(obj(plan).seatingPlanId!==data.seatingPlanId)throw Error("Salon planı eşleşmedi.");seatSummary=parseSeatSummary(plan);}catch(err){seatError=err instanceof Error?err.message:String(err);}
 }
 const date=dateTime(data.eventDate);
 return {url:s.url,title:e.title,date:date?localDate(date):s.date,time:date?localTime(date):s.time,publicText:s.venue,seatAvailability:seatSummary?"snapshot":"unverified",tickets,seatSummary,seatError,capturedAt:new Date().toISOString()};
}
