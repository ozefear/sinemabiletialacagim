# Sinema Bileti Alacağım

**Hemen dene: [sinemabiletialacagim.aardabayram.workers.dev](https://sinemabiletialacagim.aardabayram.workers.dev)**

[![CI](https://github.com/aardabayram/sinemabiletialacagim/actions/workflows/ci.yml/badge.svg)](https://github.com/aardabayram/sinemabiletialacagim/actions/workflows/ci.yml)
[![Lisans: MIT](https://img.shields.io/badge/lisans-MIT-green.svg)](LICENSE)

Paribu Cineverse'te bilet bakmak için seans seans dolaşmaya gerek yok. Kaç kişi olduğunuzu, hangi filme gitmek istediğinizi, hangi gün ve saat aralığında müsait olduğunuzu söyleyin. Araç, uygun seansların hangilerinde **yan yana boş koltuk** olduğunu tek seferde bulur ve önerdiği koltuklarla birlikte bilet sayfasının linkini verir.

İki şekilde kullanılır:

- **Web arayüzü** (Next.js): formu doldurup aratırsınız.
- **MCP sunucusu**: Claude Code, Claude Desktop veya MCP destekleyen başka bir istemcide "Cumartesi akşamı Ankara'da Avengers'a 3 kişi gideceğiz, orta sıralarda yer var mı?" diye sorarsınız.

![Adım adım sinema arama deneyimi](docs/arama-akisi.gif)

*Gösterim amacıyla bekleme süreleri kısaltılmıştır.*

> Bu proje Paribu Cineverse ile bağlantısı olmayan, bağımsız bir araçtır. Ayrıntılar için [Yasal uyarı](#yasal-uyarı) bölümüne bakın.

## Özellikler

- **Şehre göre film seçimi:** Afişli film listesi seçilen şehre göre güncellenir. Ön satıştaki filmler üstte yer alır.
- **Akıllı takvim:** Satışa açık seans bulunan günler seçilebilir; ön satış günleri işaretlenir. En fazla 7 günlük tarih aralığı belirlenebilir.
- **Saat aralığı:** Gece yarısını geçen saat aralıkları da desteklenir.
- **Kişi sayısı ve bilet türü:** 1–12 kişi için tam, öğrenci, sinema günü veya en ucuz genel bilet tercihi.
- **Koltuk konumu:** Perdeye göre ön, orta ve arka sıralar ile sol, orta ve sağ konumların oluşturduğu dokuz bölgeden çoklu seçim.
- **Dinamik salon ve format filtreleri:** Seçilen film, şehir, tarih ve saat aralığında bulunan salon türleri, formatlar ve sinemalar gösterilir.
- **Koltuk analizi:** Aynı sırada yan yana boş koltuklar, çiftli koltuklar, salon haritası ve 0–100 konum puanı.
- **Sonuçlar:** Seansları puan, fiyat, saat, sinema veya uygun koltuk sayısına göre sıralama. Doğrudan resmî bilet sayfasına bağlantı.
- **MCP desteği:** Film ve seans keşfi ile koltuk araması web arayüzüyle ortak veri ve arama katmanını kullanır.

## Web arayüzü

Arama altı adımda yapılır:

1. Şehir seçin.
2. Afişlerden filmi seçin.
3. Tarih ve saat aralığını belirleyin.
4. Kişi sayısını ve bilet türünü seçin.
5. Tercih ettiğiniz koltuk bölgelerini işaretleyin.
6. Salon, format ve sinema filtrelerini belirleyip aramayı başlatın.

Arama sırasında ilerleme gösterilir. Tarama tamamlandığında arama formu yerini sonuçlara bırakır. **Tercihleri düzenle** ile seçimlerinizi değiştirebilirsiniz. İsteğe bağlı filtreleri boş bırakmak tüm seçeneklerin değerlendirilmesini sağlar.

## Kurulum

Node.js 20 veya üstü gereklidir.

```bash
git clone https://github.com/aardabayram/sinemabiletialacagim.git
cd sinemabiletialacagim
npm install
npm run dev
```

Tarayıcıda [localhost:3000](http://localhost:3000) adresini açın.

## MCP sunucusu

MCP sunucusu stdio üzerinden çalışır ve `tsx` ile doğrudan başlatılır.

### Claude Code

```bash
claude mcp add paribu-cineverse-seats -- npx tsx /tam/yol/sinemabiletialacagim/src/mcp/server.ts
```

Windows:

```powershell
claude mcp add paribu-cineverse-seats -- cmd /c npx tsx C:/tam/yol/sinemabiletialacagim/src/mcp/server.ts
```

### Claude Desktop

`claude_desktop_config.json` dosyasına ekleyin. Dosya yolunu kendi kurulumunuza göre değiştirin.

```json
{
  "mcpServers": {
    "paribu-cineverse-seats": {
      "command": "npx",
      "args": ["tsx", "/tam/yol/sinemabiletialacagim/src/mcp/server.ts"]
    }
  }
}
```

MCP Inspector ile denemek için:

```bash
npm run mcp:inspect
```

### MCP araçları

| Araç | İşlev | Temel parametreler |
| --- | --- | --- |
| `list_cities` | Şehirler ve sinemaların kimlikleri | — |
| `list_films` | Şehirdeki filmler ve ön satış bilgisi | `city` |
| `get_film_availability` | Filme ait sinemalar ve yayınlanmış seans tarihleri | `city`, `movieId` |
| `list_showtimes` | Satışa açık seanslar, salon türleri ve formatlar | `city`, `movieId`, `first`, `last` |
| `find_adjacent_seats` | Yan yana koltuk önerileri, fiyatlar ve bilet bağlantıları | `city`, `movie` veya `movieId`, `partySize` |

`list_showtimes` en fazla 7 günlük tarih aralığı kabul eder. İsteğe bağlı `timeRangeStart` ve `timeRangeEnd` ile saat filtresi uygulanabilir. Keşif araçları bilet sepeti açmaz.

### Koltuk arama parametreleri

| Parametre | Açıklama |
| --- | --- |
| `city` | Şehir veya İstanbul yakası |
| `movie` / `movieId` | Film adı veya kesin film kimliği; birisi zorunlu |
| `partySize` | Kişi sayısı (1–12) |
| `dates` | `YYYY-MM-DD` biçiminde gün listesi; boşsa yayınlanmış günler |
| `timeRangeStart`, `timeRangeEnd` | `HH:MM`; varsayılan `00:00`–`23:59` |
| `rowPreferences` | `front`, `middle`, `back` |
| `seatSides` | `left`, `center`, `right` |
| `seatZones` | `middle-center`, `back-left` gibi dokuz bölgeden seçim |
| `hallTypes` | `standard`, `imax`, `4dx`, `screenx`, `premium`, `skybox`, `goldclass`, `starium`, `d-box`, `other` |
| `formats` | `2D-altyazili`, `2D-dublaj`, `3D-altyazili`, `3D-dublaj` |
| `cinemaIds` | Sinema kimlikleri |
| `ticketPreference` | `full`, `student`, `cinema-day`, `any` |
| `orientation` | Koltuk planındaki perde konumu: `bottom` (varsayılan) veya `top` |

Örnek istek:

> Cumartesi Ankara'da saat 18.00'den sonra iki kişi altyazılı bir filme gitmek istiyoruz. Orta sıralarda yan yana boş koltukları ve bilet fiyatlarını bul.

## Terminalden deneme

```bash
npm run probe -- --city Ankara --movie avengers --party 2 --from 18:00 --to 23:59 --pref middle --pref back
```

Şehirleri listelemek için `npm run probe -- --list-cities` kullanın.

## Nasıl çalışır?

Paribu Cineverse'in belgelenmiş, herkese açık bir API'si bulunmadığından araç web sitesinin kendi arayüzündeki uç noktaları kullanır:

| Uç nokta | Kullanım |
| --- | --- |
| `/Film/GetAllowedSalesFilmsByFilterView` | Satıştaki filmler |
| `/Cinema/GetCinemaListsByFilter` | Sinemalar |
| `/Film/GetFilmSessionDatesView` | Gösterim günleri |
| `/Film/GetFilmSessionsView` | Seans saatleri ve formatları |
| `/Ticketing/AddTicketWithConcession` | Koltuk planına erişim için geçici bilet oturumu |
| `/Ticketing/BookingSeat` | Koltuk planı |

Film ve seans keşfinde kısa süreli önbellek kullanılır. Nihai koltuk araması seansları yeniden kontrol eder. Koltuk planından aynı sıradaki ardışık boş koltuk grupları çıkarılır, tercihlere göre filtrelenir ve konum puanıyla sıralanır.

Koltuk planına erişmek için geçici bir bilet oturumu oluşturulur; koltuk seçimi veya ödeme yapılmaz. Her haritadan sonra normal çıkış adresi çağrılır, ancak bu çağrının sunucu tarafındaki geçici oturumu kapattığı doğrulanmış değildir. Site erişim veya istek kısıtlaması döndürürse tarama durur.

## Proje yapısı

```text
src/
├── app/                 # Next.js arayüzü ve API yolları
├── components/          # Adım adım arama, sonuçlar ve koltuk haritası
├── lib/cineverse/       # Veri okuma, keşif, filtreleme ve koltuk analizi
└── mcp/server.ts        # MCP sunucusu
scripts/probe.ts         # Terminal araması
tests/                   # Otomatik testler
```

## Geliştirme komutları

| Komut | Açıklama |
| --- | --- |
| `npm run dev` | Yerel web sunucusu |
| `npm run build` / `npm start` | Üretim derlemesi ve sunucusu |
| `npm run typecheck` | TypeScript kontrolü |
| `npx tsx --test tests/*.test.ts` | Otomatik testler |
| `npm run mcp` | MCP sunucusu |
| `npm run mcp:inspect` | MCP Inspector |
| `npm run preview` | Cloudflare yerel önizlemesi |
| `npm run deploy` | Cloudflare Workers'a dağıtım |

## Cloudflare Workers

[OpenNext](https://opennext.js.org/cloudflare) ile dağıtım yapılabilir:

```bash
npx wrangler login
npm run deploy
```

Wrangler için Node.js 22.19 veya üstü gerekebilir. Barındırma sağlayıcısının süre ve dış istek sınırları çok sayıda seansın taranmasını etkileyebilir. Kendi dağıtımınızda `src/app/layout.tsx` içindeki analitik betiğini kaldırın veya kendi kimliğinizle değiştirin.

## Sınırlamalar

- Cineverse'in arayüzü değişirse veri okuma işlemleri etkilenebilir. Afiş bulunamadığında film adı gösterilir.
- Seanslar sırayla taranır. Çok sayıda seans daha uzun sürebilir. Durdur düğmesi yeni sorguları durdurur; devam eden istek anında sonlanmayabilir.
- Özel salonlarda format bilgileri eksik olabilir. Bu nedenle belirli format filtreleri bazı seansları dışarıda bırakabilir.
- Koltuk bölgeleri ve konum puanı salon planından hesaplanan yaklaşık değerlerdir.
- Bilet fiyatları ve koltuk müsaitliği anlık değişebilir; satın almadan önce resmî sitede doğrulanmalıdır.

## Yasal uyarı

Bu proje Paribu Cineverse, Paribu veya Mars Entertainment ile bağlantılı değildir ve bu kuruluşlar tarafından onaylanmamıştır.

Araç, sitenin herkese açık sayfalarında zaten görünen bilgileri okur. Koltuk seçmez, rezervasyon ya da ödeme yapmaz. Kullanırken sitenin kullanım koşullarına uymak ve sunuculara makul sayıda istek göndermek kullanıcının sorumluluğundadır. Bilet satın almak için her zaman resmî siteyi kullanın.

## Katkı ve lisans

Hata bildirimleri ve pull request'ler açıktır. Değişikliklerden önce tip kontrolünü ve otomatik testleri çalıştırın.

[MIT](LICENSE)

## Biletinial (deneysel)

`/biletinial` şehir, film, tarih/saat ve seans keşfini destekler. Otomatik koltuk taraması yalnızca yerel geliştirme ortamında kullanılabilir; herhangi bir tarayıcı eklentisi gerekmez.

Bir defaya mahsus:

```bash
npm install --no-save --package-lock=false playwright
npx playwright install chromium
```

PowerShell:

```powershell
$env:BILETINIAL_LOCAL_BROWSER = "1"
npm run dev
```

Unix: `BILETINIAL_LOCAL_BROWSER=1 npm run dev`.

Seansları listeleyin, kişi ve bölge tercihini belirleyip **Koltukları otomatik tara** düğmesine basın. Görünür Chromium tarayıcısı normal resmî bilet ekranlarını sırayla açar. Site doğrulama isterse tarayıcıda tamamlayın. Harita ve fiyatlar okunur; koltuk seçilmez, sepete bilet eklenmez, doğrulama atlanmaz. Erişim kısıtlamasında veya belirsiz yanıtta tarama durur. Alınamayan haritalar bilinmiyor olarak kalır. Veriler anlık kayıttır; satın alma resmî sitede yapılır. Cloudflare deploy ortamı bu yerel tarayıcı işlemini desteklemez.

MCP keşif araçları: `list_biletinial_cities`, `list_biletinial_films`, `get_biletinial_dates`, `list_biletinial_showtimes`. `analyze_biletinial_snapshot` önceden alınmış kimlik doğrulama verisi içermeyen planları analiz eder. Yerel otomatik tarama şu an web arayüzündedir.

## Bubilet (deneysel)

`/bubilet` ve `npm run mcp:bubilet` ortak JSON API sağlayıcısını kullanır. Doğrulanmış kapsam Ankara (6) / Konser (2): katalog, etkinlik seansları, fiyat kategorileri, hizmet bedelleri ve koşullu kampanyalar. `npm run mcp:bubilet:inspect` ile MCP araçları denenebilir.

Numaralı salon planı ayrıştırıcısı blok bazında koltuk sayıları hesaplar. Ancak iki seansın canlı yerel testinde plan uç noktası HTTP 401 dönmüştür; tarayıcı HAR kayıtlarındaki CORS ön istekleri Authorization başlığını açıkça bildirir. Yetkili erişim sağlanmadan canlı koltuk verisi doğrulanmış sayılmaz. Erişim reddi veya bekleme sırası aşılmaz; koltuk durumu bilinmiyor kalır ve bilet kategorileri kullanılmaya devam edilir. Tüm katalog garantisi yoktur. Başka şehir/kategori ve fiziksel yan yana koltuk analizi henüz doğrulanmadı. Kota, gerçek koltuk sayısı değildir. Bubilet ile resmî bağlantı yoktur; satın alma resmî sitededir.

Şehir ve kategori genişletmesi: Bubilet'in HAR içindeki kendi web uygulaması tablosundan 81 Türkiye ili ve sekiz ana kategori kimliği alındı. Tümü seçeneği ana kategorileri sırayla tarar ve etkinlikleri kimlikleriyle birleştirir; bir istek başarısız olursa kalanlar taranmaz ve kısmi sonuç açıkça belirtilir. `first` / `last` (YYYY-MM-DD, dahil, Türkiye saati) hem web hem MCP aramasında seansları filtreler. Seans detay araçlarına arama sonucundaki `category` değeri iletilmelidir. Diğer şehir ve kategorilerin canlı API yanıtları henüz doğrulanmadı; promosyon etiketlerinin tamamı ve yurtdışı bölgeleri bu kapsamda değildir. Koltuk API 401 durumu değişmez.
