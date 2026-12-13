import type {Seat,SeatMap,SeatGroup,RowRegion,SeatSide} from "../cineverse/types";
import {findAdjacentGroups,rankGroups} from "../cineverse/seatFinder";

type RecordValue=Record<string,unknown>;
const obj=(value:unknown):RecordValue=>value&&typeof value==="object"&&!Array.isArray(value)?value as RecordValue:{};
const scalar=(value:unknown)=>typeof value==="string"||typeof value==="number"?String(value):"";
const arr=(value:unknown):unknown[]=>Array.isArray(value)?value:[];
const validColor=(value:unknown)=>typeof value==="string"&&/^#[0-9a-f]{6}$/i.test(value)?value.toLowerCase():"";
export type SeatZone=`${RowRegion}-${SeatSide}`;
export const ZONES=["front-left","front-center","front-right","middle-left","middle-center","middle-right","back-left","back-center","back-right"] as const;
export interface Snapshot {
  sessionId:string;
  capturedAt?:string;
  limit:number;
  map:SeatMap;
  columns:number;
  warnings:string[];
  categories:{name:string;amount:number;remaining:number|null;min:number|null;coef:number|null;color:string}[];
}
export interface SnapshotAnalysis {snapshot:Snapshot;groups:SeatGroup[];matchingGroups:number;}
/** Extract just the inert JSON script. Do not render HTML, execute scripts,
 * retain authentication/session tokens, or send the source to a server. */
