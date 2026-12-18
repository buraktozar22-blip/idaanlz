// Smarkets (İngiltere merkezli bahis borsası) — belgelenmiş HTTP API, okuma uç noktaları anahtarsız.
// Belgeler: https://docs.smarkets.com/  ("kısıtlamasız en güncel fiyat için API kullanıcısı olmak gerekir")
// Anahtarsız fiyat uç noktası dakikada 20 istekle sınırlı (x-ratelimit-limit: 20). Bu yüzden istekler bekletilerek atılır.
import { get, sleep } from './http.mjs';
import { teamCategory } from '../shared/teams.js';

const API = 'https://api.smarkets.com/v3';

const SIMPLE = {
  WINNER_3_WAY: '1x2', HALF_TIME_WINNER_3_WAY: 'ht1x2', SECOND_HALF_WINNER_3_WAY: '2h1x2', HALF_FULL: 'htft',
  DOUBLE_CHANCE: 'dc', HALF_TIME_DOUBLE_CHANCE: 'htdc', WINNER_DNB: 'dnb', TO_QUALIFY: 'qualify',
  OVER_UNDER: 'ou', FIRST_HALF_OVER_UNDER: 'htou', SECOND_HALF_OVER_UNDER: '2hou', HOME_TEAM_OVER_UNDER: 'hou', AWAY_TEAM_OVER_UNDER: 'aou',
  BTTS: 'btts', FIRST_HALF_BTTS: 'htbtts', SECOND_HALF_BTTS: '2hbtts', BTTS_FIRST_HALF: 'htbtts', BTTS_SECOND_HALF: '2hbtts',
  ODD_EVEN: 'oe', FIRST_HALF_ODD_EVEN: 'htoe', SECOND_HALF_ODD_EVEN: '2hoe',
  EXACT_GOALS: 'exg', FIRST_HALF_EXACT_GOALS: 'htexg', SECOND_HALF_EXACT_GOALS: '2hexg', SCORE_RANGE: 'range', HIGHEST_SCORING_HALF: 'hsh',
  CORRECT_SCORE: 'cs', HALF_TIME_CORRECT_SCORE: 'htcs', ASIAN_HANDICAP: 'ah', FIRST_HALF_ASIAN_HANDICAP: 'htah',
  HANDICAP_3_WAY: 'eh', FIRST_HALF_HANDICAP_3_WAY: 'hteh', WIN_MARGIN: 'margin',
  WINNER_AND_BTTS: '1x2btts', WINNER_AND_OVER: '1x2ou', BTTS_AND_OVER: 'bttsou', FIRST_HALF_WINNER_AND_BTTS: 'ht1x2btts', FIRST_HALF_WINNER_AND_OVER: 'ht1x2ou',
  ANYTIME_GOALSCORER: 'p_anytime', FIRST_GOALSCORER: 'p_first', LAST_GOALSCORER: 'p_last', PLAYER_CARDED: 'p_card', PLAYER_SENT_OFF: 'p_sentoff',
  PLAYER_SHOTS: 'p_shots', PLAYER_SHOTS_ON_TARGET: 'p_sot', PLAYER_FOULS: 'p_fouls', PLAYER_SCORE_OR_ASSIST: 'p_score_assist', PLAYER_SAVES: 'p_saves',
  TIME_OF_NEXT_GOAL: 'fg_time',
};
const SIDE = { HOME: 'h', AWAY: 'a' };
const TEAM_PARAM = { CLEAN_SHEET: 'cs_', WIN_BOTH_HALVES: 'wbh_', TEAM_WIN_EITHER_HALF: 'weh_', SCORE_BOTH_HALVES: 'sbh_', WIN_TO_NIL: 'wtn_' };
const R3 = { HOME: '1', DRAW: 'X', AWAY: '2' };
const YN = { YES: 'Y', NO: 'N', OVER: 'O', UNDER: 'U' };

