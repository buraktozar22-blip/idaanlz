// Lig / ülke adlandırma. Kaynaklar farklı yazdığı için ortak bir "lig anahtarı" (slug) üretilir.
import { fold } from '../shared/teams.js';

export const COUNTRY_TR = {
  england: 'İngiltere', scotland: 'İskoçya', wales: 'Galler', 'northern-ireland': 'Kuzey İrlanda', ireland: 'İrlanda', germany: 'Almanya', spain: 'İspanya',
  italy: 'İtalya', france: 'Fransa', netherlands: 'Hollanda', portugal: 'Portekiz', belgium: 'Belçika', turkey: 'Türkiye', greece: 'Yunanistan',
  austria: 'Avusturya', switzerland: 'İsviçre', denmark: 'Danimarka', sweden: 'İsveç', norway: 'Norveç', finland: 'Finlandiya', iceland: 'İzlanda',
  poland: 'Polonya', 'czech-republic': 'Çekya', czechia: 'Çekya', slovakia: 'Slovakya', hungary: 'Macaristan', romania: 'Romanya', bulgaria: 'Bulgaristan',
  croatia: 'Hırvatistan', serbia: 'Sırbistan', slovenia: 'Slovenya', 'bosnia-herzegovina': 'Bosna-Hersek', ukraine: 'Ukrayna', russia: 'Rusya',
  cyprus: 'Kıbrıs', israel: 'İsrail', azerbaijan: 'Azerbaycan', armenia: 'Ermenistan', georgia: 'Gürcistan', kazakhstan: 'Kazakistan',
  argentina: 'Arjantin', brazil: 'Brezilya', chile: 'Şili', colombia: 'Kolombiya', ecuador: 'Ekvador', peru: 'Peru', uruguay: 'Uruguay', paraguay: 'Paraguay',
  bolivia: 'Bolivya', venezuela: 'Venezuela', mexico: 'Meksika', usa: 'ABD', 'united-states': 'ABD', canada: 'Kanada', 'costa-rica': 'Kosta Rika',
  jamaica: 'Jamaika', honduras: 'Honduras', guatemala: 'Guatemala', 'el-salvador': 'El Salvador',
  japan: 'Japonya', 'south-korea': 'Güney Kore', korea: 'Güney Kore', china: 'Çin', australia: 'Avustralya', india: 'Hindistan', indonesia: 'Endonezya',
  thailand: 'Tayland', vietnam: 'Vietnam', malaysia: 'Malezya', 'saudi-arabia': 'Suudi Arabistan', uae: 'BAE', qatar: 'Katar', kuwait: 'Kuveyt',
  bahrain: 'Bahreyn', jordan: 'Ürdün', iran: 'İran', iraq: 'Irak', oman: 'Umman', egypt: 'Mısır', morocco: 'Fas', algeria: 'Cezayir', tunisia: 'Tunus',
  'south-africa': 'Güney Afrika', nigeria: 'Nijerya', 'new-zealand': 'Yeni Zelanda', luxembourg: 'Lüksemburg', malta: 'Malta', lithuania: 'Litvanya',
  latvia: 'Letonya', estonia: 'Estonya', belarus: 'Belarus', moldova: 'Moldova', albania: 'Arnavutluk', 'north-macedonia': 'Kuzey Makedonya',
  montenegro: 'Karadağ', kosovo: 'Kosova', 'faroe-islands': 'Faroe Adaları', 'hong-kong': 'Hong Kong', singapore: 'Singapur',
  uefa: 'Avrupa (UEFA)', us: 'ABD', asean: 'Güneydoğu Asya (ASEAN)', fifa: 'Dünya (FIFA)', international: 'Uluslararası', club: 'Kulüp hazırlık', conmebol: 'Güney Amerika (CONMEBOL)',
  concacaf: 'Kuzey/Orta Amerika (CONCACAF)', afc: 'Asya (AFC)', caf: 'Afrika (CAF)', world: 'Dünya', europe: 'Avrupa',
};
const MULTI = Object.keys(COUNTRY_TR).filter((k) => k.includes('-')).sort((a, b) => b.length - a.length);

/** 'england-premier-league' -> { countryKey, country, league } */
export function splitSlug(slug) {
  slug = slug || '';
  let ck = MULTI.find((m) => slug.startsWith(`${m}-`) || slug === m);
  if (!ck) ck = slug.split('-')[0];
  let rest = slug.slice(ck.length + 1);
  if (ck === 'club' && rest.startsWith('friendlies')) { rest = 'friendlies'; }
  const league = rest.split('-').filter(Boolean).map((w) => (w.length <= 2 ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1))).join(' ') || slug;
  return { countryKey: ck, country: COUNTRY_TR[ck] || (ck ? ck[0].toUpperCase() + ck.slice(1) : '?'), league };
}

export const slugOf = (s) => fold(s).replace(/'/g, '').replace(/\./g, '').replace(/\s+/g, '-');

/** Matchbook: "England Premier League" + ülke "England" -> slug */
export function mbSlug(comp, country) {
  const s = slugOf(comp);
  if (country && !s.startsWith(slugOf(country))) return `${slugOf(country)}-${s}`;
  return s;
}

// football-data kodu -> diğer kaynaklardaki lig slug'ı (eşleştirme ve kapsam tablosu için)
export const FD_SLUG = {
  E0: 'england-premier-league', E1: 'england-championship', E2: 'england-league-1', E3: 'england-league-2', EC: 'england-national-league',
  SC0: 'scotland-premiership', SC1: 'scotland-championship', SC2: 'scotland-league-one', SC3: 'scotland-league-two',
  D1: 'germany-bundesliga', D2: 'germany-2-bundesliga', I1: 'italy-serie-a', I2: 'italy-serie-b', SP1: 'spain-la-liga', SP2: 'spain-la-liga-2',
  F1: 'france-ligue-1', F2: 'france-ligue-2', N1: 'netherlands-eredivisie', B1: 'belgium-first-division-a', P1: 'portugal-primeira-liga',
  T1: 'turkey-super-lig', G1: 'greece-super-league',
  ARG: 'argentina-liga-profesional', AUT: 'austria-bundesliga', BRA: 'brazil-serie-a', CHN: 'china-super-league', DNK: 'denmark-superliga',
  FIN: 'finland-veikkausliiga', IRL: 'ireland-premier-division', JPN: 'japan-j-league', MEX: 'mexico-liga-mx', NOR: 'norway-premier-league',
  POL: 'poland-ekstraklasa', ROU: 'romania-liga-1', RUS: 'russia-premier-league', SWE: 'sweden-allsvenskan', SWZ: 'switzerland-super-league', USA: 'usa-mls',
};
// Matchbook'un farklı yazdığı bazı ligler -> Smarkets slug'ı
const MB_FIX = {
  'england-league-1': 'england-league-1', 'netherlands-eredivisie': 'netherlands-eredivisie', 'turkey-super-lig': 'turkey-super-lig',
  'cyprus-1division': 'cyprus-1-division', 'us-major-league-soccer': 'usa-mls', 'germany-3liga': 'germany-3-liga', 'spain-la-liga-2': 'spain-la-liga-2',
};
export const normSlug = (s) => MB_FIX[s] || s;
