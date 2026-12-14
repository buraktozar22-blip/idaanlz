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
