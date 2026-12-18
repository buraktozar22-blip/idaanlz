// Kullanıcının kendi tarayıcısından aktardığı Nesine oranları. Yalnızca bu cihazda (localStorage) saklanır.
import { parseTransfer } from '../../shared/nesine.js';
import { matchScore, teamCategory } from '../../shared/teams.js';

const KEY = 'nesineStore';
const empty = () => ({ imports: [], ev: {} });

export function nesStore() {
  try { return JSON.parse(localStorage.getItem(KEY)) || empty(); } catch { return empty(); }
}

function save(s) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); }
  catch {
    // depolama dolduysa en eski maçları at
    const ids = Object.keys(s.ev).sort((a, b) => (s.ev[a].k < s.ev[b].k ? -1 : 1));
    for (const id of ids.slice(0, Math.ceil(ids.length / 3))) delete s.ev[id];
    localStorage.setItem(KEY, JSON.stringify(s));
  }
}

/** Aktarımı kaydeder. Her seçim için oran yalnızca DEĞİŞTİYSE yeni nokta eklenir: [dakika, oran]. */
export function importTransfer(raw) {
  const { t, events } = parseTransfer(raw);
  const s = nesStore();
  if (s.imports.some((x) => x.t === t)) return { dup: true, t, n: events.length, nOdds: 0 };
  let nOdds = 0, changed = 0;
  for (const e of events) {
    const x = (s.ev[e.c] ||= { c: e.c, k: e.k, h: e.h, a: e.a, lc: e.lc, s: {} });
    x.k = e.k; x.seen = t;
    for (const [key, o] of Object.entries(e.odds)) {
      nOdds++;
      const ser = (x.s[key] ||= []);
      const last = ser[ser.length - 1];
      if (!last || last[1] !== o) { ser.push([t, o]); if (last) changed++; }
    }
  }
  // başlamasının üzerinden 2 günden fazla geçen maçları sil
  const cut = Date.now() - 2 * 864e5;
  for (const [id, x] of Object.entries(s.ev)) if (Date.parse(x.k) < cut) delete s.ev[id];
  s.imports = [...s.imports, { t, n: events.length, nOdds, changed }].slice(-200);
  save(s);
  return { t, n: events.length, nOdds, changed };
}

/** Uygulamadaki bir maçın Nesine karşılığı (yalnızca kesin eşleşme; belirsizse null + aday) */
export function nesineFor(m, store = nesStore()) {
  const cat = m.cat || 'M';
  let best = null, second = 0;
  for (const x of Object.values(store.ev)) {
    const xc = teamCategory(x.h) === 'M' ? teamCategory(x.a) : teamCategory(x.h);
    const sc = matchScore({ kickoff: m.k, home: m.h, away: m.a, cat }, { kickoff: x.k, home: x.h, away: x.a, cat: xc }, 20);
    if (sc > (best?.sc || 0)) { second = best?.sc || 0; best = { x, sc }; } else if (sc > second) second = sc;
  }
  if (!best || best.sc < 0.75) return null;
  if (best.sc - second < 0.1) return { uncertain: true, x: best.x };
  return { x: best.x, sc: best.sc };
}

/** key -> { first:[t,o], last:[t,o], n } */
export function nesOdds(x) {
  const out = {};
  for (const [k, ser] of Object.entries(x.s)) out[k] = { first: ser[0], last: ser[ser.length - 1], n: ser.length, ser };
  return out;
}

export const minIso = (t) => new Date(t * 60000).toISOString();
