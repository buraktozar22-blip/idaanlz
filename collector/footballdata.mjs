// football-data.co.uk — ücretsiz CSV dosyaları, anahtarsız.
// Şart (data.php): "its use is intended for private individuals only, NOT commercial or data training products".
// Bu araç kişisel ve ticari olmayan bir araştırma aracıdır; dosyalar düşük sıklıkla indirilir.
// Saatler İngiltere saatidir (Europe/London) -> UTC'ye çevrilir.
import { get, sleep } from './http.mjs';
import { parseCsv, dmyToIso, num, zonedToUtc } from '../shared/util.js';

const BASE = 'https://www.football-data.co.uk';

// Ana 22 lig (mmz4281/<sezon>/<kod>.csv): İY skoru, istatistik (büyük liglerde), çok şirketli oranlar
export const MAIN_DIVS = {
  E0: ['İngiltere', 'Premier Lig'], E1: ['İngiltere', 'Championship'], E2: ['İngiltere', 'League One'], E3: ['İngiltere', 'League Two'], EC: ['İngiltere', 'National League'],
  SC0: ['İskoçya', 'Premiership'], SC1: ['İskoçya', 'Championship'], SC2: ['İskoçya', 'League One'], SC3: ['İskoçya', 'League Two'],
  D1: ['Almanya', 'Bundesliga'], D2: ['Almanya', '2. Bundesliga'], I1: ['İtalya', 'Serie A'], I2: ['İtalya', 'Serie B'],
  SP1: ['İspanya', 'La Liga'], SP2: ['İspanya', 'La Liga 2'], F1: ['Fransa', 'Ligue 1'], F2: ['Fransa', 'Ligue 2'],
  N1: ['Hollanda', 'Eredivisie'], B1: ['Belçika', 'Pro League'], P1: ['Portekiz', 'Primeira Liga'], T1: ['Türkiye', 'Süper Lig'], G1: ['Yunanistan', 'Super League'],
};
// Ek ligler (new/<kod>.csv): tek dosyada tüm sezonlar; yalnızca MS skoru ve kapanış 1X2 oranları
export const EXTRA = {
  ARG: ['Arjantin', 'Liga Profesional'], AUT: ['Avusturya', 'Bundesliga'], BRA: ['Brezilya', 'Serie A'], CHN: ['Çin', 'Super League'],
  DNK: ['Danimarka', 'Superliga'], FIN: ['Finlandiya', 'Veikkausliiga'], IRL: ['İrlanda', 'Premier Division'], JPN: ['Japonya', 'J1 League'],
  MEX: ['Meksika', 'Liga MX'], NOR: ['Norveç', 'Eliteserien'], POL: ['Polonya', 'Ekstraklasa'], ROU: ['Romanya', 'Liga I'],
  RUS: ['Rusya', 'Premier League'], SWE: ['İsveç', 'Allsvenskan'], SWZ: ['İsviçre', 'Super League'], USA: ['ABD', 'MLS'],
};
const EXTRA_BY_COUNTRY = { Argentina: 'ARG', Austria: 'AUT', Brazil: 'BRA', China: 'CHN', Denmark: 'DNK', Finland: 'FIN', Ireland: 'IRL', Japan: 'JPN', Mexico: 'MEX', Norway: 'NOR', Poland: 'POL', Romania: 'ROU', Russia: 'RUS', Sweden: 'SWE', Switzerland: 'SWZ', USA: 'USA' };

const ukToUtc = (d, t) => zonedToUtc(d, t || '15:00', 'Europe/London');

// Yaklaşan maç dosyalarındaki şirket sütunları -> görünen ad
const BOOKS = { B365: 'Bet365', BFD: 'Betfred', BV: 'BetVictor', BW: 'Bwin', PP: 'Paddy Power', SKB: 'Sky Bet', PS: 'Pinnacle', Max: 'En yüksek (piyasa)', Avg: 'Piyasa ortalaması', BFE: 'Betfair Exchange' };

function fixtureOdds(r, t) {
  const out = [];
  const add = (bk, mk, line, sel, v) => { const o = num(v); if (o && o > 1) out.push({ bk, mk, line, sel, o, t, live: false }); };
  for (const [code, name] of Object.entries(BOOKS)) {
    add(name, '1x2', null, '1', r[`${code}H`]); add(name, '1x2', null, 'X', r[`${code}D`]); add(name, '1x2', null, '2', r[`${code}A`]);
    add(name, 'ou', 2.5, 'O', r[`${code}>2.5`]); add(name, 'ou', 2.5, 'U', r[`${code}<2.5`]);
    const ah = num(r.AHh);
    if (ah != null) { add(name, 'ah', ah, '1', r[`${code}AHH`]); add(name, 'ah', ah, '2', r[`${code}AHA`]); }
  }
  return out;
}

