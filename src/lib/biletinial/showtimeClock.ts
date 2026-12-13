// Biletinial's Turkish cinema times are local Turkey time (UTC+03:00).
// A future start is not proof that ticket sales are still open.
export function hasFutureStart(s:{date:string;time:string},now=Date.now()):boolean{
  const timestamp=Date.parse(s.date+"T"+s.time+":00+03:00");
  return Number.isFinite(timestamp)&&timestamp>now;
}
