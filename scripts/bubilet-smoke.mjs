const base = "https://platform.api.bubilet.com.tr";
let failed = false;
for (const [name, city, tag] of [["Ankara konser",6,2],["Istanbul konser",34,2],["Ankara tiyatro",6,1],["Izmir stand-up",35,40]]) {
  try {
    const r = await fetch(base + "/v3/event/city/"+city+"/tag/"+tag, {headers:{Accept:"application/json","x-language":"tr-TR"},redirect:"error",signal:AbortSignal.timeout(15000)});
    console.log(name, "HTTP", r.status);
    if (!r.ok) { failed=true; if ([401,403,429].includes(r.status)) break; continue; }
    const data=await r.json();
    if (!Array.isArray(data)) throw new Error("Unexpected catalog schema");
    const sessions=data.flatMap(e=>Array.isArray(e.sessions)?e.sessions:[]).filter(s=>s.cityId===city);
    console.log("Events:",data.length,"Local sessions:",sessions.length);
  } catch(e) { console.error(name,e.message); failed=true; break; }
}
if(failed) process.exitCode=1;