export function readSnapshotText(text:string):unknown {
  if(text.length>8_000_000)throw Error("Dosya çok büyük (en fazla 8 MB).");
  const value=text.trim().replace(/^\uFEFF/,"");
  if(value.startsWith("{"))return JSON.parse(value);
  const pattern=/<script\b[^>]*\bid\s*=\s*["']seatv2-boot["'][^>]*>([\s\S]*?)<\/script\s*>/i;
  const match=value.match(pattern);
  if(!match)throw Error("Koltuk verisi bulunamadı. Biletinial'da normal koltuk sayfasını aç ve HTML veya koltuk JSON dosyasını seç.");
  return JSON.parse(match[1]!);
}
export function parseSnapshot(value:unknown,expectedSession?:string):Snapshot {
  const boot=obj(value),sessionId=scalar(boot.seanceId);
  if(!/^\d+$/.test(sessionId))throw Error("Seans kimliği bulunamadı.");
  if(expectedSession&&sessionId!==expectedSession)throw Error("Bu dosya başka bir seansa ait. Doğru seansın dosyasını seç.");
  if(boot.layout!=="sirali"||!Array.isArray(boot.rows)||boot.rows.length===0)throw Error("Şimdilik yalnızca sıralı salonlar destekleniyor; bloklu veya numarasız planlar analiz edilmiyor.");
  if(boot.rows.length>20000||typeof boot.stageReversed!=="boolean")throw Error("Salon geometrisi doğrulanamadı.");
  const limit=Number(boot.selectionLimit);
  if(!Number.isSafeInteger(limit)||limit<1||limit>100)throw Error("Bilet sayısı sınırı doğrulanamadı.");
  const warnings:string[]=[];
  const categories=arr(boot.categories).map(obj).flatMap(c=>{
    const name=scalar(c.name),amount=c.amount;
    return name&&typeof amount==="number"&&Number.isFinite(amount)&&amount>=0?[{name,amount,remaining:typeof c.remaining==="number"?c.remaining:null,min:typeof c.min==="number"?c.min:null,coef:typeof c.coef==="number"?c.coef:null,color:validColor(c.color)}]:[];
  });
  const subscription=obj(boot.subscription);
  if(subscription.active===true)throw Error("Abonmana özel planlar henüz desteklenmiyor.");
  if(boot.disabledMessage)throw Error("Kaynak sayfa bu seans için satışın devre dışı olduğunu bildiriyor.");
  if(boot.warning)warnings.push("Kaynak sayfada bir satış uyarısı var; müsaitliği resmî siteden doğrula.");
  const restricted=new Set(arr(boot.restrictedSeatIds).map(scalar));
  const byRow=new Map<string,{label:string;cells:RecordValue[]}>();
  for(const raw of boot.rows){
    const r=obj(raw),key=scalar(r.rowKey),label=scalar(r.row);
    if(!key)throw Error("Sıra bilgisi eksik.");
    if(!byRow.has(key))byRow.set(key,{label,cells:[]});
    byRow.get(key)!.cells.push(r);
  }
  const physicalRows=[...byRow.values()];
  const columns=Math.max(...physicalRows.map(r=>r.cells.length));
  if(columns>300||physicalRows.length>300)throw Error("Salon boyutu desteklenmiyor.");
  // Official seatV2.js: stageReversed true = top, false = bottom.
  // Rotate a bottom-screen layout by 180° for a screen-top display.
  // Shared finder orientation "top" uses rowIndex=0 as back and increasing
  // columns left-to-right. Preserve blank physical rows and cells.
  const displayRows=boot.stageReversed?physicalRows:[...physicalRows].reverse();
  const rows=displayRows.map((row,displayIndex)=>{
    const rowIndex=displayRows.length-1-displayIndex;
    const seats:Seat[]=[];
    for(let i=0;i<row.cells.length;i++){
      const cell=row.cells[i]!,name=scalar(cell.name).replace(/\s+/g,""),type=cell.type;
      if(!name||type===3||type===5)continue;
      const number=Number(name.match(/(\d+)$/)?.[1]);
      const id=scalar(cell.id),group=scalar(cell.group);
      const col=boot.stageReversed?i:columns-1-i;
      const paired=type===2&&!!group;
      const pairMatches=paired?row.cells.filter(x=>x.type===2&&scalar(x.group)===group):[];
      const neighbour=(x:RecordValue|undefined)=>x?.type===2&&scalar(x.group)===group;
      const validPair=type!==2||(paired&&pairMatches.length===2&&(neighbour(row.cells[i-1])||neighbour(row.cells[i+1])));
      const handicapped=type===4;
      const known=type===1||type===2||type===4||type===10;
      const free=known&&Number.isSafeInteger(number)&&number>0&&!!id&&Number(id)>0&&cell.status===0&&cell.closed===false&&!restricted.has(id)&&!handicapped&&type!==10&&validPair;
      const color=validColor(cell.color);
      const state:Seat["state"]=free?"free":handicapped?"other":cell.status===1||cell.status===2||cell.closed===true||type===10?"occupied":"unknown";
      seats.push({row:row.label,rowIndex,col,number:Number.isSafeInteger(number)&&number>0?number:0,areaCategoryCode:color||"default",area:0,occupied:!free,handicapped,loveseat:paired,pairId:paired?rowIndex+":"+group:undefined,state});
    }
    return {letter:row.label,rowIndex,seats:seats.sort((a,b)=>a.col-b.col)};
  });
  const all=rows.flatMap(r=>r.seats);
  if(rows.some(r=>r.seats.length&&!/^[\p{L}\p{N} _-]+$/u.test(r.letter)))throw Error("Desteklenmeyen sıra etiketi.");
  if(!all.length)throw Error("Numaralı koltuk bulunamadı.");
  const available=all.filter(s=>s.state==="free").length;
  const capturedAt=typeof boot.capturedAt==="string"&&Number.isFinite(Date.parse(boot.capturedAt))?boot.capturedAt:undefined;
  return {sessionId,limit,columns,warnings,categories,capturedAt,map:{rows,totalRows:rows.length,totalSeats:all.length,occupiedSeats:all.filter(s=>s.state==="occupied").length,availableSeats:available,orientation:"top",capturedAt}};
}
export function analyzeSnapshot(snapshot:Snapshot,party:number,zones:SeatZone[]=[]):SnapshotAnalysis {
  if(!Number.isInteger(party)||party<1||party>Math.min(snapshot.limit,9))throw Error("Bu salon için 1–"+Math.min(snapshot.limit,9)+" kişi seç.");
  const groups=findAdjacentGroups(snapshot.map,party,"top").filter(g=>!zones.length||zones.includes(`${g.region}-${g.side}`));
  // Group ranking is an approximate viewing-position score, not ticket availability.
  return {snapshot,matchingGroups:groups.length,groups:rankGroups(groups,snapshot.map,[],"top").slice(0,5)};
}
