// Resmî iddaa bülteni (iddaa.com'un kendi sayfasının kullandığı sportsbookv2.iddaa.com).
// iddaa oranları merkezden belirlenir; Nesine, Bilyoner, Misli vb. tüm yasal bayilerde aynıdır.
// "wodd" alanı Nesine'de görünen oranla birebir aynıdır (10.12.2026 kayıtlı örneğinde 8/8 piyasa);
// "odd" alanı ~%2-3 daha yüksektir ve gösterilmez.
// Erişim: www.iddaa.com/robots.txt claude-code dahil yapay zekâ ajanlarına "Allow: /" diyor;
// sportsbookv2.iddaa.com'da robots.txt yok. Tur başına 1 istek (~30 dakikada bir).
import { get } from './http.mjs';
import { teamCategory } from '../shared/teams.js';
import { NES_MST } from '../shared/nesine.js';

export const IDDAA_EVENTS = 'https://sportsbookv2.iddaa.com/sportsbook/events?st=1&type=0&version=0';

/** Bülten JSON'unu uygulamanın olay/oran biçimine çevirir (ağdan bağımsız; testlerde de kullanılır) */
export function normIddaa(json, { now = Date.now(), fetchedAt = new Date(now).toISOString() } = {}) {
  const evs = json?.data?.events;
  if (!Array.isArray(evs)) throw new Error('iddaa bülteni beklenen biçimde değil (data.events yok)');
  const events = [], odds = [];
  const stats = { events: 0, markets: 0, selections: 0, unknownMarkets: 0 };
  for (const e of evs) {
    if (e.sid !== 1 || !e.hn || !e.an || !(e.d > 0)) continue; // yalnızca futbol
    const kickoff = new Date(e.d * 1000).toISOString();
    if (e.d * 1000 > now + 14 * 864e5) continue;
    const sid = String(e.i);
    const cat = teamCategory(e.hn) === 'M' ? teamCategory(e.an) : teamCategory(e.hn);
    events.push({ src: 'id', sid, kickoff, home: e.hn, away: e.an, cat, ci: e.ci ?? null, mbs: e.mbc ?? null, state: e.il && e.s === 1 ? 'live' : 'upcoming' });
    for (const m of e.m || []) {
      stats.markets++;
      const def = NES_MST[m.st];
      if (!def) { stats.unknownMarkets++; continue; }
      const [mk, sels, hasLine] = def;
      const os = [...(m.o || [])].sort((a, b) => a.no - b.no);
      if (os.length !== sels.length) continue;
      const line = hasLine ? +m.sov : null;
      if (hasLine && !Number.isFinite(line)) continue;
      os.forEach((o, i) => {
        const v = +(o.wodd ?? o.odd);
        if (!(v > 1.01)) return; // 1,00 = kapalı seçim
        odds.push({ eid: sid, mk, line, sel: sels[i], o: v, live: false, t: fetchedAt, mbs: m.mbc ?? e.mbc ?? null });
        // "odd": iddaa.com'un kendi sitesinde/uygulamasında gösterilen oran (Kral Oran; bayi oranından genelde ~%2–7 yüksek)
        const k = +o.odd;
        if (k > 1.01 && k !== v) odds.push({ eid: sid, bk: 'iddaa.com', mk, line, sel: sels[i], o: k, live: false, t: fetchedAt });
      });
    }
  }
  stats.events = events.length;
  stats.selections = odds.length;
  return { events, odds, stats };
}

export async function collectIddaa({ now = Date.now() } = {}) {
  // Yerel test: IDDAA_FILE verilirse ağa çıkılmaz, kayıtlı dosya okunur
  const json = process.env.IDDAA_FILE
    ? JSON.parse((await import('node:fs')).readFileSync(process.env.IDDAA_FILE, 'utf8'))
    : await get(IDDAA_EVENTS, { headers: { Referer: 'https://www.iddaa.com/' } });
  const r = normIddaa(json, { now });
  r.stats.requests = 1;
  return r;
}

