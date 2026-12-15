import {test} from "node:test";
import assert from "node:assert/strict";
import {parseEvents,parseEvent,parseSession} from "../src/lib/bubilet/catalog";
test("deduplicates public event links and excludes external and other-city links",()=>{
 const e=parseEvents('<a href="/ankara/etkinlik/ornek"><h3>Örnek</h3></a><a href="/ankara/etkinlik/ornek">6 Ekim 21:00 2.250₺</a><a href="https://example.org/ankara/etkinlik/fake">Fake</a><a href="/izmir/etkinlik/ornek">İzmir</a>',"ankara");
 assert.equal(e.length,1);assert.equal(e[0]?.title,"Örnek");assert.equal(e[0]?.price,2250);
});
test("only exact event session links and explicit numbered seating",()=>{
 const e=parseEvent('<h1>Örnek</h1><p>Koltuk Seçmeli</p><a href="/ankara/etkinlik/ornek/seans/123">Biletler</a><a href="/ankara/etkinlik/baska/seans/456">Biletler</a>',"ankara","ornek");
 assert.equal(e.seating,"numbered");assert.deepEqual(e.sessions.map(s=>s.id),["123"]);
});
test("explicit session date and time, no guessed year",()=>{
 const e=parseSession('<h1>Örnek</h1><p>6 Ekim 2026, 21:00</p>',"ankara","ornek","123");
 assert.equal(e.date,"2026-10-06");assert.equal(e.time,"21:00");assert.equal(e.seatAvailability,"unverified");
 assert.equal(parseSession('<h1>Örnek</h1><p>6 Ekim 21:00</p>',"ankara","ornek","123").date,null);
});

test("discounted or multiple displayed prices remain ambiguous",()=>{
 const e=parseEvents('<a href="/ankara/etkinlik/ornek"><h3>Örnek</h3></a><a href="/ankara/etkinlik/ornek">6 Ekim 21:00 2500₺1500₺</a>',"ankara");
 assert.equal(e[0]?.price,null);
});