/** Smarkets piyasası + seçim -> standart {mk, line, sel}; tanınmayan -> x: */
export function normSmarkets(market, contract) {
  const mt = market.market_type || {};
  const t = mt.name;
  const param = mt.param ?? null;
  const ct = contract.contract_type?.name || '';
  const nm = contract.name || '';
  let mk = SIMPLE[t];
  let line = null;
  let sel = null;
  if (t === 'TIME_OF_NEXT_GOAL' && param !== '1') return { mk: `x:${market.name}`, line: null, sel: nm };
  if (TEAM_PARAM[t] && SIDE[param]) mk = TEAM_PARAM[t] + SIDE[param];
  if (t === 'PLAYER_AT_LEAST_GOALS') mk = param === '2' ? 'p_2goals' : param === '3' ? 'p_hattrick' : null;
  if (t === 'ANYTIME_GOALSCORER_BY_TYPE') mk = param === 'header' ? 'p_header' : param === 'outside_the_box' ? 'p_outside' : null;
  if (!mk) return { mk: `x:${market.name}`, line: null, sel: nm };
  if (['ou', 'htou', '2hou', 'hou', 'aou', 'ah', 'htah', 'eh', 'hteh', '1x2ou', 'ht1x2ou', 'bttsou', 'p_shots', 'p_sot', 'p_fouls', 'p_saves'].includes(mk)) {
    line = param != null ? parseFloat(param) : null;
    if (line == null || Number.isNaN(line)) return { mk: `x:${market.name}`, line: null, sel: nm };
  }
  switch (mk) {
    case '1x2': case 'ht1x2': case '2h1x2': case 'dnb': case 'qualify': case 'ah': case 'htah': case 'eh': case 'hteh': sel = R3[ct]; break;
    case 'htft': { const [a, b] = ct.split('_'); sel = R3[a] && R3[b] ? `${R3[a]}/${R3[b]}` : null; break; }
    case 'dc': case 'htdc': sel = { HOME_DRAW: '1X', DRAW_AWAY: 'X2', HOME_AWAY: '12' }[ct]; break;
    case 'ou': case 'htou': case '2hou': case 'hou': case 'aou': sel = YN[ct]; break;
    case 'btts': case 'htbtts': case '2hbtts': sel = YN[ct]; break;
    case 'oe': case 'htoe': case '2hoe': sel = ct === 'ODD' ? 'odd' : ct === 'EVEN' ? 'even' : null; break;
    case 'exg': case 'htexg': case '2hexg': {
      if (/^no goals/i.test(nm)) sel = '0';
      else { const m = /^(\d+)( or more)?/.exec(nm); sel = m ? (m[2] ? `${m[1]}+` : m[1]) : null; }
      break;
    }
    case 'range': { const m = /^(\d+)\s*-\s*(\d+)/.exec(nm); const m2 = /^(\d+) or more/.exec(nm); sel = m ? `${m[1]}-${m[2]}` : m2 ? `${m2[1]}+` : null; break; }
    case 'hsh': sel = { FIRST_HALF: '1H', EQUAL: 'EQ', SECOND_HALF: '2H' }[ct]; break;
    case 'cs': case 'htcs': { const m = /^(\d+)\s*-\s*(\d+)$/.exec(nm.trim()); sel = m ? `${m[1]}-${m[2]}` : `diğer: ${nm}`; break; }
    case 'margin': { if (ct === 'DRAW') sel = 'X'; else { const m = /by (\d+\+?)/.exec(nm); sel = m && R3[ct] ? `${R3[ct]}:${m[1]}` : null; } break; }
    case '1x2btts': case 'ht1x2btts': case '1x2ou': case 'ht1x2ou': { const [a, b] = ct.split('_'); sel = R3[a] && YN[b] ? R3[a] + YN[b] : null; break; }
    case 'bttsou': { const [a, b] = ct.split('_'); sel = YN[a] && YN[b] ? YN[a] + YN[b] : null; break; }
    case 'fg_time': sel = ct === 'NO_GOAL' ? 'none' : nm; break;
    default:
      if (mk.startsWith('p_')) sel = nm;
      else if (/^(cs|wbh|weh|sbh|wtn)_/.test(mk)) sel = YN[ct];
  }
  if (sel == null) return { mk: `x:${market.name}`, line: null, sel: nm };
  return { mk, line, sel };
}

// Kademeli piyasa seçimi: kota sınırlı olduğu için yakın maçlarda tüm piyasalar, uzak maçlarda ana piyasalar
const MAIN = new Set(['WINNER_3_WAY', 'OVER_UNDER', 'BTTS', 'HALF_TIME_WINNER_3_WAY', 'HALF_FULL', 'DOUBLE_CHANCE', 'ASIAN_HANDICAP', 'WINNER_DNB', 'CORRECT_SCORE']);
const PLAYER = (t) => /^PLAYER_|GOALSCORER/.test(t || '');