// ---------------------------------------------------------------- Sonuçlar ve lig adları
// iddaa.com'un "Canlı Sonuçlar" sayfasının kullandığı statisticsv2.iddaa.com/live-results (günlük, tüm sporlar)
// ve sportsbookv2.iddaa.com/sportsbook/competitions (lig adları). Tur başına birkaç istek.
export const IDDAA_RESULTS = (date) => `https://statisticsv2.iddaa.com/live-results?sportId=1&date=${date}`;
export const IDDAA_COMPS = 'https://sportsbookv2.iddaa.com/sportsbook/competitions';

const REGION = (() => { try { return new Intl.DisplayNames(['tr'], { type: 'region' }); } catch { return null; } })();
/** iddaa lig kaydı -> { country, league } (ör. "İngiltere EFL Kupası" -> İngiltere / EFL Kupası) */
export function compName(c) {
  if (!c) return null;
  const n = String(c.n || c.sn || '').trim();
  let country = null;
  try { if (c.cid === 'EU') country = 'Avrupa'; else if (/^[A-Z]{2}$/.test(c.cid || '') && c.cid !== 'GB' && REGION) country = REGION.of(c.cid); } catch {}
  if (c.cid === 'GB') country = ['Kuzey İrlanda', 'İngiltere', 'İskoçya', 'Galler'].find((x) => n.startsWith(x)) || null;
  if (!country || !n.startsWith(country)) return { country: country || 'Uluslararası / diğer', league: n };
  let league = n.startsWith(country) ? n.slice(country.length).trim() || n : n;
  if (!league.includes(' ') && /^(Ligi|Kupası|Lig|Süper|Kupa)$/i.test(league)) league = n; // "Avrupa Ligi" gibi adlar bölünmesin
  return { country, league };
}

/** live-results yanıtını sonuç listesine çevirir */
export function normIddaaResults(json) {
  const d = json?.data;
  if (!d || !Array.isArray(d.events)) throw new Error('iddaa sonuç verisi beklenen biçimde değil');
  const out = [];
  for (const e of d.events) {
    const s = d.sc?.[e.eventId];
    if (!s || !e.homeTeam || !e.awayTeam) continue;
    const H = s.ht || {}, A = s.at || {};
    const num = (x) => (Number.isFinite(x) ? x : null);
    const item = { sid: String(e.eventId), ci: e.ci ?? null, kickoff: new Date(e.eventDate * 1000).toISOString(), home: e.homeTeam, away: e.awayTeam };
    if (e.phase === 2 && s.s === 6) {
      item.state = 'ft';
      item.sc = { fh: num(H.r) ?? num(H.c), fa: num(A.r) ?? num(A.c), hh: num(H.ht), ha: num(A.ht), hc: num(H.co), ac: num(A.co), hy: num(H.yc), ay: num(A.yc), hr: num(H.rc), ar: num(A.rc) };
      if (item.sc.fh == null || item.sc.fa == null) continue;
    } else if (e.phase === 1) {
      item.state = 'live';
      item.live = { sc: [num(H.c) ?? 0, num(A.c) ?? 0], clock: s.min != null ? `${s.min}'` : null, period: { 2: '1. yarı', 4: 'Devre arası', 3: '2. yarı' }[s.s] || null };
    } else continue;
    out.push(item);
  }
  return { results: out, comps: d.competitions || {} };
}

export async function collectIddaaResults(dates) {
  const results = [], comps = {};
  let requests = 0;
  const failed = [];
  for (const date of dates) {
    requests++;
    try {
      const j = await get(IDDAA_RESULTS(date), { tries: 2, headers: { Referer: 'https://www.iddaa.com/', Origin: 'https://www.iddaa.com' } });
      const r = normIddaaResults(j);
      results.push(...r.results); Object.assign(comps, r.comps);
    } catch (e) { failed.push(`${date}: ${e.status || ''} ${String(e.body || e.message).slice(0, 80)}`); }
  }
  if (failed.length === dates.length) { const e = new Error(`iddaa sonuç istekleri başarısız: ${failed.join(' | ')}`); e.status = 400; throw e; }
  try {
    const c = await get(IDDAA_COMPS, { headers: { Referer: 'https://www.iddaa.com/' } });
    requests++;
    for (const x of c?.data || []) if (x.si === '1') comps[x.i] = x;
  } catch {}
  return { results, comps, requests, failed };
}
