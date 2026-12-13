#!/usr/bin/env node
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import { search } from "../lib/cineverse/search";
import { fetchCinemas } from "../lib/cineverse/client";
import { trSort, listCities, cityKey, dateRange, timeMatches } from "../lib/cineverse/filters";
import { HALL_OPTIONS, hallLabels } from "../lib/cineverse/hallTypes";
import {browseCity,browseFilm,browseSchedule} from "../lib/cineverse/browse";
import {parseSnapshot,analyzeSnapshot,ZONES} from "../lib/biletinial/seatSnapshot";
import {listBiletinialCities,listBiletinialFilms,biletinialDates,listBiletinialShowtimes} from "../lib/biletinial/catalog";
import {SearchInput,toSearchQuery,DateInput,TimeInput,SEAT_ZONES} from "../lib/cineverse/searchInput";

const FindSeatsInput=SearchInput;
const CityInput=z.object({city:z.string().trim().min(1)});
const FilmInput=CityInput.extend({movieId:z.string().regex(/^[a-z0-9-]{1,80}$/i)});
const ScheduleInput=FilmInput.extend({first:DateInput,last:DateInput,timeRangeStart:TimeInput.default("00:00"),timeRangeEnd:TimeInput.default("23:59")});
const ListCitiesInput = z.object({});

const server = new Server(
  { name: "paribu-cineverse-seats", version: "0.1.0" },
  { capabilities: { tools: {} } },
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    {
      name: "find_adjacent_seats",
      description:
        "Paribu Cineverse'te bir film için, verilen şehir/tarih/saat aralığında, N kişi için AYNI SIRADA bitişik boş koltukları bulur. Her uygun seans için önerilen koltuk gruplarını döndürür.",
      inputSchema: {
        type: "object",
        properties: {
          city: { type: "string", description: "Şehir adı, örn. 'İstanbul', 'Ankara'" },
          movie: { type: "string", description: "Film adı veya içinde geçen kelime; movieId varsa isteğe bağlı" },
          movieId: {type:"string",description:"list_films aracından gelen kesin film kimliği"},
          dates: {
            type: "array",
            items: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
            description: "Gitmek istenen günler (YYYY-MM-DD). Boşsa tüm vizyondaki günler."
          },
          timeRangeStart: { type: "string", pattern: "^\\d{2}:\\d{2}$", description: "En erken saat HH:MM" },
          timeRangeEnd: { type: "string", pattern: "^\\d{2}:\\d{2}$", description: "En geç saat HH:MM" },
          partySize: { type: "integer", minimum: 1, maximum: 12, description: "Kaç kişi gidiyor" },
          rowPreferences: {
            type: "array",
            items: { type: "string", enum: ["front", "middle", "back"] },
            description: "Sıra bölgesi tercihi (çoklu seçim). front=ön (perdeye yakın), middle=orta, back=arka"
          },
          seatSides: {
            type: "array",
            items: { type: "string", enum: ["left", "center", "right"] },
            description: "Koltuk konumu, perdeye bakarken (çoklu seçim). left=sol, center=orta, right=sağ"
          },
          seatZones:{type:"array",items:{type:"string",enum:[...SEAT_ZONES]},description:"9 bölgeden kesin tercihler. Örn. middle-center, back-left. Boşsa tümü."},
          formats: {
            type: "array",
            items: { type: "string", enum: ["2D-altyazili", "2D-dublaj", "3D-altyazili", "3D-dublaj"] },
            description: "Seans formatı (çoklu seçim). Boşsa hepsi."
          },
          hallTypes: {type:"array",items:{type:"string",enum:HALL_OPTIONS.map(o=>o.value)},description:"Salon türleri; boşsa tümü. standard yalnızca normal salonları seçer."},
          cinemaIds: { type: "array", items: {type:"string"} },
          ticketPreference: {type:"string",enum:["full","student","cinema-day","any"]},
          orientation: {type:"string",enum:["bottom","top"]},
        },
        required: ["city", "partySize"],
        anyOf:[{required:["movie"]},{required:["movieId"]}]
      },
    },
    {
      name:"list_biletinial_cities",description:"Biletinial sinema şehirlerini ve slug değerlerini listeler.",inputSchema:{type:"object",properties:{}}
    },
    {
      name:"list_biletinial_films",description:"Biletinial şehir slug değerine göre filmleri, afişleri ve başlangıç fiyatlarını listeler.",inputSchema:{type:"object",properties:{city:{type:"string"}},required:["city"]}
    },
    {
      name:"get_biletinial_dates",description:"Biletinial şehir ve film slug değerine göre yayınlanmış tarihleri listeler.",inputSchema:{type:"object",properties:{city:{type:"string"},film:{type:"string"}},required:["city","film"]}
    },
    {
      name:"list_biletinial_showtimes",description:"Biletinial şehir/film slug değerleri ve en fazla yedi günlük aralıkla seansları listeler. Koltuk müsaitliği bilinmiyor; bilet ekranı kullanıcı tarafından açılır.",inputSchema:{type:"object",properties:{city:{type:"string"},film:{type:"string"},first:{type:"string"},last:{type:"string"},timeRangeStart:{type:"string"},timeRangeEnd:{type:"string"}},required:["city","film","first","last"]}
    },
    {
      name:"analyze_biletinial_snapshot",
      description:"Kullanıcının önceden normal yoldan elde ettiği, oturum ve kimlik doğrulama bilgileri çıkarılmış sıralı salon koltuk kaydını analiz eder. Ağ isteği yapmaz; sonuçlar canlı müsaitlik değildir.",
      inputSchema:{type:"object",properties:{snapshot:{type:"object",description:"Yalnızca layout, stageReversed, selectionLimit, seanceId, rows ve categories gibi koltuk verileri; token veya sessionId göndermeyin."},partySize:{type:"integer",minimum:1,maximum:9},seatZones:{type:"array",items:{type:"string",enum:[...ZONES]}}},required:["snapshot","partySize"]}
    },
    {
      name:"list_films",
      description:"Seçilen şehirde satışta veya ön satışta olan filmleri kimlikleriyle listeler. Bilet sepeti açmaz.",
      inputSchema:{type:"object",properties:{city:{type:"string"}},required:["city"]}
    },
    {
      name:"get_film_availability",
      description:"Seçilen şehir ve film kimliği için sinemaları ve yayınlanmış seans tarihlerini listeler. Gerçek takvim günleri ve salon türleri için list_showtimes kullanın.",
      inputSchema:{type:"object",properties:{city:{type:"string"},movieId:{type:"string"}},required:["city","movieId"]}
    },
    {
      name:"list_showtimes",
      description:"Film, şehir ve en fazla 7 günlük tarih aralığında satışa açık seansları, gerçek tarih/saatlerini, salon türlerini ve formatlarını listeler. Koltuk veya bilet sepeti açmaz.",
      inputSchema:{type:"object",properties:{city:{type:"string"},movieId:{type:"string"},first:{type:"string",description:"YYYY-MM-DD"},last:{type:"string",description:"YYYY-MM-DD"},timeRangeStart:{type:"string"},timeRangeEnd:{type:"string"}},required:["city","movieId","first","last"]}
    },
    {
      name: "list_cities",
      description: "Paribu Cineverse'te salonu olan tüm şehirleri listeler.",
      inputSchema: { type: "object", properties: {} },
    },
  ],
}));

