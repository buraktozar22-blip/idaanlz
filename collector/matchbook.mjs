// Matchbook (bahis borsası) — belgelenmiş REST API: GET /edge/rest/events kimlik doğrulama istemez
// (developers.matchbook.com, OpenAPI tanımında security: []). Sınır: Events grubu dakikada 700 istek.
// Fair Usage Policy 3.5(c): veriyi üçüncü kişilere satmak/yeniden dağıtmak yasak -> yalnızca kişisel araştırma.
import { get, sleep } from './http.mjs';
import { teamCategory, teamSimilarity } from '../shared/teams.js';

const API = 'https://api.matchbook.com/edge/rest';

function sideOf(runner, home, away) {
  const n = runner.replace(/\s*\(.*\)\s*$/, '').replace(/\s+[+-]\d+(\.\d+)?$/, '').trim();
  if (/^draw$/i.test(n)) return 'X';
  const h = teamSimilarity(n, home), a = teamSimilarity(n, away);
  if (n.toLowerCase() === home.toLowerCase() || (h > a && h >= 0.5)) return '1';
  if (n.toLowerCase() === away.toLowerCase() || (a > h && a >= 0.5)) return '2';
  return null;
}

function parseHcap(s) {
  // "+1.5/2.0" -> 1.75 ; "-0.0/0.5" -> -0.25 ; "+1.5" -> 1.5
  const m = /([+-]?)(\d+(?:\.\d+)?)(?:\/(\d+(?:\.\d+)?))?/.exec(s || '');
  if (!m) return null;
  const sign = m[1] === '-' ? -1 : 1;
  const a = parseFloat(m[2]), b = m[3] != null ? parseFloat(m[3]) : a;
  return sign * (a + b) / 2;
}

export function normMatchbook(market, runner, home, away) {
  const name = market.name;
  const rn = runner.name;
  const R = (x) => sideOf(x, home, away);
  const ou = (s) => (/^over/i.test(s) ? 'O' : /^under/i.test(s) ? 'U' : null);
  const lineOf = () => runner.handicap ?? market.handicap ?? (parseFloat((/(\d+(\.\d+)?)\s*$/.exec(rn) || [])[1]) || null);
  const x = { mk: `x:${name}`, line: null, sel: rn };
  switch (name) {
    case 'Match Odds': { const s = R(rn); return s ? { mk: '1x2', line: null, sel: s } : x; }
    case 'Half-time Result': case 'Half Time Result': { const s = R(rn); return s ? { mk: 'ht1x2', line: null, sel: s } : x; }
    case 'Draw No Bet': { const s = R(rn); return s && s !== 'X' ? { mk: 'dnb', line: null, sel: s } : x; }
    case 'To Qualify': { const s = R(rn); return s && s !== 'X' ? { mk: 'qualify', line: null, sel: s } : x; }
    case 'Total': case '1st Half Total': case 'Home Team Total Goals': case 'Away Team Total Goals': {
      const mk = { Total: 'ou', '1st Half Total': 'htou', 'Home Team Total Goals': 'hou', 'Away Team Total Goals': 'aou' }[name];
      const s = ou(rn), l = lineOf();
      return s && l != null ? { mk, line: l, sel: s } : x;
    }
    case 'Both Teams To Score': return /^yes$/i.test(rn) ? { mk: 'btts', line: null, sel: 'Y' } : /^no$/i.test(rn) ? { mk: 'btts', line: null, sel: 'N' } : x;
    case 'Odd or Even Total': return /^odd/i.test(rn) ? { mk: 'oe', line: null, sel: 'odd' } : /^even/i.test(rn) ? { mk: 'oe', line: null, sel: 'even' } : x;
    case 'Correct Score': case 'Half-time Correct Score': {
      const mk = name === 'Correct Score' ? 'cs' : 'htcs';
      const m = /^(\d+)\s*-\s*(\d+)$/.exec(rn.trim());
      return { mk, line: null, sel: m ? `${m[1]}-${m[2]}` : `diğer: ${rn}` };
    }
    case 'Half Time/Full Time': {
      const parts = rn.split('/');
      if (parts.length !== 2) return x;
      const a = R(parts[0]), b = R(parts[1]);
      return a && b ? { mk: 'htft', line: null, sel: `${a}/${b}` } : x;
    }
    case 'Double Chance': {
      const parts = rn.split(/\s+or\s+/i).map(R);
      if (parts.length !== 2 || parts.includes(null)) return x;
      const set = parts.sort().join('');
      const sel = { '1X': '1X', '12': '12', '2X': 'X2' }[set];
      return sel ? { mk: 'dc', line: null, sel } : x;
    }
    case 'Handicap': {
      // ev sahibi koşucusunun çizgisi; ilk koşucu ev sahibi olmayabilir, adından bulunur
      const s = R(rn);
      if (!s || s === 'X') return x;
      const own = market['asian-handicap'] ? parseHcap((/\(([^)]+)\)/.exec(rn) || [])[1]) : runner.handicap ?? parseHcap(rn.slice(rn.lastIndexOf(' ')));
      if (own == null) return x;
      const homeLine = s === '1' ? own : -own;
      return { mk: 'ah', line: Math.round(homeLine * 100) / 100 || 0, sel: s };
    }
    case 'Match Result and Both Teams To Score': {
      const m = /^(.*) and (Yes|No)$/i.exec(rn); if (!m) return x;
      const s = R(m[1]); return s ? { mk: '1x2btts', line: null, sel: s + (m[2].toLowerCase() === 'yes' ? 'Y' : 'N') } : x;
    }
    case 'Match Result and Total Goals': {
      const m = /^(.*) and (Over|Under) (\d+(\.\d+)?)$/i.exec(rn); if (!m) return x;
      const s = R(m[1]); return s ? { mk: '1x2ou', line: parseFloat(m[3]), sel: s + (m[2][0].toUpperCase()) } : x;
    }
    case 'Home Team To Win To Nil': case 'Away Team To Win To Nil':
      return /^(yes|no)$/i.test(rn) ? { mk: name.startsWith('Home') ? 'wtn_h' : 'wtn_a', line: null, sel: rn[0].toUpperCase() === 'Y' ? 'Y' : 'N' } : x;
    default: {
      let m = /^(.*) Goals Over \/ Under$/.exec(name);
      if (m) { const s = R(m[1]); const o = ou(rn); const l = lineOf(); return s && s !== 'X' && o && l != null ? { mk: s === '1' ? 'hou' : 'aou', line: l, sel: o } : x; }
      m = /^(.*) To Win To Nil$/.exec(name);
      if (m) { const s = R(m[1]); return s && s !== 'X' && /^(yes|no)$/i.test(rn) ? { mk: s === '1' ? 'wtn_h' : 'wtn_a', line: null, sel: rn[0].toUpperCase() === 'Y' ? 'Y' : 'N' } : x; }
      return x;
    }
  }
}

