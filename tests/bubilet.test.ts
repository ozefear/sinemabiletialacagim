import {test} from "node:test";
import assert from "node:assert/strict";
import {parseEvents,parseEvent,parseTickets,parseSeatSummary} from "../src/lib/bubilet/catalog";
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
