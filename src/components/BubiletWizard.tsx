"use client";
import {useState,useEffect} from "react";
import type {EventCard,EventDetail,SessionDetail} from "@/lib/bubilet/catalog";
import styles from "./BiletinialWizard.module.css";
function useData<T>(url:string|null){
 const [state,setState]=useState<{url:string;value?:T;error?:string}|null>(null);
 useEffect(()=>{if(!url)return;const c=new AbortController();void(async()=>{try{const r=await fetch(url,{signal:c.signal});const v=await r.json();if(!r.ok)throw Error(v.error??"Veri alınamadı.");if(!c.signal.aborted)setState({url,value:v});}catch(e){if(!c.signal.aborted)setState({url,error:e instanceof Error?e.message:String(e)});}})();return()=>c.abort();},[url]);
 return state?.url===url?state:{value:undefined,error:undefined};
}
const api=(stage:string,p:Record<string,string>={})=>"/api/bubilet?"+new URLSearchParams({stage,...p});
export default function BubiletWizard(){
 const [city,setCity]=useState("ankara"),[category,setCategory]=useState(""),[query,setQuery]=useState(""),[maxPrice,setMaxPrice]=useState(""),[event,setEvent]=useState(""),[id,setId]=useState(""),[search,setSearch]=useState<string|null>(null);
 const options=useData<{cities:[string,string][];categories:[string,string][]}>(api("options"));
 const results=useData<{events:EventCard[];listed:number;priceNote:string}>(search);
 const detail=useData<EventDetail>(event?api("event",{city,event}):null);
 const session=useData<SessionDetail>(event&&id?api("session",{city,event,id}):null);
 const reset=()=>{setEvent("");setId("");setSearch(null);};
 const status=(s:{value?:unknown;error?:string})=>s.error?<p role="alert">{s.error}</p>:!s.value?<p role="status">Yükleniyor…</p>:null;
 return <main className={styles.page}><header><a href="/">← Cineverse</a> · <a href="/biletinial">Biletinial</a><h1>Etkinlik Bileti Alacağım <small>Bubilet / deneysel</small></h1><p>Konser, tiyatro ve stand-up keşfi. Herkese açık sayfalardaki etkinlikleri okur; satın alma Bubilet üzerinden yapılır.</p></header>
 <section className={styles.panel}><h2>1. Etkinlik ara</h2>{status(options)}<div className={styles.fields}><label>Şehir<select value={city} onChange={e=>{setCity(e.target.value);reset();}}>{options.value?.cities.map(([v,n])=><option key={v} value={v}>{n}</option>)}</select></label><label>Kategori<select value={category} onChange={e=>{setCategory(e.target.value);reset();}}>{options.value?.categories.map(([v,n])=><option key={v} value={v}>{n}</option>)}</select></label><label>Etkinlik ara<input value={query} onChange={e=>{setQuery(e.target.value);reset();}} placeholder="Sanatçı, oyun, etkinlik"/></label><label>Azami liste fiyatı (TL)<input type="number" min="0" value={maxPrice} onChange={e=>{setMaxPrice(e.target.value);reset();}} placeholder="Sınır yok"/></label></div><button className={styles.primary} onClick={()=>{setEvent("");setId("");setSearch(api("events",{city,category,query,maxPrice}));}}>Etkinlikleri bul</button></section>
 {search&&<section className={styles.panel}><h2>2. Etkinlikler</h2>{status(results)}{results.value&&<><p>{results.value.events.length}/{results.value.listed} bağlantı eşleşti. Yalnızca kaynak sayfada bulunan kayıtlar; tüm katalog garantisi yoktur.</p><div className={styles.films}>{results.value.events.map(e=><button key={e.slug} aria-pressed={event===e.slug} className={event===e.slug?styles.selected:""} onClick={()=>{setEvent(e.slug);setId("");}}>{e.poster&&<img src={e.poster} alt="" loading="lazy"/>}<strong>{e.title}</strong><small>{e.price===null?"Fiyat doğrulanmadı":e.price.toLocaleString("tr-TR")+" TL"}</small>{e.status==="coming-soon"&&<small>Yakında satışta</small>}<small>{e.display}</small></button>)}</div><p>{results.value.priceNote}</p>{!results.value.events.length&&<p>Filtreye uygun etkinlik bulunamadı.</p>}</>}</section>}
 {event&&<section className={styles.panel}><h2>3. Seanslar</h2>{status(detail)}{detail.value&&<><h3>{detail.value.title}</h3><p>{detail.value.seating==="numbered"?"Koltuk seçmeli":"Oturma düzeni doğrulanmadı"}</p><a href={detail.value.url} target="_blank" rel="noreferrer">Resmî etkinlik sayfası ↗</a><div className={styles.sessions}>{detail.value.sessions.map(s=><article key={s.id}><strong>{s.label} · {s.id}</strong><button onClick={()=>setId(s.id)}>Seans bilgisi</button><a href={s.url} target="_blank" rel="noreferrer">Bilet ekranı ↗</a></article>)}</div>{!detail.value.sessions.length&&<p>Kaynak HTML'de seans bağlantısı bulunamadı. Resmî etkinlik sayfasından kontrol et.</p>}</>}</section>}
 {id&&<section className={styles.panel}><h2>4. Seans ayrıntıları</h2>{status(session)}{session.value&&<><h3>{session.value.title}</h3><p>{session.value.date??"Tarih doğrulanmadı"} · {session.value.time??"Saat doğrulanmadı"}</p><p>Koltuk müsaitliği doğrulanmadı.</p><details><summary>Kaynak sayfa metni (deneysel)</summary><p>{session.value.publicText}</p></details><a href={session.value.url} target="_blank" rel="noreferrer">Bubilet'te bilet ekranına git ↗</a></>}</section>}
 </main>;
}
