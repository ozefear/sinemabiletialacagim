import {test} from "node:test";
import assert from "node:assert/strict";
import {readSnapshotText,parseSnapshot,analyzeSnapshot} from "../src/lib/biletinial/seatSnapshot";
const cell=(id:number,row:string,name:string,type=1,status=0,closed=false,group:string|null=null)=>({id,rowKey:row,row,name,type,status,closed,group,color:"#ffffff"});
const boot={layout:"sirali",stageReversed:false,seanceId:123,selectionLimit:9,rows:[cell(1,"B","B1"),cell(2,"B","",3),cell(3,"B","B2"),cell(4,"B","B3",1,1),cell(5,"A","A1"),cell(6,"A","A2",2,0,false,"x"),cell(7,"A","A3",2,0,false,"x"),cell(8,"A","A4",4)],categories:[{name:"Tam",amount:550}],sessionId:"secret"};
test("read inert HTML, keep aisle and pair constraints, rotate screen to top",()=>{
 const s=parseSnapshot(readSnapshotText('<script id="seatv2-boot" type="application/json">'+JSON.stringify(boot)+'</script>'),"123");
 assert.equal(s.map.rows[0]?.letter,"A");
 assert.equal(s.map.rows[0]?.rowIndex,1);
 assert.equal(s.map.rows[0]?.seats[0]?.number,4);
 assert.equal(s.map.availableSeats,5);
 assert.equal(s.map.totalSeats,7);
 assert.equal(s.map.occupiedSeats,1);
 assert.equal(JSON.stringify(s).includes("secret"),false);
 const groups=analyzeSnapshot(s,2);
 assert.equal(groups.matchingGroups,1);
 assert.deepEqual(groups.groups[0]?.seatNumbers,[3,2]);
 assert.equal(groups.groups[0]?.region,"front");
 assert.equal(analyzeSnapshot(s,2,["back-center"]).matchingGroups,0);
});
test("reject wrong session, unknown layout, subscription and invalid input",()=>{
 assert.throws(()=>parseSnapshot(boot,"456"),/başka bir seansa/);
 assert.throws(()=>parseSnapshot({...boot,layout:"bloklu"}),/sıralı salon/);
 assert.throws(()=>parseSnapshot({...boot,subscription:{active:true}}),/Abonmana/);
 assert.throws(()=>readSnapshotText("<html>captcha</html>"),/bulunamadı/);
 assert.throws(()=>parseSnapshot({...boot,disabledMessage:"Satış kapalı"}),/devre dışı/);
});

test("unknown loveseat grouping never becomes a free seat",()=>{
 const s=parseSnapshot({...boot,rows:[cell(9,"A","A1",2)]});
 assert.equal(s.map.availableSeats,0);
 assert.equal(analyzeSnapshot(s,1).matchingGroups,0);
});
