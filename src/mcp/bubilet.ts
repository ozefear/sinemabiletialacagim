#!/usr/bin/env node
import {Server} from "@modelcontextprotocol/sdk/server/index.js";
import {StdioServerTransport} from "@modelcontextprotocol/sdk/server/stdio.js";
import {CallToolRequestSchema,ListToolsRequestSchema} from "@modelcontextprotocol/sdk/types.js";
import {z} from "zod";
import {cities,categories,listEvents,getEvent,getSession} from "../lib/bubilet/catalog";
const server=new Server({name:"bubilet-events",version:"0.1.0"},{capabilities:{tools:{}}});
const category=z.enum(["all","trendler","konser","tiyatro","festival","stand-up","elektronik-muzik","cocuk-aktiviteleri","eglence"]).default("konser");
const city=z.object({city:z.string().min(1)}),event=city.extend({event:z.string().min(1),category});
server.setRequestHandler(ListToolsRequestSchema,async()=>({tools:[
 {name:"list_bubilet_options",description:"Deneysel Bubilet şehir ve kategorilerini listeler.",inputSchema:{type:"object",properties:{}}},
 {name:"list_bubilet_events",description:"81 Türkiye ili ve ana kategorilerde etkinlikleri, seçilen tarih aralığındaki yerel seansları ve fiyatları arar. Tümü taramasında kısmi sonuç olabilir.",inputSchema:{type:"object",properties:{city:{type:"string"},category:{type:"string",enum:["all","trendler","konser","tiyatro","festival","stand-up","elektronik-muzik","cocuk-aktiviteleri","eglence"]},query:{type:"string"},maxPrice:{type:"number",minimum:0},first:{type:"string",description:"Başlangıç tarihi YYYY-MM-DD (dahil)"},last:{type:"string",description:"Bitiş tarihi YYYY-MM-DD (dahil)"}},required:["city"]}},
 {name:"get_bubilet_event",description:"Etkinlik ayrıntıları, oturma düzeni işareti ve kaynakta bulunan seans bağlantıları.",inputSchema:{type:"object",properties:{city:{type:"string"},event:{type:"string",description:"Etkinlik slug"},category:{type:"string",description:"Arama sonucundaki category değeri"}},required:["city","event"]}},
 {name:"get_bubilet_session",description:"Seans fiyat kategorileri, kampanyaları ve desteklenen numaralı salonlarda blok bazında anlık seçilebilir koltuk sayısını döndürür. Yan yana koltuk garantisi vermez.",inputSchema:{type:"object",properties:{city:{type:"string"},event:{type:"string"},id:{type:"string"},category:{type:"string",description:"Arama sonucundaki category değeri"}},required:["city","event","id"]}}
]}));
server.setRequestHandler(CallToolRequestSchema,async req=>{
 const args=req.params.arguments??{},name=req.params.name;
 try{
 let data:unknown;
 if(name==="list_bubilet_options")data={cities,categories};
 else if(name==="list_bubilet_events"){const q=city.extend({category,query:z.string().default(""),maxPrice:z.number().finite().min(0).optional(),first:z.string().default(""),last:z.string().default("")}).parse(args);data=await listEvents(q.city,q.category,q.query,q.maxPrice,q.first,q.last);}
 else if(name==="get_bubilet_event"){const q=event.parse(args);data=await getEvent(q.city,q.event,q.category);}
 else if(name==="get_bubilet_session"){const q=event.extend({id:z.string()}).parse(args);data=await getSession(q.city,q.event,q.id,q.category);}
 else throw Error("Bilinmeyen araç.");
 return {content:[{type:"text" as const,text:JSON.stringify(data,null,2)}]};
 }catch(e){return {isError:true,content:[{type:"text" as const,text:e instanceof Error?e.message:String(e)}]};}
});
server.connect(new StdioServerTransport()).catch(e=>{process.stderr.write(String(e)+"\n");process.exit(1);});