export async function collectFixtures() {
  const t = new Date().toISOString();
  const events = [];
  const main = parseCsv(await get(`${BASE}/fixtures.csv`, { as: 'text' }));
  for (const r of main) {
    const div = r.Div; const d = dmyToIso(r.Date);
    if (!div || !d || !r.HomeTeam) continue;
    const [country, league] = MAIN_DIVS[div] || ['?', div];
    events.push({ src: 'fd', sid: `${div}:${d}:${r.HomeTeam}:${r.AwayTeam}`, div, kickoff: ukToUtc(d, r.Time), home: r.HomeTeam, away: r.AwayTeam, country, league, cat: 'M', state: 'upcoming', odds: fixtureOdds(r, t) });
  }
  await sleep(1500);
  const extra = parseCsv(await get(`${BASE}/new_league_fixtures.csv`, { as: 'text' }));
  for (const r of extra) {
    const code = EXTRA_BY_COUNTRY[r.Country]; const d = dmyToIso(r.Date);
    if (!d || !r.Home) continue;
    const [country, league] = EXTRA[code] || [r.Country, r.League];
    events.push({ src: 'fd', sid: `${code || r.Country}:${d}:${r.Home}:${r.Away}`, div: code || r.Country, kickoff: ukToUtc(d, r.Time), home: r.Home, away: r.Away, country, league, cat: 'M', state: 'upcoming', odds: fixtureOdds(r, t) });
  }
  return { events, stats: { requests: 2, events: events.length, selections: events.reduce((a, e) => a + e.odds.length, 0), main: main.length, extra: extra.length } };
}

// ---------------- Tarihsel veri ----------------
// Satır alanları (sıra sabittir; tarayıcı aynı listeyi kullanır)
export const HIST_FIELDS = [
  'd', 'k', 'h', 'a', 'fh', 'fa', 'hh', 'ha', 'hc', 'ac', 'hy', 'ay', 'hr', 'ar',
  'a1', 'ax', 'a2', 'ac1', 'acx', 'ac2', // piyasa ortalaması: ön-kapanış / kapanış
  'b1', 'bx', 'b2', 'bc1', 'bcx', 'bc2', // Bet365
  'p1', 'px', 'p2', 'pc1', 'pcx', 'pc2', // Pinnacle
  'e1', 'ex', 'e2', 'ec1', 'ecx', 'ec2', // Betfair Exchange
  'ao', 'au', 'aco', 'acu', // ortalama 2,5 üst/alt ön-kapanış / kapanış
  'ahl', 'ah1', 'ah2', 'ahcl', 'ahc1', 'ahc2', // Asya handikap çizgisi + ortalama oran (ön-kapanış / kapanış)
];

const pick = (r, ...cols) => { for (const c of cols) { const v = num(r[c]); if (v != null) return v; } return null; };

function mainRow(r) {
  const d = dmyToIso(r.Date);
  if (!d || r.FTHG === '' || r.FTHG == null) return null;
  return [
    d, r.Time ? ukToUtc(d, r.Time).slice(11, 16) : null, r.HomeTeam, r.AwayTeam, num(r.FTHG), num(r.FTAG), num(r.HTHG), num(r.HTAG),
    num(r.HC), num(r.AC), num(r.HY), num(r.AY), num(r.HR), num(r.AR),
    pick(r, 'AvgH', 'BbAvH'), pick(r, 'AvgD', 'BbAvD'), pick(r, 'AvgA', 'BbAvA'), num(r.AvgCH), num(r.AvgCD), num(r.AvgCA),
    num(r.B365H), num(r.B365D), num(r.B365A), num(r.B365CH), num(r.B365CD), num(r.B365CA),
    num(r.PSH), num(r.PSD), num(r.PSA), num(r.PSCH), num(r.PSCD), num(r.PSCA),
    num(r.BFEH), num(r.BFED), num(r.BFEA), num(r.BFECH), num(r.BFECD), num(r.BFECA),
    pick(r, 'Avg>2.5', 'BbAv>2.5'), pick(r, 'Avg<2.5', 'BbAv<2.5'), num(r['AvgC>2.5']), num(r['AvgC<2.5']),
    pick(r, 'AHh', 'BbAHh'), pick(r, 'AvgAHH', 'BbAvAHH'), pick(r, 'AvgAHA', 'BbAvAHA'), num(r.AHCh), num(r.AvgCAHH), num(r.AvgCAHA),
  ];
}

function extraRow(r) {
  const d = dmyToIso(r.Date);
  if (!d || r.HG === '' || r.HG == null) return null;
  return [
    d, r.Time ? ukToUtc(d, r.Time).slice(11, 16) : null, r.Home, r.Away, num(r.HG), num(r.AG), null, null, null, null, null, null, null, null,
    null, null, null, num(r.AvgCH), num(r.AvgCD), num(r.AvgCA),
    null, null, null, num(r.B365CH), num(r.B365CD), num(r.B365CA),
    null, null, null, num(r.PSCH), num(r.PSCD), num(r.PSCA),
    null, null, null, num(r.BFECH), num(r.BFECD), num(r.BFECA),
    null, null, null, null, null, null, null, null, null, null,
  ];
}

export const seasonsFrom = (first, current) => {
  const out = [];
  for (let y = first; y <= current; y++) out.push(`${String(y % 100).padStart(2, '0')}${String((y + 1) % 100).padStart(2, '0')}`);
  return out;
};

/** Bir ana lig sezonunu indirir; sezon kodu '2627' gibi */
export async function fetchMainSeason(div, season) {
  const txt = await get(`${BASE}/mmz4281/${season}/${div}.csv`, { as: 'text' });
  if (/<html/i.test(txt.slice(0, 200))) throw new Error('CSV yerine HTML döndü');
  return parseCsv(txt).map(mainRow).filter(Boolean).map((row) => [season, ...row]);
}

export async function fetchExtra(code, fromYear) {
  const txt = await get(`${BASE}/new/${code}.csv`, { as: 'text' });
  return parseCsv(txt).map((r) => {
    const row = extraRow(r);
    if (!row || +row[0].slice(0, 4) < fromYear) return null;
    const s = (r.Season || '').replace('/', '');
    return [s.length === 8 ? s.slice(2, 4) + s.slice(6, 8) : s, ...row];
  }).filter(Boolean);
}