export async function collectSmarkets({ state, log, maxQuoteCalls = 60, fullHours = 48, playerHours = 30, now = Date.now() }) {
  const stats = { requests: 0, events: 0, markets: 0, quotedMarkets: 0, selections: 0, errors: [] };
  const g = async (u) => { stats.requests++; return get(u); };
  // 1) Etkinlikler (yaklaşan + canlı)
  const events = [];
  let url = `${API}/events/?state=upcoming&state=live&type=football_match&limit=50&sort=id`;
  for (let p = 0; p < 40 && url; p++) {
    const d = await g(url);
    events.push(...(d.events || []));
    const nx = d.pagination?.next_page;
    url = nx ? `${API}/events/${nx}` : null;
    await sleep(300);
  }
  const evs = events.filter((e) => / vs /.test(e.name) && !/special|outright|^\d/i.test(e.full_slug.split('/')[3] || '') && !/special/i.test(e.name) && e.start_datetime && Date.parse(e.start_datetime) < now + 14 * 864e5);
  stats.events = evs.length;
  // 2) Piyasalar (etkinlik başına, 50'li gruplar)
  const markets = [];
  for (let i = 0; i < evs.length; i += 50) {
    const ids = evs.slice(i, i + 50).map((e) => e.id).join(',');
    try {
      const d = await g(`${API}/events/${ids}/markets/?limit_by_event=300`);
      markets.push(...(d.markets || []).filter((m) => m.state === 'open' || m.state === 'live'));
    } catch (e) { stats.errors.push(`piyasalar: ${e.message}`); }
    await sleep(400);
  }
  stats.markets = markets.length;
  const evById = new Map(evs.map((e) => [e.id, e]));
  // 3) Fiyat istenecek piyasaları öncelik sırasıyla seç
  const pri = (m) => {
    const e = evById.get(m.event_id);
    const h = (Date.parse(e.start_datetime) - now) / 36e5;
    const t = m.market_type?.name;
    const live = e.state === 'live';
    if (PLAYER(t)) return h <= playerHours && !live ? 4 : 99;
    if (MAIN.has(t)) return live ? 1 : h <= fullHours ? 0 : 2;
    return live ? 99 : h <= fullHours ? 3 : 5;
  };
  const ranked = markets.map((m) => [pri(m), m]).filter(([p]) => p < 99).sort((a, b) => a[0] - b[0] || Date.parse(evById.get(a[1].event_id).start_datetime) - Date.parse(evById.get(b[1].event_id).start_datetime));
  const chosen = ranked.slice(0, maxQuoteCalls * 200).map(([, m]) => m);
  stats.skippedMarkets = ranked.length - chosen.length;
  // 4) Seçim adları (değişmez; önbellekte tutulur)
  const cache = state.smContracts || (state.smContracts = {});
  const need = chosen.filter((m) => !cache[m.id]).map((m) => m.id);
  for (let i = 0; i < need.length; i += 100) {
    try {
      const d = await g(`${API}/markets/${need.slice(i, i + 100).join(',')}/contracts/`);
      for (const c of d.contracts || []) (cache[c.market_id] ||= {})[c.id] = [c.name, c.contract_type?.name || ''];
    } catch (e) { stats.errors.push(`seçimler: ${e.message}`); }
    await sleep(350);
  }
  // 5) Fiyatlar (dakikada 20 istek sınırı: ~3,2 sn arayla)
  const odds = [];
  const fetchedAt = new Date().toISOString();
  for (let i = 0; i < chosen.length; i += 200) {
    const batch = chosen.slice(i, i + 200);
    let q;
    try { q = await g(`${API}/markets/${batch.map((m) => m.id).join(',')}/quotes/`); } catch (e) { stats.errors.push(`fiyat: ${e.message}`); continue; }
    stats.quotedMarkets += batch.length;
    for (const m of batch) {
      const e = evById.get(m.event_id);
      const cs = cache[m.id] || {};
      for (const [cid, [name, ctype]] of Object.entries(cs)) {
        const qq = q[cid];
        const off = qq?.offers?.length ? Math.min(...qq.offers.map((x) => x.price)) : null; // geri (back) için en iyi teklif
        if (!off) continue;
        const o = Math.round((10000 / off) * 100) / 100;
        if (o <= 1.01 || o > 1000) continue;
        const best = qq.offers.find((x) => x.price === off);
        const liq = Math.round(((best.quantity / 10000) * (off / 10000)) * 100) / 100; // £ cinsinden yaklaşık geri bahis likiditesi
        const n = normSmarkets(m, { name, contract_type: { name: ctype } });
        odds.push({ eid: e.id, ...n, o, liq, live: e.state === 'live', t: fetchedAt });
      }
    }
    await sleep(3200);
  }
  stats.selections = odds.length;
  // önbellekten artık listelenmeyen piyasaları çıkar
  const listed = new Set(markets.map((m) => m.id));
  for (const id of Object.keys(cache)) if (!listed.has(id)) delete cache[id];
  // 6) Canlı / biten maç durumları (skor, İY skoru)
  const trackIds = new Set(evs.filter((e) => e.state === 'live').map((e) => e.id));
  for (const id of state.smTrack || []) trackIds.add(id);
  const states = {};
  const tl = [...trackIds];
  for (let i = 0; i < tl.length; i += 50) {
    try {
      const d = await g(`${API}/events/${tl.slice(i, i + 50).join(',')}/states/`);
      for (const s of d.event_states || []) states[s.id] = s;
    } catch (e) { stats.errors.push(`durum: ${e.message}`); }
    await sleep(400);
  }
  const outEvents = evs.map((e) => {
    const [home, away] = e.name.split(' vs ');
    const comp = e.full_slug.split('/')[3] || '';
    return {
      src: 'sm', sid: e.id, kickoff: e.start_datetime, home, away, compSlug: comp,
      cat: teamCategory(home, comp) === 'M' ? teamCategory(away, comp) : teamCategory(home, comp),
      state: e.state, url: `https://smarkets.com/event/${e.id}${e.full_slug}`,
    };
  });
  return { events: outEvents, odds, states, stats };
}
