import {test} from "node:test";
import assert from "node:assert/strict";
import {parseEvents,parseEvent,parseTickets,parseSeatSummary,filterEvents,validateDateRange} from "../src/lib/bubilet/catalog";
test("HAR catalog data preserves event ID, trailing slug hyphen and Turkey time",()=>{
 const a=parseEvents([{id:23644,slug:"crush-",name:"CRUSH",promoteOnly:true,price:99999,sessions:[{id:325887,cityId:6,date:"2027-01-30T18:00:00+00:00",promoteOnly:true}]}]);
 assert.equal(a[0]?.id,"23644");assert.equal(a[0]?.price,null);assert.equal(a[0]?.sessions[0]?.time,"21:00");
 assert.equal(parseEvent({sessions:[{sessionId:325887,cityId:6,date:"2027-01-30T18:00:00+00:00"}]},a[0]!).sessions[0]?.id,"325887");
});
test("ticket offers are separate and queue is respected",()=>{
 const a=parseTickets({sessionTickets:[{ticketId:778884,seatGroupName:"Parter",price:2000,serviceFee:43,remainingTickets:1,isActive:true,isSelectable:true,discountCampaign:{app:{price:600,isDepleted:false}}}]});
 assert.equal(a.tickets[0]?.price,2000);assert.equal(a.tickets[0]?.appOffer,600);assert.equal(a.tickets[0]?.remaining,1);
 assert.throws(()=>parseTickets({sessionTickets:[],queue:{hasQueue:true,isAdmitted:false}}),/bekleme/);
});
test("seat detail excludes row labels and sold, reserved or required seats",()=>{
 const s={reservationsDegraded:false,groups:[{name:"Parter",rows:[{r:"__rn:E:A",d:[9],t:[0]},{r:"A",d:[1,2,3,4,5],t:[10,10,10,10,0]}]}],selectableSeatDetailIds:[1,2,3,4],soldSeatDetailIds:[2],reservedSeatDetailIds:[3],mustBuySeatDetailIds:[4]};
 assert.deepEqual(parseSeatSummary(s),{total:4,selectable:1,sold:1,reserved:1,other:1,blocks:[{name:"Parter",total:4,selectable:1}]});
 assert.throws(()=>parseSeatSummary({...s,reservationsDegraded:true}));
});

test("sold seats with category t=0 remain in total; unknown uncategorized cells are not free",()=>{
 const s={reservationsDegraded:false,groups:[{name:"A",rows:[{r:"A5",d:[1,2,3,4],t:[10,0,0,0]}]}],selectableSeatDetailIds:[1,4],soldSeatDetailIds:[2],reservedSeatDetailIds:[],mustBuySeatDetailIds:[]};
 assert.deepEqual(parseSeatSummary(s),{total:3,selectable:1,sold:1,reserved:0,other:1,blocks:[{name:"A",total:3,selectable:1}]});
});

import {cities,categories} from "../src/lib/bubilet/options";
test("81 official city IDs and eight main category IDs",()=>{
 assert.equal(cities.length,81);assert.equal(new Set(cities.map(x=>x[2])).size,81);
 assert.equal(categories.length,9);
 assert.equal(categories.find(x=>x[0]==="stand-up")?.[2],40);
});
test("city and Turkey-local inclusive date filtering, no price from an excluded session",()=>{
 const records=[{id:1,slug:"test",name:"Test",sessions:[
  {id:10,cityId:34,date:"2027-01-17T21:30:00Z",minPrice:1000},
  {id:11,cityId:34,date:"2027-01-19T17:00:00Z",minPrice:200},
  {id:12,cityId:6,date:"2027-01-18T17:00:00Z",minPrice:100},
  {id:13,cityId:34,date:"2027-01-18T18:00:00Z",minPrice:50,isSoldOut:true},
  {id:10,cityId:34,date:"2027-01-17T21:30:00Z",minPrice:1000}
 ]}];
 const all=parseEvents(records,"istanbul","tiyatro");
 assert.equal(all[0]?.sessions.length,3);
 const a=filterEvents(all,"",undefined,"2027-01-18","2027-01-18");
 assert.deepEqual(a[0]?.sessions.map(s=>s.id),["10","13"]);
 assert.equal(a[0]?.price,1000);
 assert.equal(a[0]?.url,"https://www.bubilet.com.tr/istanbul/etkinlik/test");
 assert.equal(filterEvents(all,"",500,"2027-01-18","2027-01-18").length,0);
 assert.throws(()=>validateDateRange("2027-02-30",""),/Geçersiz/);
 assert.throws(()=>validateDateRange("2027-02-03","2027-02-02"),/sonra/);
 assert.equal(parseEvent({sessions:[{sessionId:10,cityId:34,date:"2027-01-17T21:30:00Z"},{sessionId:12,cityId:6,date:"2027-01-18T17:00:00Z"}]},all[0]!).sessions.length,1);
});
