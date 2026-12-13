"use client";
import {useState,useMemo} from "react";
import {parseSnapshot,readSnapshotText,analyzeSnapshot,ZONES,type Snapshot,type SeatZone} from "@/lib/biletinial/seatSnapshot";
import styles from "./BiletinialWizard.module.css";
const labels=["Ön sol","Ön orta","Ön sağ","Orta sol","Orta merkez","Orta sağ","Arka sol","Arka orta","Arka sağ"];
export default function BiletinialSeatInspector({sessionId,title,onClose,providedSnapshot,initialParty=2,initialZones=[]}:{sessionId:string;title:string;onClose:()=>void;providedSnapshot?:Snapshot;initialParty?:number;initialZones?:SeatZone[]}){
  const [snapshot,setSnapshot]=useState<Snapshot|null>(providedSnapshot??null),[party,setParty]=useState(initialParty),[zones,setZones]=useState<SeatZone[]>(initialZones),[error,setError]=useState(""),[active,setActive]=useState(0),[busy,setBusy]=useState(false);
  const analysis=useMemo(()=>snapshot&&party<=Math.min(snapshot.limit,9)?analyzeSnapshot(snapshot,party,zones):null,[snapshot,party,zones]);
  const recommended=new Set((analysis?.groups[active]?.seats??[]).map(s=>s.rowIndex+":"+s.col));
  async function load(file:File){
    setBusy(true);setError("");setSnapshot(null);setActive(0);
    try{if(file.size>8_000_000)throw Error("En fazla 8 MB yüklenebilir.");const data=parseSnapshot(readSnapshotText(await file.text()),sessionId);setParty(p=>Math.min(p,data.limit,9));setSnapshot(data);}catch(e){setError(e instanceof Error?e.message:String(e));}finally{setBusy(false);}
  }
  return <section className={styles.inspect} aria-label="Koltuk analizi">
    <div className={styles.inspectHeader}><h3>{title} · Koltuk analizi</h3><button onClick={onClose}>Kapat</button></div>
    {!providedSnapshot&&<><p>Resmî koltuk ekranını normal şekilde aç. Tarayıcıda Ctrl+S ile HTML olarak kaydet, sonra dosyayı burada seç. JSON koltuk kaydı da kabul edilir. Dosya yalnızca bu tarayıcıda okunur; oturum bilgisi sunucuya gönderilmez.</p>
    <input aria-label="Koltuk planı dosyası" type="file" accept=".html,.htm,.json" disabled={busy} onChange={e=>{const f=e.target.files?.[0];if(f)void load(f);e.target.value="";}}/></>}
    {busy&&<p>Plan okunuyor…</p>}{error&&<p role="alert">{error}</p>}
    {snapshot&&!analysis&&<p role="alert">Bu seansın bilet sınırı {Math.min(snapshot.limit,9)} kişi. Daha küçük bir grup seçmek için genel arama tercihlerini değiştir.</p>}
    {analysis&&snapshot&&<>
      <p><strong>{snapshot.map.availableSeats}/{snapshot.map.totalSeats}</strong> seçilebilir koltuk · {snapshot.map.occupiedSeats} dolu/kapalı · {snapshot.map.totalSeats-snapshot.map.availableSeats-snapshot.map.occupiedSeats} diğer/belirsiz</p>
      <p>Bu bir anlık kayıttır; canlı müsaitlik garantisi değildir. {snapshot.capturedAt?"Kayıt: "+new Date(snapshot.capturedAt).toLocaleString("tr-TR",{timeZone:"Europe/Istanbul"}):"Kayıt zamanı bilinmiyor."}</p>
      {snapshot.warnings.map(s=><p role="alert" key={s}>{s}</p>)}
      <div className={styles.fields}><label>Kişi sayısı<select value={party} onChange={e=>{setParty(Number(e.target.value));setActive(0);}}>{Array.from({length:Math.min(snapshot.limit,9)},(_,i)=><option key={i+1}>{i+1}</option>)}</select></label></div>
      <div className={styles.zoneChoices}>{ZONES.map((z,i)=><button key={z} aria-pressed={zones.includes(z)} className={zones.includes(z)?styles.zoneChosen:""} onClick={()=>{setZones(old=>old.includes(z)?old.filter(x=>x!==z):[...old,z]);setActive(0);}}>{labels[i]}</button>)}</div>
      <p>{analysis.matchingGroups} uygun yan yana grup · En iyi 5 konum</p>
      <div className={styles.groupChoices}>{analysis.groups.map((g,i)=><button key={g.row+":"+g.seats[0]?.col} className={active===i?styles.zoneChosen:""} onClick={()=>setActive(i)} aria-pressed={active===i}>{g.row} · {g.seatNumbers.join(", ")} · {g.score}/100</button>)}</div>
      {!analysis.groups.length&&<p>Seçilen kriterlere uyan grup bulunamadı.</p>}
      <div className={styles.mapScroll}><div className={styles.seatPlan} style={{width:Math.max(320,snapshot.columns*25+64)}}><div className={styles.perde}>PERDE</div>{snapshot.map.rows.map(r=><div key={r.rowIndex} className={styles.seatRow} style={{gridTemplateColumns:"26px repeat("+snapshot.columns+", 22px) 26px"}}><span style={{gridColumn:1,gridRow:1}}>{r.seats.length?r.letter:""}</span>{r.seats.map(s=><span key={s.col} title={s.row+s.number+" · "+s.state} className={styles.seatCell+" "+(recommended.has(s.rowIndex+":"+s.col)?styles.seatRecommended:s.state==="free"?styles.seatFree:s.state==="occupied"?styles.seatOccupied:styles.seatOther)} style={{gridColumn:s.col+2,gridRow:1}}>{s.number||"?"}</span>)}<span style={{gridColumn:snapshot.columns+2,gridRow:1}}>{r.seats.length?r.letter:""}</span></div>)}</div></div>
      <p className={styles.legend}><i className={styles.seatFree}/> Boş <i className={styles.seatOccupied}/> Dolu/kapalı <i className={styles.seatOther}/> Diğer <i className={styles.seatRecommended}/> Önerilen</p>
      {snapshot.categories.length>0&&<><h4>Kaynak bilet fiyatları</h4><div className={styles.groupChoices}>{snapshot.categories.map((c,i)=><span key={i}>{c.name}: {c.amount.toLocaleString("tr-TR")} TL / kişi {c.remaining!==null?"· kalan "+c.remaining:""}</span>)}</div><p>Fiyat kategorileri koltuğa veya bilet koşullarına göre değişebilir; grup için kesin toplam değildir.</p></>}
    </>}
  </section>;
}
