export interface BiletinialCity {id:string;slug:string;name:string}
export interface BiletinialFilm {slug:string;title:string;posterUrl?:string;startingPrice?:string;url:string}
export interface BiletinialBooking {method:"POST";action:string;fields:{seanceId:string}}
export interface BiletinialShowtime {id:string;cinema:string;venuePath:string;hall:string;format:string;date:string;time:string;filmUrl:string;showtimesUrl:string;booking:BiletinialBooking}
export interface BiletinialDates {eventId:string;dates:string[];presale:boolean|null}