server.setRequestHandler(CallToolRequestSchema, async (req) => {
  const name = req.params.name;
  const args = req.params.arguments ?? {};
  if (name === "find_adjacent_seats") {
    const parsed = FindSeatsInput.parse(args);
    const result=await search(toSearchQuery(parsed));
    const sessionsWithSeats = result.sessions.filter((s) => s.suggestedGroups.length > 0);
    const summary = {
      movie: result.movieTitle,
      movieId:result.movieId,
      attemptedSessions:result.attemptedSessions,
      seatIssues:result.seatIssues,
      partySize: result.partySize,
      totalSessionsScanned: result.sessions.length,
      matchingSessions: result.matchedSessions,
      scanStopped: result.scanStopped,
      unscannedSessions: result.matches?.filter(m => !result.sessions.some(s => s.showtime.cinemaCode === m.showtime.cinemaCode && s.showtime.sessionId === m.showtime.sessionId)).map(m=>({sessionKey:m.showtime.cinemaCode+":"+m.showtime.sessionId,cinema:m.cinema.title,date:formatDate(m.showtime.dateStr),time:m.showtime.time,bookingUrl:m.bookingUrl})),
      sessionsWithAdjacentSeats: sessionsWithSeats.length,
      results: sessionsWithSeats.map((s) => ({
        cinema: s.cinema.title,
        city: s.cinema.city,
        date: formatDate(s.showtime.dateStr),
        time: s.showtime.time,
        tech: s.showtime.hallTech,
        hallTypes: hallLabels(s.showtime.hallTech,s.showtime.formatLabel),
        format: s.showtime.formatLabel,
        suggestedGroups: s.suggestedGroups.map((g) => ({
          row: g.row,
          seats: g.seatNumbers,
          label: `Sıra ${g.row}: ${g.seatNumbers.join(", ")}`,
          region: g.region,
          side: g.side,
          score: g.score,
        })),
        available: `${s.seatMap.availableSeats}/${s.seatMap.totalSeats}`,
        ticketName: s.seatMap.ticketName,
        ticketPrices: s.seatMap.ticketPrices,
        capturedAt: s.seatMap.capturedAt,
        bookingUrl: s.bookingUrl,
      })),
      errors: result.errors.length > 0 ? result.errors : undefined,
    };
    return {
      content: [{ type: "text", text: JSON.stringify(summary, null, 2) }],
    };
  }
  const json=(data:unknown)=>({content:[{type:"text" as const,text:JSON.stringify(data,null,2)}]});
  if(name==="list_biletinial_cities"){z.object({}).parse(args);return json(await listBiletinialCities());}
  if(name==="list_biletinial_films"){const q=z.object({city:z.string().min(1)}).parse(args);return json(await listBiletinialFilms(q.city));}
  if(name==="get_biletinial_dates"){const q=z.object({city:z.string().min(1),film:z.string().min(1)}).parse(args);return json(await biletinialDates(q.city,q.film));}
  if(name==="list_biletinial_showtimes"){const q=z.object({city:z.string().min(1),film:z.string().min(1),first:DateInput,last:DateInput,timeRangeStart:TimeInput.default("00:00"),timeRangeEnd:TimeInput.default("23:59")}).parse(args);return json(await listBiletinialShowtimes(q.city,q.film,q.first,q.last,q.timeRangeStart,q.timeRangeEnd));}
  if(name==="analyze_biletinial_snapshot"){
    const q=z.object({snapshot:z.unknown(),partySize:z.number().int().min(1).max(9),seatZones:z.array(z.enum(ZONES)).default([])}).parse(args);
    const a=analyzeSnapshot(parseSnapshot(q.snapshot),q.partySize,q.seatZones);
    return json({sessionId:a.snapshot.sessionId,capturedAt:a.snapshot.capturedAt,live:false,totalSeats:a.snapshot.map.totalSeats,availableSeats:a.snapshot.map.availableSeats,matchingGroups:a.matchingGroups,groups:a.groups.map(g=>({row:g.row,seats:g.seatNumbers,region:g.region,side:g.side,score:g.score})),categories:a.snapshot.categories,warnings:a.snapshot.warnings});
  }
  if(name==="list_films"){const q=CityInput.parse(args);return json(await browseCity(q.city));}
  if(name==="get_film_availability"){const q=FilmInput.parse(args);return json(await browseFilm(q.city,q.movieId));}
  if(name==="list_showtimes"){
    const q=ScheduleInput.parse(args);dateRange(q.first,q.last);
    const minutes=(v:string)=>{const [h,m]=v.split(":").map(Number);return (h??0)*60+(m??0);};
    const availability=await browseFilm(q.city,q.movieId);
    const schedule=await browseSchedule(q.city,q.movieId,q.first,q.last);
    const sessions=schedule.sessions.filter(s=>timeMatches(minutes(s.time),minutes(q.timeRangeStart),minutes(q.timeRangeEnd)));
    return json({sessions,availableDays:[...new Set(sessions.map(s=>s.date))],hallTypes:[...new Set(sessions.flatMap(s=>s.hallTypes))],formats:[...new Set(sessions.map(s=>s.format).filter(Boolean))],cinemas:availability.cinemas.filter(c=>sessions.some(s=>s.cinemaId===c.id))});
  }
  if (name === "list_cities") {
    ListCitiesInput.parse(args);
    const cinemas = await fetchCinemas();
    const cities = listCities(cinemas);
    const grouped = cities.map((city) => ({
      city,
      cinemas: cinemas.filter((c) => cityKey(c.city) === cityKey(city)).map((c) => c.title).sort(trSort),
      cinemaIds:cinemas.filter(c=>cityKey(c.city)===cityKey(city)).map(c=>({id:c.id,title:c.title})),
    }));
    return {
      content: [{ type: "text", text: JSON.stringify(grouped, null, 2) }],
    };
  }
  throw new Error(`Unknown tool: ${name}`);
});

function formatDate(yyyymmdd: string): string {
  if (yyyymmdd.length !== 8) return yyyymmdd;
  return `${yyyymmdd.slice(0, 4)}-${yyyymmdd.slice(4, 6)}-${yyyymmdd.slice(6, 8)}`;
}

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  process.stderr.write("[paribu-cineverse-seats MCP] ready on stdio\n");
}

main().catch((err) => {
  process.stderr.write(`[paribu-cineverse-seats MCP] fatal: ${err}\n`);
  process.exit(1);
});
