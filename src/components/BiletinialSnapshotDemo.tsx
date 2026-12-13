"use client";
import {useState} from "react";
import BiletinialSeatInspector from "./BiletinialSeatInspector";
import styles from "./BiletinialWizard.module.css";
export default function BiletinialSnapshotDemo(){
 const [open,setOpen]=useState(true);
 return <main className={styles.page}><header><a href="/biletinial">← Seanslara dön</a><h1>Koltuk planı testi</h1><p>Yalnızca elindeki kaydı analiz eder; güncel seans sorgusu yapmaz.</p></header>{open?<BiletinialSeatInspector sessionId="" title="Yerel kayıt" onClose={()=>setOpen(false)}/>:<button onClick={()=>setOpen(true)}>Yeni plan aç</button>}</main>;
}
