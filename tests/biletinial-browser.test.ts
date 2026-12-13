import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";

test("ordinary browser scan reads verified plans and stops at first unavailable page",async()=>{
 const source=readFileSync("scripts/biletinial-browser.mjs","utf8").replace(/^import .*;$/gm,"");
 const messages:any[]=[],seen:string[]=[];
 const sessions=[{id:"100",filmUrl:"https://biletinial.com/tr-tr/sinema/test"},{id:"200",filmUrl:"https://biletinial.com/tr-tr/sinema/test"},{id:"300",filmUrl:"https://biletinial.com/tr-tr/sinema/test"}];
 let current="",closed=false;
 const page={on(){},goto:async()=>({ok:()=>true}),url:()=>current?"https://biletinial.com/tr-tr/sinema/koltuk_secimi":"https://biletinial.com/tr-tr/sinema/test",evaluate:async(_fn:unknown,args:{id:string})=>{current=args.id;seen.push(current);},locator:()=>({waitFor:async()=>{if(current==="200")throw Error("verification unavailable");},textContent:async()=>JSON.stringify({seanceId:100,layout:"sirali",stageReversed:false,selectionLimit:9,sessionId:"private",grecaptchaTokenSeat:"secret",rows:[{id:1,rowKey:"A",row:"A",name:"A1",type:1,status:0,closed:false}],categories:[{name:"Tam",amount:500}]})})};
 const context={newPage:async()=>page,close:async()=>{}},browser={newContext:async()=>context,close:async()=>{closed=true;}};
 const fakeProcess={stdout:{write:(line:string)=>messages.push(JSON.parse(line))},on(){},exitCode:0};
 await runInNewContext("(async()=>{"+source+"})()",{chromium:{launch:async()=>browser},readFileSync:()=>JSON.stringify(sessions),process:fakeProcess,URL,setTimeout:(cb:()=>void)=>cb()});
 assert.deepEqual(seen,["100","200"]);
 const result=messages.find(m=>m.type==="snapshot");
 assert.equal(result.id,"100");
 assert.equal(result.snapshot.categories[0].amount,500);
 assert.equal(JSON.stringify(result).includes("secret"),false);
 assert.equal(JSON.stringify(result).includes("private"),false);
 assert.ok(messages.some(m=>m.type==="stopped"));
 assert.equal(closed,true);
});