export async function collectMatchbook({ now = Date.now() } = {}) {
  const stats = { requests: 0, events: 0, markets: 0, selections: 0, errors: [] };
  const all = [];
  for (let off = 0; off < 3000; off += 500) {
    stats.requests++;
    const d = await get(`${API}/events?sport-ids=15&per-page=500&offset=${off}&include-prices=true&price-depth=1&states=open,suspended`);
    all.push(...(d.events || []));
    if (!d.events || d.events.length < 500 || all.length >= d.total) break;
    await sleep(800);
  }
  const fetchedAt = new Date().toISOString();
  const events = [], odds = [];
  for (const e of all) {
    if (!/ vs /.test(e.name) || !e.start) continue;
    if (Date.parse(e.start) > now + 14 * 864e5) continue;
    const [home, away] = e.name.split(' vs ').map((s) => s.trim());
    const tag = (t) => (e['meta-tags'] || []).find((x) => x.type === t)?.name || '';
    const comp = tag('COMPETITION'), country = tag('COUNTRY');
    const live = !!e['in-running-flag'];
    events.push({ src: 'mb', sid: String(e.id), kickoff: new Date(e.start).toISOString(), home, away, compName: comp, countryName: country, cat: teamCategory(home, comp) === 'M' ? teamCategory(away, comp) : teamCategory(home, comp), state: live ? 'live' : 'upcoming' });
    for (const m of e.markets || []) {
      stats.markets++;
      for (const r of m.runners || []) {
        const backs = (r.prices || []).filter((p) => p.side === 'win' || p.side === 'back');
        if (!backs.length) continue;
        const best = backs.reduce((a, b) => (b['decimal-odds'] > a['decimal-odds'] ? b : a));
        const o = Math.round(best['decimal-odds'] * 100) / 100;
        if (o <= 1.01 || o > 1000) continue;
        const n = normMatchbook(m, r, home, away);
        odds.push({ eid: String(e.id), ...n, o, liq: Math.round(best['available-amount'] * 100) / 100, live: live || !!m['in-running-flag'], t: fetchedAt, ts: r['last-price-update-time'] || null });
      }
    }
  }
  stats.events = events.length;
  stats.selections = odds.length;
  return { events, odds, stats };
}
