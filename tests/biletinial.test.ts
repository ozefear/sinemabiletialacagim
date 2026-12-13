import {test} from "node:test";
import assert from "node:assert/strict";
import {parseCities,parseFilms,parseEvent,parseDates,parseShowtimes} from "../src/lib/biletinial/catalog";
test("Biletinial HAR markup: city, poster, event and schedule",()=>{
 const cities=parseCities('<select name="city"><option data-country="3" data-id="3" data-name="Ankara" value="ankara">Ankara</option></select>');
 assert.deepEqual(cities,[{id:"3",slug:"ankara",name:"Ankara"}]);
 const poster="https://b6s54eznn8xq.merlincdn.net/Uploads/Films/test.png";
 const films=parseFilms('<li class="hpv2-event-card"><a class="hpv2-event-card__visual"><img src="https://b6s54eznn8xq.merlincdn.net/dist/assets/img/IMAX_Bant.png"><img src="'+poster+'"></a><h3><a href="/tr-tr/sinema/2-aile-arasinda">2 Aile Arasında</a></h3><span class="hpv2-event-card__price"><strong>₺385</strong></span></li>');
 assert.equal(films[0]?.posterUrl,poster);assert.equal(films[0]?.startingPrice,"₺385");
 assert.deepEqual(parseEvent('<script>var eventId = 75175; var eventDetailConfig = {isInVision: true};</script>'),{eventId:"75175",presale:false});
 assert.deepEqual(parseDates('<div id="yn_dateList"><a data-date="2026-12-13"></a></div>'),["2026-12-13"]);
 const rows=parseShowtimes('<div class="yn_cinema"><h2 class="yn_cinema_info_titleh2"><a href="/tr-tr/mekan/world-cinezone-gordion">World Cine Zone Gordion</a></h2><div class="yn_cinema_salon_info"><h2>IMAX</h2><span>IMAX 2D Türkçe</span><button data-title="19026424">21:45</button><button disabled data-title="1">18:45</button></div></div>',"2026-12-13",films[0]!.url);
 assert.equal(rows.length,1);assert.equal(rows[0]?.id,"19026424");assert.equal(rows[0]?.format,"IMAX 2D Türkçe");assert.equal(rows[0]?.showtimesUrl,"https://biletinial.com/tr-tr/sinema/2-aile-arasinda#tickets_section");
 assert.deepEqual(rows[0]?.booking,{method:"POST",action:"https://biletinial.com/tr-tr/sinema/koltuk_secimi",fields:{seanceId:"19026424"}});
});

import {hasFutureStart} from "../src/lib/biletinial/showtimeClock";
test("Acity 17:00 is filtered at and after its start in Turkey",()=>{
 const session={date:"2026-12-13",time:"17:00"};
 assert.equal(hasFutureStart(session,Date.parse("2026-12-13T13:59:59Z")),true);
 assert.equal(hasFutureStart(session,Date.parse("2026-12-13T14:00:00Z")),false);
 assert.equal(hasFutureStart(session,Date.parse("2026-12-13T14:11:00Z")),false);
 assert.equal(hasFutureStart({date:"2026-12-13",time:"21:45"},Date.parse("2026-12-13T14:11:00Z")),true);
 assert.equal(hasFutureStart({date:"2026-12-14",time:"00:15"},Date.parse("2026-12-13T20:59:00Z")),true);
});
