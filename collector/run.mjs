// Toplayıcı ana akışı. Kullanım: node collector/run.mjs <veri-klasörü> [--no-history] [--quick]
// Her çalışmada: kaynaklar -> maç birleştirme -> oran serileri -> skorlar -> sistemler -> kapsam/durum dosyaları.
import fs from 'node:fs';
import path from 'node:path';
import { collectSmarkets } from './smarkets.mjs';
import { collectMatchbook } from './matchbook.mjs';
import { oneri } from '../shared/suzgec.js';
import { eslesIddaa, iddaaCur } from '../shared/esles.js';
import { collectIddaa, collectIddaaResults, compName } from './iddaa.mjs';
import { collectFixtures, fetchMainSeason, fetchExtra, MAIN_DIVS, EXTRA, HIST_FIELDS, seasonsFrom } from './footballdata.mjs';
import { explain, sleep } from './http.mjs';
import { splitSlug, mbSlug, FD_SLUG, normSlug } from './leagues.mjs';
import { matchScore } from '../shared/teams.js';
import { seriesKey, parseKey, fairProbs, isoToMin, minToIso } from '../shared/odds.js';
import { settle, selName } from '../shared/markets.js';
import { BUILTIN, liveCtx, HI } from '../shared/systems.js';
import { makePool, runSystem, consensus } from '../shared/analysis.js';
import { hashStr, trDateTime } from '../shared/util.js';

const DIR = process.argv[2] || 'data-out';
const ARGS = new Set(process.argv.slice(3));
const NOW = Date.now();
const NOW_ISO = new Date(NOW).toISOString();
const NOW_MIN = Math.round(NOW / 60000);

const CFG = {
  historyFirstSeason: 2019, // 2019/20'den itibaren (kapanış oranları bu dönemde mevcut)
  fixturesEveryHours: 6,
  currentSeasonEveryHours: 20,
  maxHistoryDownloadsPerRun: ARGS.has('--quick') ? 4 : 200,
  smMaxQuoteCalls: ARGS.has('--quick') ? 5 : 55,
  heartbeatMin: 360, // değişmese de 6 saatte bir nokta eklenir (verinin hâlâ geçerli olduğunu gösterir)
  keepDaysAfter: 2,
  archiveMarkets: new Set(['eh', '1x2', 'ht1x2', 'htft', 'dc', 'dnb', 'ou', 'htou', 'btts', 'ah', 'cs', 'oe', '1x2btts', '1x2ou', 'htdc', 'hou', 'aou']),
};

const rd = (p, d) => { try { return JSON.parse(fs.readFileSync(path.join(DIR, p), 'utf8')); } catch { return d; } };
const wr = (p, v) => { const f = path.join(DIR, p); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(v)); };
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

const state = rd('state/state.json', { reg: {}, map: {}, smTrack: [], fdNext: 0, hist: {}, uncertain: [] });
state.smContracts = rd('state/sm_contracts.json', {});
const status = rd('status.json', { sources: {}, runs: [] });
const src = (id) => (status.sources[id] ||= { id });

function setSrc(id, patch) {
  Object.assign(src(id), patch, { lastTry: NOW_ISO });
  if (patch.state === 'ok') src(id).lastOk = NOW_ISO;
}

// ------------------------------------------------------------------ Kaynaklar
const fetched = { sm: null, mb: null, fd: null };

const monthOf = (iso) => iso.slice(0, 7);
const trDay = (t) => new Date(t + 3 * 36e5).toISOString().slice(0, 10);
/** sonucu henüz gelmemiş geçmiş sinyal ve arşiv maçlarının günleri (son 6 gün) */
function pendingSignalDays() {
  const out = new Set();
  const mons = new Set([monthOf(NOW_ISO), monthOf(new Date(NOW - 6 * 864e5).toISOString())]);
  const recent = (k) => { const t = Date.parse(k); return t < NOW - 2 * 36e5 && t > NOW - 6 * 864e5; };
  for (const mon of mons) {
    for (const x of Object.values(rd(`signals/${mon}.json`, {}))) if (x.out === undefined && recent(x.k)) out.add(trDay(Date.parse(x.k)));
    for (const x of rd(`rec/${mon}.json`, [])) if (!x.sc && recent(x.k)) out.add(trDay(Date.parse(x.k)));
  }
  return out;
}

async function runSources() {
  try {
    log('Matchbook...');
    fetched.mb = await collectMatchbook({ now: NOW });
    setSrc('mb', { state: fetched.mb.events.length ? 'ok' : 'no_data', matches: fetched.mb.events.length, odds: fetched.mb.odds.length, requests: fetched.mb.stats.requests, message: fetched.mb.events.length ? '' : 'Kaynak yanıt verdi ama futbol maçı yok.' });
  } catch (e) { log('MB HATA', e.message); setSrc('mb', { state: e.status === 403 ? 'blocked' : 'temp_error', message: explain(e) }); }
  try {
    log('Smarkets...');
    fetched.sm = await collectSmarkets({ state, log, now: NOW, maxQuoteCalls: CFG.smMaxQuoteCalls });
    const s = fetched.sm.stats;
    setSrc('sm', { state: fetched.sm.events.length ? 'ok' : 'no_data', matches: s.events, odds: s.selections, requests: s.requests, marketsListed: s.markets, marketsQuoted: s.quotedMarkets, marketsSkipped: s.skippedMarkets,
      message: s.errors.length ? `Kısmi hata: ${s.errors.slice(0, 3).join(' | ')}` : s.skippedMarkets ? `Dakikada 20 fiyat isteği sınırı nedeniyle bu turda ${s.skippedMarkets} uzak/ikincil piyasanın fiyatı alınmadı (öncelik: yakın maçlar ve ana piyasalar).` : '' });
  } catch (e) { log('SM HATA', e.message); setSrc('sm', { state: e.status === 403 ? 'blocked' : 'temp_error', message: explain(e) }); }
  try {
    log('iddaa (resmî bülten)...');
    fetched.id = await collectIddaa({ now: NOW });
    const s = fetched.id.stats;
    setSrc('id', { state: s.events ? 'ok' : 'no_data', matches: s.events, odds: s.selections, requests: s.requests, message: s.events ? '' : 'Bülten yanıt verdi ama futbol maçı yok.' });
  } catch (e) { log('IDDAA HATA', e.message); setSrc('id', { state: e.status === 403 || e.status === 401 ? 'blocked' : 'temp_error', message: explain(e) }); }
  try {
    // iddaa sonuçları: bugün, dün ve sonucu eksik maçların günleri (en çok 5 gün, Türkiye tarihi)
    const days = new Set([trDay(NOW), trDay(NOW - 864e5)]);
    for (const r of Object.values(state.reg)) if (!r.sc && Date.parse(r.k) < NOW && Date.parse(r.k) > NOW - 5 * 864e5) days.add(trDay(Date.parse(r.k)));
    for (const s of pendingSignalDays()) days.add(s);
    log('iddaa sonuçlar...', [...days].join(','));
    // iddaa en çok 3 gün geriye sonuç veriyor (daha eskisi "InvalidDate")
    const minDay = trDay(NOW - 3 * 864e5);
    fetched.idr = await collectIddaaResults([...days].filter((d) => d >= minDay).sort().reverse().slice(0, 5));
    setSrc('idr', { state: 'ok', matches: fetched.idr.results.length, requests: fetched.idr.requests, message: fetched.idr.failed.length ? `Bazı günler alınamadı: ${fetched.idr.failed.join(' | ')}` : '' });
  } catch (e) { log('IDDAA SONUÇ HATA', e.message); setSrc('idr', { state: e.status === 403 || e.status === 401 ? 'blocked' : 'temp_error', message: `${explain(e)} ${e.message}`.slice(0, 400) }); }
  const lastFx = Date.parse(src('fd').lastFixtures || 0);
  if (NOW - lastFx > CFG.fixturesEveryHours * 36e5 || !fs.existsSync(path.join(DIR, 'state/fd_fixtures.json'))) {
    try {
      log('football-data fikstür...');
      const fx = await collectFixtures();
      wr('state/fd_fixtures.json', fx);
      fetched.fd = fx;
      setSrc('fd', { state: 'ok', lastFixtures: NOW_ISO, matches: fx.events.length, odds: fx.stats.selections, message: '' });
    } catch (e) { log('FD HATA', e.message); setSrc('fd', { state: 'temp_error', message: explain(e) }); fetched.fd = rd('state/fd_fixtures.json', null); }
  } else {
    fetched.fd = rd('state/fd_fixtures.json', null);
    fetched.fd.cached = true;
  }
}

// ------------------------------------------------------------------ Tarihsel veri
async function refreshHistory() {
  if (ARGS.has('--no-history')) return;
  const curStartYear = new Date(NOW).getUTCMonth() >= 6 ? new Date(NOW).getUTCFullYear() : new Date(NOW).getUTCFullYear() - 1;
  const seasons = seasonsFrom(CFG.historyFirstSeason, curStartYear);
  const cur = seasons[seasons.length - 1];
  let budget = CFG.maxHistoryDownloadsPerRun, done = 0, failed = [];
  const hs = state.hist;
  for (const div of Object.keys(MAIN_DIVS)) {
    const file = rd(`hist/${div}.json`, null);
    const have = new Set(file?.seasonsOk || []);
    const rowsBySeason = {};
    for (const r of file?.rows || []) (rowsBySeason[r[0]] ||= []).push(r);
    let changed = false;
    for (const s of seasons) {
      const due = !have.has(s) || (s === cur && NOW - Date.parse(hs[`${div}:${s}`] || 0) > CFG.currentSeasonEveryHours * 36e5);
      if (!due || budget <= 0) continue;
      budget--;
      try {
        rowsBySeason[s] = await fetchMainSeason(div, s);
        have.add(s); hs[`${div}:${s}`] = NOW_ISO; changed = true; done++;
      } catch (e) { failed.push(`${div} ${s}: ${explain(e)}`); if (e.status === 404) { have.add(s); } }
      await sleep(700);
    }
    if (changed) {
      const rows = Object.keys(rowsBySeason).sort().flatMap((s) => rowsBySeason[s]);
      wr(`hist/${div}.json`, { code: div, country: MAIN_DIVS[div][0], league: MAIN_DIVS[div][1], slug: FD_SLUG[div], kind: 'main', fields: ['s', ...HIST_FIELDS], seasonsOk: [...have].sort(), updated: NOW_ISO, rows });
    }
  }
  for (const code of Object.keys(EXTRA)) {
    const file = rd(`hist/${code}.json`, null);
    const due = !file || NOW - Date.parse(hs[`${code}:all`] || 0) > CFG.currentSeasonEveryHours * 36e5;
    if (!due || budget <= 0) continue;
    budget--;
    try {
      const rows = await fetchExtra(code, CFG.historyFirstSeason);
      hs[`${code}:all`] = NOW_ISO; done++;
      wr(`hist/${code}.json`, { code, country: EXTRA[code][0], league: EXTRA[code][1], slug: FD_SLUG[code], kind: 'extra', fields: ['s', ...HIST_FIELDS], seasonsOk: [...new Set(rows.map((r) => r[0]))].sort(), updated: NOW_ISO, rows });
    } catch (e) { failed.push(`${code}: ${explain(e)}`); }
    await sleep(700);
  }
  log(`Tarihsel: ${done} dosya indirildi, ${failed.length} hata`);
  src('fd').histDownloads = done;
  if (failed.length) src('fd').histErrors = failed.slice(0, 10);
  else delete src('fd').histErrors;
  if (done) src('fd').lastHistory = NOW_ISO;
}

function loadHistory() {
  const files = [];
  for (const code of [...Object.keys(MAIN_DIVS), ...Object.keys(EXTRA)]) {
    const f = rd(`hist/${code}.json`, null);
    if (f) files.push({ ...f, rows: f.rows.map((r) => r) });
  }
  return files;
}

// ------------------------------------------------------------------ Birleştirme
function leagueOf0(ev) {
  if (ev.src === 'sm') return { slug: normSlug(ev.compSlug), ...splitSlug(ev.compSlug) };
  if (ev.src === 'mb') { const s = normSlug(mbSlug(ev.compName, ev.countryName)); return { slug: s, ...splitSlug(s), league: ev.compName.replace(new RegExp(`^${ev.countryName}\\s*`), '') || ev.compName }; }
  if (ev.src === 'id') { let c = null; try { c = compName(fetched.idr?.comps?.[ev.ci]); } catch {} return { slug: `iddaa-${ev.ci ?? 0}`, countryKey: '', country: c?.country || 'Diğer (yalnız iddaa bülteninde)', league: c?.league || `iddaa lig kodu ${ev.ci ?? '?'}` }; }
  return { slug: FD_SLUG[ev.div] || `fd-${ev.div}`, countryKey: '', country: ev.country, league: ev.league };
}
// Aynı lig her kaynakta tek adla görünsün: football-data Türkçe adı > ilk görülen ad (kalıcı)
const FD_NAMES = Object.fromEntries(Object.entries({ ...MAIN_DIVS, ...EXTRA }).filter(([c]) => FD_SLUG[c]).map(([c, v]) => [FD_SLUG[c], { country: v[0], league: v[1] }]));
function leagueOf(ev) {
  const lg = leagueOf0(ev);
  lg.slug = normSlug(lg.slug);
  const names = (state.lgNames ||= {});
  const fix = (x) => String(x || '').replace(/\bWomen S\b/g, "Women's").replace(/\b(\d)\.(\S)/g, '$1. $2');
  if (names[lg.slug]?.league?.startsWith('iddaa lig kodu') && !lg.league.startsWith('iddaa lig kodu')) delete names[lg.slug];
  names[lg.slug] ||= FD_NAMES[lg.slug] || { country: lg.country, league: fix(lg.league) };
  return { ...lg, ...names[lg.slug] };
}

function findTarget(reg, s, ev, selfId) {
  const cands = [];
  for (const r of Object.values(reg)) {
    if (r.id === selfId || r.ids[s]) continue;
    if (Math.abs(Date.parse(r.k) - Date.parse(ev.kickoff)) > 90 * 60000) continue;
    const sc = Math.max(matchScore({ kickoff: r.k, home: r.h, away: r.a, cat: r.cat }, ev, 45),
      ...Object.values(r.names || {}).map(([h, a]) => matchScore({ kickoff: r.k, home: h, away: a, cat: r.cat }, ev, 45)));
    if (sc > 0) cands.push([sc, r]);
  }
  cands.sort((a, b) => b[0] - a[0]);
  const [b1, b2] = cands;
  if (!b1 || b1[0] < 0.75) return null;
  if (!b2 || b2[0] < b1[0] - 0.1) return b1[1];
  // Birden çok yakın aday: hepsi aynı maçın farklı kaynaklardaki ayrı kayıtlarıysa (kaynakları çakışmıyor, birbirine uyuyor) birleştir
  const top = cands.filter(([sc]) => sc >= b1[0] - 0.1).map(([, r]) => r);
  const srcs = top.flatMap((r) => Object.keys(r.ids));
  if (new Set(srcs).size !== srcs.length) return null;
  const same = (x, y) => Math.max(...[[x.h, x.a], ...Object.values(x.names || {})].map(([h, a]) => matchScore({ kickoff: y.k, home: y.h, away: y.a, cat: y.cat }, { kickoff: x.k, home: h, away: a, cat: x.cat }, 45))) >= 0.75;
  for (let i = 0; i < top.length; i++) for (let j = i + 1; j < top.length; j++) if (!same(top[i], top[j])) return null;
  for (const r of top.slice(1)) absorb(reg, state.map, r.id, top[0].id);
  return top[0];
}

/** Ayrı kaydedilmiş maçı hedef kayda taşır: kaynak kimlikleri, adlar ve oran serileri korunur */
function absorb(reg, map, fromId, toId) {
  const a = reg[fromId], b = reg[toId];
  for (const [k, v] of Object.entries(a.ids)) if (!b.ids[k]) b.ids[k] = v;
  b.names = { ...a.names, ...b.names };
  b.seen = { ...(a.seen || {}), ...(b.seen || {}) };
  if (a.first < b.first) b.first = a.first;
  const fa = mf(fromId), fb = mf(toId);
  for (const [k, ser] of Object.entries(fa.odds)) if (!fb.odds[k]) fb.odds[k] = ser;
  Object.assign(fb.liq, { ...fa.liq, ...fb.liq }); Object.assign(fb.sts, { ...fa.sts, ...fb.sts });
  for (const [k, v] of Object.entries(map)) if (v === fromId) map[k] = toId;
  delete reg[fromId];
  matchFiles.delete(fromId);
  try { fs.rmSync(path.join(DIR, `m/${fromId}.json`)); } catch {}
  log(`Birleştirildi: ${a.h} – ${a.a} → ${b.h} – ${b.a}`);
}

function mergeEvents() {
  const reg = state.reg, map = state.map;
  const touched = new Set();
  const order = [['sm', fetched.sm?.events], ['mb', fetched.mb?.events], ['fd', fetched.fd?.events], ['id', fetched.id?.events]];
  for (const [s, evs] of order) {
    for (const ev of evs || []) {
      const key = `${s}:${ev.sid}`;
      let id = map[key];
      // Daha önce tek kaynakla ayrı kaydedilmiş maç (ör. yalnız iddaa): yeni ad eşleştirmesiyle başka kayıtla birleşebilir
      if (id && reg[id] && reg[id].st === 'upcoming' && Object.keys(reg[id].ids).length === 1 && reg[id].ids[s]) {
        const t = findTarget(reg, s, ev, id);
        if (t) { absorb(reg, map, id, t.id); id = t.id; map[key] = id; }
      }
      if (!id || !reg[id]) {
        const cands = [];
        for (const r of Object.values(reg)) {
          if (r.ids[s]) continue;
          if (Math.abs(Date.parse(r.k) - Date.parse(ev.kickoff)) > 90 * 60000) continue;
          const sc = matchScore({ kickoff: r.k, home: r.h, away: r.a, cat: r.cat }, ev, s === 'fd' ? 75 : 45);
          const sc2 = Object.values(r.names || {}).reduce((m, [h, a]) => Math.max(m, matchScore({ kickoff: r.k, home: h, away: a, cat: r.cat }, ev, s === 'fd' ? 75 : 45)), 0);
          const best = Math.max(sc, sc2);
          if (best > 0) cands.push([best, r]);
        }
        cands.sort((a, b) => b[0] - a[0]);
        const [b1, b2] = cands;
        if (b1 && b1[0] >= 0.75 && (!b2 || b2[0] < b1[0] - 0.1)) id = b1[1].id;
        else {
          id = `${s}${s === 'fd' ? hashStr(ev.sid) : ev.sid}`;
          if (b1 && b1[0] >= 0.5) {
            state.uncertain = [{ t: NOW_ISO, a: `${ev.home} – ${ev.away} (${s})`, b: `${b1[1].h} – ${b1[1].a}`, score: Math.round(b1[0] * 100) / 100, note: 'Emin olunamadığı için birleştirilmedi' }, ...state.uncertain].slice(0, 60);
          }
        }
        map[key] = id;
      }
      const lg = leagueOf(ev);
      const r = (reg[id] ||= { id, k: ev.kickoff, k0: ev.kickoff, h: ev.home, a: ev.away, cat: ev.cat, ids: {}, names: {}, first: NOW_ISO, st: 'upcoming', lg: lg.slug, co: lg.country, lgName: lg.league });
      r.ids[s] = ev.sid;
      r.names[s] = [ev.home, ev.away];
      if (s === 'sm' || (s === 'mb' && !r.ids.sm) || (!r.ids.sm && !r.ids.mb)) {
        if (Math.abs(Date.parse(ev.kickoff) - Date.parse(r.k)) > 3 * 36e5) r.moved = { from: r.k, to: ev.kickoff, t: NOW_ISO };
        r.k = ev.kickoff;
      }
      if (s !== 'fd' && s !== 'id' && (r.lg?.startsWith('fd-') || r.lg?.startsWith('iddaa-'))) { r.lg = lg.slug; r.co = lg.country; r.lgName = lg.league; }
      if (s === 'id' && r.lg === lg.slug && r.lgName !== lg.league && !lg.league.startsWith('iddaa lig kodu')) { r.co = lg.country; r.lgName = lg.league; }
      if (s === 'fd' && r.lg?.startsWith('iddaa-') && !lg.slug.startsWith('fd-')) { r.lg = lg.slug; r.co = lg.country; r.lgName = lg.league; }
      if (s === 'sm' && ev.url) r.url = ev.url;
      if (ev.state === 'live' && r.st !== 'ft') r.st = 'live';
      r.seen = { ...(r.seen || {}), [s]: NOW_ISO };
      if (s === 'fd') r.fdDiv = ev.div;
      touched.add(id);
    }
  }
  return touched;
}

// ------------------------------------------------------------------ Oran serileri
const matchFiles = new Map();
const mf = (id) => {
  if (!matchFiles.has(id)) matchFiles.set(id, rd(`m/${id}.json`, { id, odds: {}, liq: {}, sts: {} }));
  return matchFiles.get(id);
};

function addOdds(id, s, bk, o) {
  const f = mf(id);
  const key = seriesKey(s, bk, o.mk, o.line, o.sel);
  const ser = (f.odds[key] ||= []);
  const t = isoToMin(o.t);
  const last = ser[ser.length - 1];
  const live = o.live ? 1 : 0;
  if (!last || last[1] !== o.o || last[2] !== live || t - last[0] >= CFG.heartbeatMin) ser.push([t, o.o, live]);
  else last[3] = t; // son görülme zamanı (değişmeden)
  if (o.liq != null) f.liq[key] = o.liq;
  if (o.ts) f.sts[key] = o.ts;
}

function recordOdds() {
  const m = state.map;
  let n = 0;
  for (const o of fetched.sm?.odds || []) { const id = m[`sm:${o.eid}`]; if (id) { addOdds(id, 'sm', 'Smarkets', o); n++; } }
  for (const o of fetched.mb?.odds || []) { const id = m[`mb:${o.eid}`]; if (id) { addOdds(id, 'mb', 'Matchbook', o); n++; } }
  for (const o of fetched.id?.odds || []) { const id = m[`id:${o.eid}`]; if (id) { addOdds(id, 'id', o.bk || 'iddaa', o); n++; } }
  if (fetched.fd && !fetched.fd.cached) for (const ev of fetched.fd.events) { const id = m[`fd:${ev.sid}`]; if (id) for (const o of ev.odds) { addOdds(id, 'fd', o.bk, o); n++; } }
  log(`Oran kaydı: ${n}`);
}

// ------------------------------------------------------------------ Skorlar
function applyScores() {
  const st = fetched.sm?.states || {};
  for (const r of Object.values(state.reg)) {
    const s = r.ids.sm && st[r.ids.sm];
    if (!s) continue;
    const sc = s.scores || {};
    const nt = sc.normal_time || sc.current, fh = sc.first_half;
    if (s.state === 'live') {
      r.st = 'live';
      if (sc.current) r.live = { sc: sc.current, period: s.match_period, clock: s.clock?.match_time, t: NOW_ISO };
    } else if (['ended', 'settled'].includes(s.state) && nt) {
      r.st = 'ft';
      r.sc = { fh: nt[0], fa: nt[1], hh: fh ? fh[0] : null, ha: fh ? fh[1] : null, src: 'Smarkets', t: NOW_ISO };
      delete r.live;
    } else if (['cancelled', 'abandoned', 'postponed'].includes(s.state)) r.st = s.state;
  }
  // takip listesi: başlamış/başlayacak ve sonucu henüz alınmamış Smarkets maçları
  state.smTrack = Object.values(state.reg).filter((r) => r.ids.sm && r.st !== 'ft' && Date.parse(r.k) < NOW + 10 * 60000 && Date.parse(r.k) > NOW - 12 * 36e5).map((r) => r.ids.sm);
}

function scoresFromHistory(files) {
  // football-data sonuçlarıyla (gecikmeli) eksik skorları tamamla
  const byDiv = new Map(files.map((f) => [f.code, f]));
  for (const r of Object.values(state.reg)) {
    if (r.sc || !r.fdDiv || Date.parse(r.k) > NOW) continue;
    const f = byDiv.get(r.fdDiv); if (!f) continue;
    const [fh0, fa0] = r.names.fd || [];
    const d = r.k.slice(0, 10);
    const row = f.rows.find((x) => x[1] === d && x[3] === fh0 && x[4] === fa0);
    if (row && row[5] != null) { r.sc = { fh: row[5], fa: row[6], hh: row[7], ha: row[8], hc: row[9], ac: row[10], hy: row[11], ay: row[12], hr: row[13], ar: row[14], src: 'football-data.co.uk', t: NOW_ISO }; r.st = 'ft'; }
  }
}

function iddaaResultFor(r, res) {
  if (r.ids?.id) { const x = res.bySid.get(String(r.ids.id)); if (x) return x; }
  let best = null, bs = 0;
  for (const x of res.list) {
    if (Math.abs(Date.parse(x.kickoff) - Date.parse(r.k)) > 90 * 60000) continue;
    const sc = Math.max(matchScore({ kickoff: r.k, home: r.h, away: r.a, cat: r.cat }, x, 90), ...Object.values(r.names || {}).map(([h, a]) => matchScore({ kickoff: r.k, home: h, away: a, cat: r.cat }, x, 90)));
    if (sc > bs) { bs = sc; best = x; }
  }
  return bs >= 0.85 ? best : null;
}
const iddaaRes = () => {
  const list = (fetched.idr?.results || []).map((x) => ({ ...x, cat: undefined }));
  return { list, bySid: new Map(list.map((x) => [x.sid, x])) };
};
function scoresFromIddaa() {
  // iddaa Canlı Sonuçlar: maç sonu, ilk yarı, korner ve kart; canlı maçlarda anlık skor
  if (!fetched.idr) return;
  const res = iddaaRes();
  let n = 0;
  for (const r of Object.values(state.reg)) {
    if (r.sc && r.st === 'ft') continue;
    const x = iddaaResultFor(r, res);
    if (!x) continue;
    if (x.state === 'ft') { r.sc = { ...x.sc, src: 'iddaa', t: NOW_ISO }; r.st = 'ft'; delete r.live; n++; }
    else if (x.state === 'live' && r.st !== 'ft') { r.st = 'live'; r.live = { ...x.live, t: NOW_ISO }; }
  }
  // bültenden düşmüş eski kayıtların lig adlarını da düzelt
  for (const r of Object.values(state.reg)) {
    if (!r.lg?.startsWith('iddaa-') || !r.lgName?.startsWith('iddaa lig kodu')) continue;
    const c = compName(fetched.idr.comps?.[r.lg.slice(6)]);
    if (c) { r.co = c.country; r.lgName = c.league; }
  }
  log(`iddaa sonuç: ${n} maç sonuçlandı`);
}

function markNoResult() {
  // Başlama saatinden epey sonra hâlâ skor yoksa "yaklaşan" diye gösterme: "sonuç henüz yok"
  for (const r of Object.values(state.reg)) {
    if (r.sc) continue;
    const k = Date.parse(r.k);
    if ((r.st === 'upcoming' && k < NOW - 150 * 60000) || (r.st === 'live' && k < NOW - 240 * 60000)) r.st = 'nores';
  }
}

// ------------------------------------------------------------------ Index ve işaretler
const Q_MK = new Set(['1x2', 'ht1x2', 'dc', 'btts', 'htft', 'dnb', 'ou', 'ah', 'htou', 'eh']);
const BK2SRC = { 'Piyasa ortalaması': 'avg', Bet365: 'b365', Pinnacle: 'pin' };

function buildQ(f) {
  // q[src]['mk|line|sel'] = [ilk, son] (yalnızca maç önü)
  const q = {}; const exch = {};
  for (const [key, ser] of Object.entries(f.odds)) {
    const p = parseKey(key);
    if (!Q_MK.has(p.mk)) continue;
    if (p.mk === 'ou' && ![1.5, 2.5, 3.5].includes(p.line)) continue;
    if (p.mk === 'htou' && ![0.5, 1.5].includes(p.line)) continue;
    const pre = ser.filter((x) => !x[2]);
    if (!pre.length) continue;
    const k = `${p.mk}|${p.line ?? ''}|${p.sel}`;
    const fl = [pre[0][1], pre[pre.length - 1][1]];
    if (p.src === 'fd') { const s = BK2SRC[p.bk]; if (s) (q[s] ||= {})[k] = fl; }
    else if (p.src === 'id') (q[p.bk === 'iddaa.com' ? 'iddk' : 'iddaa'] ||= {})[k] = fl;
    else if ((f.liq[key] ?? 0) >= 5 || p.mk === '1x2') ((exch[p.src] ||= {})[k] = fl);
  }
  // Borsa MS üçlüsü tutarsızsa (toplam ima olasılığı %108 üstü / %97 altı = işlem yok denecek kadar ince piyasa) özetlere alınmaz
  const agg = {};
  for (const [src, o] of Object.entries(exch)) {
    const t = ['1', 'X', '2'].map((x) => o[`1x2||${x}`]?.[1]);
    const sum = t.every(Boolean) ? t.reduce((a, x) => a + 1 / x, 0) : null;
    for (const [k, fl] of Object.entries(o)) {
      if (k.startsWith('1x2|') && (sum == null || sum > 1.08 || sum < 0.97)) continue;
      (agg[k] ||= []).push(fl);
    }
  }
  for (const [k, arr] of Object.entries(agg)) (q.exch ||= {})[k] = [0, 1].map((i) => Math.round((arr.reduce((s, x) => s + x[i], 0) / arr.length) * 100) / 100);
  return q;
}

function moves(f) {
  // aynı kaynak+şirket+piyasa+seçim için ilk -> son maç önü değişim (yalnızca 1X2 ve 2,5 alt/üst özet için)
  const out = [];
  for (const [key, ser] of Object.entries(f.odds)) {
    const p = parseKey(key);
    if (!(p.mk === '1x2' || (p.mk === 'ou' && p.line === 2.5) || p.mk === 'btts')) continue;
    const pre = ser.filter((x) => !x[2]);
    if (pre.length < 2) continue;
    const a = pre[0], b = pre[pre.length - 1];
    if (a[1] === b[1]) continue;
    out.push({ src: p.src, bk: p.bk, mk: p.mk, line: p.line, sel: p.sel, from: a[1], to: b[1], ch: Math.round(((b[1] - a[1]) / a[1]) * 10000) / 10000, t0: a[0], t1: b[0], liq: f.liq[key] ?? null });
  }
  return out;
}

function crossMarket(q) {
  // piyasalar arası mantık kontrolleri (borsa): uyuşmazlıklar yalnızca "dikkat çeken fark" olarak raporlanır
  const e = q.exch || {}; const out = [];
  const g = (k) => e[k]?.[1];
  const ms = ['1', 'X', '2'].map((s) => g(`1x2||${s}`));
  const fp = fairProbs(ms);
  const dc = { '1X': g('dc||1X'), X2: g('dc||X2'), '12': g('dc||12') };
  if (fp && dc['1X']) { const exp = fp[0] + fp[1], got = 1 / dc['1X']; if (exp - got >= 0.05) out.push(`Çifte şans 1-X oranı (ima %${(got * 100).toFixed(0)}) MS 1+X'ten (%${(exp * 100).toFixed(0)}) belirgin şekilde yüksek`); }
  if (fp && dc.X2) { const exp = fp[1] + fp[2], got = 1 / dc.X2; if (exp - got >= 0.05) out.push(`Çifte şans X-2 oranı (ima %${(got * 100).toFixed(0)}) MS X+2'den (%${(exp * 100).toFixed(0)}) belirgin şekilde yüksek`); }
  const kg = fairProbs([g('btts||Y'), g('btts||N')]), o15 = fairProbs([g('ou|1.5|O'), g('ou|1.5|U')]);
  if (kg && o15 && kg[0] > o15[0] + 0.03) out.push(`KG Var olasılığı (%${(kg[0] * 100).toFixed(0)}) 1,5 Üst olasılığından (%${(o15[0] * 100).toFixed(0)}) yüksek — mantıksal olarak mümkün değil (veri gecikmesi/likidite olabilir)`);
  const ht = ['1/1', 'X/1', '2/1'].map((s) => g(`htft||${s}`));
  if (fp && ht.every(Boolean)) { const s = ht.reduce((a, o) => a + 1 / o, 0); if (fp[0] - s >= 0.06) out.push(`İY/MS x/1 toplamı (%${(s * 100).toFixed(0)}) ile MS 1 (%${(fp[0] * 100).toFixed(0)}) arasında belirgin fark`); }
  return out;
}

function srcDiff(q) {
  const a = q.avg, e = q.exch;
  if (!a || !e) return null;
  const pa = fairProbs(['1', 'X', '2'].map((s) => a[`1x2||${s}`]?.[1])), pe = fairProbs(['1', 'X', '2'].map((s) => e[`1x2||${s}`]?.[1]));
  if (!pa || !pe) return null;
  const d = pe.map((x, i) => x - pa[i]);
  const i = d.reduce((bi, x, j) => (Math.abs(x) > Math.abs(d[bi]) ? j : bi), 0);
  return { sel: ['1', 'X', '2'][i], d: Math.round(d[i] * 1000) / 1000 };
}

function trDiff(q) {
  const t = q.iddaa, e = q.exch;
  if (!t || !e) return null;
  let best = null;
  for (const [mk, line, sels, names] of [['1x2', '', ['1', 'X', '2'], ['MS 1', 'MS X', 'MS 2']], ['ou', '2.5', ['O', 'U'], ['2,5 Üst', '2,5 Alt']], ['btts', '', ['Y', 'N'], ['KG Var', 'KG Yok']]]) {
    const to = sels.map((x) => t[`${mk}|${line}|${x}`]?.[1]), eo = sels.map((x) => e[`${mk}|${line}|${x}`]?.[1]);
    const pt = fairProbs(to), pe = fairProbs(eo);
    if (!pt || !pe) continue;
    pt.forEach((p, i) => { const d = p - pe[i]; if (!best || Math.abs(d) > Math.abs(best.d)) best = { mk, sel: sels[i], label: names[i], d: Math.round(d * 1000) / 1000, io: to[i], eo: eo[i] }; });
  }
  return best;
}

// ------------------------------------------------------------------ Ana akış
async function main() {
  log('Başlıyor', DIR);
  await runSources();
  await refreshHistory();
  const files = loadHistory();
  const touched = mergeEvents();
  recordOdds();
  applyScores();
  scoresFromHistory(files);
  try { scoresFromIddaa(); } catch (e) { log('iddaa sonuç uygulama hatası', e.stack); }
  markNoResult();
  for (const r of Object.values(state.reg)) {
    if (!r.lg?.startsWith('fd-') && !r.lg?.startsWith('iddaa-')) r.lg = normSlug(r.lg);
    if (state.lgNames?.[r.lg]?.league?.startsWith('iddaa lig kodu') && r.lgName && !r.lgName.startsWith('iddaa lig kodu')) state.lgNames[r.lg] = { country: r.co, league: r.lgName };
    const n = (state.lgNames ||= {})[r.lg] ||= FD_NAMES[r.lg] || (r.lg?.startsWith('fd-') || r.lg?.startsWith('iddaa-') ? { country: r.co, league: r.lgName } : { ...splitSlug(r.lg), league: r.lgName });
    r.co = n.country; r.lgName = n.league;
  }

  // Sistem havuzu
  const pool = files.length ? makePool(files) : null;
  log(`Geçmiş havuzu: ${pool ? pool.rows.length : 0} maç`);
  // oran eşleştirme arşivi: uygulamanın kaydettiği, sonucu belli bitmiş iddaa maçları (son maç öncesi iddaa oranlarıyla)
  const iddPool = [];
  {
    const seen = new Set();
    const addRow = (r, odds) => {
      if (seen.has(r.id) || !r.sc || r.sc.fh == null) return;
      const od = {};
      for (const [key, v] of Object.entries(odds)) if (key.startsWith('id|iddaa|')) od[key.slice(9)] = v;
      if (Object.keys(od).length < 3) return;
      seen.add(r.id);
      iddPool.push({ id: r.id, k: r.k, h: r.h, a: r.a, lg: r.lg, lgName: r.lgName, ...r.sc, od });
    };
    for (const r of Object.values(state.reg)) {
      if (r.st !== 'ft' || !r.sc) continue;
      const odds = {};
      for (const [key, ser] of Object.entries(mf(r.id).odds)) { const pre = ser.filter((x) => !x[2]); if (pre.length) odds[key] = pre[pre.length - 1][1]; }
      addRow(r, odds);
    }
    const recDir = path.join(DIR, 'rec');
    if (fs.existsSync(recDir)) for (const fn of fs.readdirSync(recDir)) if (fn.endsWith('.json')) {
      for (const r of rd(`rec/${fn}`, [])) addRow(r, Object.fromEntries(Object.entries(r.o || {}).map(([k, v]) => [k, v[1]])));
    }
    log(`iddaa eşleştirme arşivi: ${iddPool.length} bitmiş maç`);
  }

  // index + arşiv
  const index = [];
  const sigLog = {};
  const month = (iso) => iso.slice(0, 7);
  const archive = {};
  for (const r of Object.values(state.reg)) {
    const kick = Date.parse(r.k);
    if (kick < NOW - CFG.keepDaysAfter * 864e5) {
      // arşivle: ilk/son maç önü oranlar (seçili piyasalar) + sonuç
      const f = mf(r.id);
      const o = {};
      for (const [key, ser] of Object.entries(f.odds)) {
        const p = parseKey(key);
        if (!CFG.archiveMarkets.has(p.mk)) continue;
        const pre = ser.filter((x) => !x[2]);
        if (pre.length) o[key] = [pre[0][1], pre[pre.length - 1][1], pre[0][0], pre[pre.length - 1][0]];
      }
      (archive[month(r.k)] ||= []).push({ id: r.id, k: r.k, h: r.h, a: r.a, lg: r.lg, co: r.co, lgName: r.lgName, cat: r.cat, sc: r.sc || null, st: r.st, o });
      delete state.reg[r.id];
      for (const [k, v] of Object.entries(state.map)) if (v === r.id) delete state.map[k];
      try { fs.rmSync(path.join(DIR, `m/${r.id}.json`)); } catch {}
      matchFiles.delete(r.id);
      continue;
    }
    const f = mf(r.id);
    Object.assign(f, { id: r.id, k: r.k, h: r.h, a: r.a, cat: r.cat, lg: r.lg, co: r.co, lgName: r.lgName, st: r.st, sc: r.sc || null, live: r.live || null, ids: r.ids, names: r.names, url: r.url || null, first: r.first, seen: r.seen, moved: r.moved || null, upd: NOW_ISO });
    const q = buildQ(f);
    const mv = moves(f);
    const entry = {
      id: r.id, k: r.k, h: r.h, a: r.a, cat: r.cat, lg: r.lg, co: r.co, lgName: r.lgName, st: r.st, sc: r.sc || null, live: r.live || null,
      srcs: Object.keys(r.ids), seen: r.seen, nSel: Object.keys(f.odds).length, nMk: new Set(Object.keys(f.odds).map((k) => k.split('|')[2])).size, q, mv, moved: r.moved || null,
    };
    // sistemler (yalnızca maç önü ve henüz başlamamış maçlar için yeni işaret)
    const ctx = liveCtx(entry);
    const results = BUILTIN.map((sys) => ({ sys, res: runSystem(sys, ctx, pool, { before: r.k.slice(0, 10) }) }));
    const DER = { pin: 'Pinnacle', exch: 'Avrupa borsası', iddaa: 'iddaa' };
    entry.sys = results.map(({ sys, res }) => [sys.id, res.status, res.pick ? `${res.pick.mk}|${res.pick.line ?? ''}|${res.pick.sel}` : null, res.n ?? null, res.reason || (ctx.derived && res.status !== 'na' && !q.avg ? `Piyasa ortalaması yok; ${DER[ctx.derived]} oranından payı çıkarılarak türetilen oranla çalıştı` : null)]);
    const sim = results.find((x) => x.sys.id === 'ornek-oab-olasilik')?.res;
    entry.simN = sim?.n ?? null;
    const cons = consensus(results);
    entry.flags = [];
    if (cons.groups[0]?.systems.length >= 2) {
      const g = cons.groups[0], pk = g.pick;
      const io = q.iddaa?.[`${pk.mk}|${pk.line ?? ''}|${pk.sel}`]?.[1];
      entry.flags.push(['sys', `${g.systems.length} sistem "${selName(pk.mk, pk.sel, pk.line)}" diyor: ${g.systems.map((s) => s.name).join(' + ')}.${io ? ` iddaa oranı ${String(io).replace('.', ',')}.` : ''} Not: bu sistemlerin hiçbiri geçmiş testte kâr etmedi; tek başına oynama sebebi değil.`]);
    }
    const bigDrops = mv.filter((x) => x.ch <= -0.08 && x.t1 - x.t0 >= 60 && (x.liq == null || x.liq >= 20));
    if (bigDrops.length) entry.flags.push(['drop', `${bigDrops[0].bk}: ${bigDrops[0].mk === '1x2' ? 'MS ' + bigDrops[0].sel : bigDrops[0].mk + ' ' + bigDrops[0].sel} ${bigDrops[0].from} → ${bigDrops[0].to}`]);
    const provDrops = new Set(mv.filter((x) => x.mk === '1x2' && x.ch <= -0.05).map((x) => `${x.sel}:${x.bk}`));
    for (const s of ['1', 'X', '2']) { const n = [...provDrops].filter((x) => x.startsWith(`${s}:`)).length; if (n >= 2) entry.flags.push(['multi', `MS ${s} oranı ${n} sağlayıcıda %5+ düştü`]); }
    const sd = srcDiff(q);
    entry.srcDiff = sd;
    if (sd && Math.abs(sd.d) >= 0.04) {
      // football-data dosyasındaki oranın gerçek zamanı bilinmez; yalnızca ilk/son çekim zamanımız bilinir
      const fdT = Object.entries(f.odds).filter(([k]) => k.startsWith('fd|Piyasa ortalaması|1x2')).map(([, v]) => v[v.length - 1][0])[0];
      const when = fdT ? `football-data ortalaması en son ${trDateTime(minToIso(fdT))} tarihinde dosyadan okundu, dosyadaki oranın gerçek zamanı bilinmiyor` : 'football-data oran zamanı bilinmiyor';
      entry.flags.push(['srcdiff', `Borsa (şimdi) ile piyasa ortalaması MS ${sd.sel} için ${(sd.d * 100).toFixed(1).replace('.', ',')} puan farklı. ${when}; fark zaman farkından kaynaklanabilir`]);
    }
    // Avrupa (borsa) – iddaa: aynı turda çekilen oranlar, marjsız olasılık farkı
    const td = trDiff(q);
    entry.trDiff = td;
    if (td && Math.abs(td.d) >= 0.05) entry.flags.push(['trdiff', `iddaa ile Avrupa borsası ${td.label} için ${(Math.abs(td.d) * 100).toFixed(1).replace('.', ',')} puan farklı: iddaa bu sonuca ${td.d > 0 ? 'daha YÜKSEK' : 'daha DÜŞÜK'} ihtimal veriyor (iddaa ${td.io.toFixed(2).replace('.', ',')}, borsa ${td.eo.toFixed(2).replace('.', ',')}). Aynı turda çekildi.`]);
    const xm = crossMarket(q);
    if (xm.length) entry.flags.push(['xmkt', xm[0]]);
    if (entry.simN >= 30 && sim?.dist?.n) {
      const D = sim.dist, pc = (x) => '%' + Math.round((x / D.n) * 100);
      entry.flags.push(['hist', `Oranları buna benzeyen ${D.n} eski maçta sonuç: ev sahibi kazandı ${pc(D.r[1])}, beraberlik ${pc(D.r.X)}, deplasman kazandı ${pc(D.r[2])}; 2,5 üst ${pc(D.ou.O)}, karşılıklı gol ${pc(D.kg.Y)}.`]);
    }
    index.push(entry);
    f.sys = entry.sys; f.flags = entry.flags; f.xm = xm; f.q = q;
    // Özet kartı için: benzer olasılıklı geçmiş maçların sonuç dağılımı (borsa olasılığı ±3 puan, yoksa ort. oran ±0,20)
    const simR = [results.find((x) => x.sys.id === 'ornek-oab-olasilik')?.res, results.find((x) => x.sys.id === 'dis-oab-benzer')?.res, results.find((x) => x.sys.id === 'ornek-iyms-olasilik')?.res].find((x) => x?.dist?.n >= 30);
    f.simD = simR ? { n: simR.dist.n, r: simR.dist.r, ou: simR.dist.ou, kg: simR.dist.kg, nHt: simR.dist.nHt, htft: simR.dist.htft, sc: Object.entries(simR.dist.scores).sort((a, b) => b[1] - a[1]).slice(0, 8), from: simR.dist.from, to: simR.dist.to, by: simR === results.find((x) => x.sys.id === 'ornek-oab-olasilik')?.res ? 'prob' : 'odds' } : null;

    // sinyal günlüğü: ilk işaret zamanı kaydedilir, sonradan değiştirilmez
    if (kick > NOW) {
      for (const { sys, res } of results) {
        if (res.status !== 'sig') continue;
        const sid = `${r.id}~${sys.id}`;
        const mon = month(r.k);
        const L = (sigLog[mon] ||= rd(`signals/${mon}.json`, {}));
        if (!L[sid]) {
          const srcO = sys.kind === 'similar' ? sys.spec.curSrc : sys.pickSrc || 'avg';
          const pk = `${res.pick.mk}|${res.pick.line ?? ''}|${res.pick.sel}`;
          const io = q.iddaa?.[pk]?.[1] ?? null;
          // iddaa oranı varsa o kaydedilir (oynanabilir oran); yoksa sistemin kendi kaynağı
          const po = io ?? q[srcO]?.[pk]?.[1] ?? null;
          L[sid] = { m: r.id, sys: sys.id, pick: res.pick, o: po, oSrc: io ? 'iddaa' : srcO, t: NOW_ISO, k: r.k, h: r.h, a: r.a, lg: r.lg, co: r.co, n: res.n ?? null };
        } else {
          L[sid].lastSig = NOW_ISO;
          const io = q.iddaa?.[`${res.pick.mk}|${res.pick.line ?? ''}|${res.pick.sel}`]?.[1];
          if (io && L[sid].oSrc !== 'iddaa') { L[sid].o = io; L[sid].oSrc = 'iddaa'; L[sid].oT = NOW_ISO; }
        }
      }
      // oran eşleştirme (kullanıcının sistemi): ±0,01 aynı oranlı eski maçların hepsinde çıkan sonuçlar
      try {
        const es = q.iddaa && iddPool.length ? eslesIddaa(iddPool, iddaaCur(q), undefined, { id: r.id, k: r.k }) : null;
        if (es) {
          for (const x of es.ag) { const k = `${x.mk}|${x.line ?? ''}|${x.sel}`; x.io = q.iddaa?.[k]?.[1] ?? null; x.ik = q.iddk?.[k]?.[1] ?? null; }
          entry.es = es; f.es = es;
          const mon = month(r.k);
          const L = (sigLog[mon] ||= rd(`signals/${mon}.json`, {}));
          for (const x of es.ag) {
            if (!x.io || es.n < 2) continue; // yalnız iddaa'da oynanabilen tercihler karneye girer
            const sid = `${r.id}~esles-iddaa~${x.mk}|${x.line ?? ''}|${x.sel}`;
            if (!L[sid]) L[sid] = { m: r.id, sys: 'esles-iddaa', pick: { mk: x.mk, line: x.line, sel: x.sel }, o: Math.max(x.io, x.ik || 0), oSrc: x.ik > x.io ? 'iddaa.com' : 'iddaa', n: es.n, t: NOW_ISO, k: r.k, h: r.h, a: r.a, lg: r.lg, co: r.co };
          }
        }
      } catch (e) { log('eşleştirme hatası', e.message); }
      // süzgeç önerisi: ilk görüldüğü andaki iddaa oranıyla kaydedilir, sonradan değiştirilmez
      const sz = oneri(q);
      entry.sz = sz ? { kind: sz.kind, mk: sz.mk, line: sz.line, sel: sz.sel, io: sz.io, nes: sz.nes, ik: sz.ik, p: sz.p, ev: sz.ev, src: sz.src } : null;
      if (sz) {
        const sysId = sz.kind === 'deger' ? 'suzgec' : 'suzgec-aday';
        const sid = `${r.id}~${sysId}`, mon = month(r.k);
        const L = (sigLog[mon] ||= rd(`signals/${mon}.json`, {}));
        if (!L[sid]) L[sid] = { m: r.id, sys: sysId, pick: { mk: sz.mk, line: sz.line === '' ? null : Number(sz.line), sel: sz.sel }, o: sz.io, oSrc: sz.where === 'iddaa.com' ? 'iddaa.com' : 'iddaa', oNes: sz.nes, p: Math.round(sz.p * 1000) / 1000, t: NOW_ISO, k: r.k, h: r.h, a: r.a, lg: r.lg, co: r.co };
        else L[sid].lastSig = NOW_ISO;
      }
    }
  }
  // biten maçların sinyallerini sonuçlandır (tahmin değişmez; yalnızca sonuç eklenir)
  const recCache = {}, recDirty = new Set();
  if (fetched.idr) {
    // arşive sonuçsuz düşmüş maçları iddaa sonuçlarıyla tamamla (son 6 gün)
    const res = iddaaRes();
    for (const mon of new Set([month(NOW_ISO), month(new Date(NOW - 6 * 864e5).toISOString())])) {
      const rec = (recCache[mon] ||= rd(`rec/${mon}.json`, []));
      for (const r of rec) {
        if (r.sc || Date.parse(r.k) < NOW - 6 * 864e5) continue;
        const x = iddaaResultFor(r, res);
        if (x?.state === 'ft') { r.sc = { ...x.sc, src: 'iddaa', t: NOW_ISO }; r.st = 'ft'; recDirty.add(mon); }
        if (r.lg?.startsWith('iddaa-') && r.lgName?.startsWith('iddaa lig kodu')) { const c = compName(fetched.idr.comps?.[r.lg.slice(6)]); if (c) { r.co = c.country; r.lgName = c.league; recDirty.add(mon); } }
      }
    }
  }
  const mons = new Set([...Object.keys(sigLog), month(new Date(NOW - 3 * 864e5).toISOString()), month(NOW_ISO)]);
  for (const mon of mons) {
    const L = (sigLog[mon] ||= rd(`signals/${mon}.json`, {}));
    for (const s of Object.values(L)) {
      if (s.out !== undefined) continue;
      let r = state.reg[s.m] || archive[month(s.k)]?.find((x) => x.id === s.m);
      if (!r) {
        // daha önce arşivlenmiş maç: arşivde sonuç yoksa iddaa sonuçlarından tamamla
        const rec = (recCache[month(s.k)] ||= rd(`rec/${month(s.k)}.json`, []));
        r = rec.find((x) => x.id === s.m);
        if (r && !r.sc && fetched.idr) { const x = iddaaResultFor(r, iddaaRes()); if (x?.state === 'ft') { r.sc = { ...x.sc, src: 'iddaa', t: NOW_ISO }; r.st = 'ft'; recDirty.add(month(s.k)); } }
      }
      if (r?.sc) { s.res = r.sc; s.out = settle(s.pick.mk, s.pick.sel, s.pick.line, r.sc); s.settledAt = NOW_ISO; }
    }
    wr(`signals/${mon}.json`, L);
  }
  for (const mon of recDirty) if (!archive[mon]) wr(`rec/${mon}.json`, recCache[mon]);
  for (const [mon, list] of Object.entries(archive)) {
    const prev = recCache[mon] || rd(`rec/${mon}.json`, []);
    const ids = new Set(list.map((x) => x.id));
    wr(`rec/${mon}.json`, [...prev.filter((x) => !ids.has(x.id)), ...list]);
  }
  const recIndex = fs.existsSync(path.join(DIR, 'rec')) ? fs.readdirSync(path.join(DIR, 'rec')).filter((x) => x.endsWith('.json')).map((x) => x.slice(0, 7)).sort() : [];
  const sigIndex = fs.existsSync(path.join(DIR, 'signals')) ? fs.readdirSync(path.join(DIR, 'signals')).filter((x) => x.endsWith('.json')).map((x) => x.slice(0, 7)).sort() : [];

  for (const [id, f] of matchFiles) if (state.reg[id]) wr(`m/${id}.json`, f);
  index.sort((a, b) => (a.k < b.k ? -1 : 1));
  // index.json telefonda hızlı açılsın diye inceltilir; ayrıntılar maçın kendi dosyasında (m/<id>.json)
  const slim = (e) => ({
    ...e,
    sys: (e.sys || []).map((x) => x.slice(0, 4)),
    mv: (e.mv || []).filter((x) => x.ch <= -0.05).map(({ bk, mk, sel, line, from, to, ch, t0, t1, liq }) => ({ bk, mk, sel, line, from, to, ch, t0, t1, liq })),
    es: e.es ? { n: e.es.n, lv: e.es.lv, tolTxt: e.es.tolTxt, src: e.es.src, pool: e.es.pool, ag: e.es.ag } : undefined,
  });
  wr('index.json', { t: NOW_ISO, matches: index.map(slim), rec: recIndex, signals: sigIndex });

  // kapsam tablosu
  const cov = rd('coverage.json', { leagues: {} }).leagues;
  for (const e of index) {
    const c = (cov[e.lg] ||= { slug: e.lg, country: e.co, league: e.lgName, src: {} });
    c.country = e.co; c.league = e.lgName;
    for (const s of e.srcs) {
      const x = (c.src[s] ||= {});
      x.lastSeen = NOW_ISO;
    }
  }
  // bu turdaki sayımlar
  for (const c of Object.values(cov)) for (const x of Object.values(c.src)) { x.m = 0; x.o = 0; }
  for (const e of index) {
    if (Date.parse(e.k) < NOW - 3 * 36e5) continue;
    for (const s of e.srcs) {
      const x = cov[e.lg].src[s];
      x.m++;
      const f = matchFiles.get(e.id);
      const n = f ? Object.keys(f.odds).filter((k) => k.startsWith(`${s}|`)).length : 0;
      x.o += n;
      if (n) x.lastOdds = NOW_ISO;
    }
  }
  for (const f of files) {
    const c = (cov[f.slug] ||= { slug: f.slug, country: f.country, league: f.league, src: {} });
    if (!c.country) c.country = f.country;
    c.hist = {
      code: f.code, kind: f.kind, n: f.rows.length, seasons: f.seasonsOk, updated: f.updated,
      ht: f.rows.some((r) => r[HI.hh] != null), stats: f.rows.some((r) => r[HI.hc] != null),
      odds: { avg: f.rows.some((r) => r[HI.a1] != null || r[HI.ac1] != null), pre: f.rows.some((r) => r[HI.a1] != null), close: f.rows.some((r) => r[HI.ac1] != null || r[HI.pc1] != null), pin: f.rows.some((r) => r[HI.p1] != null || r[HI.pc1] != null), ou: f.rows.some((r) => r[HI.ao] != null), ah: f.rows.some((r) => r[HI.ahl] != null), exch: f.rows.some((r) => r[HI.e1] != null || r[HI.ec1] != null) },
      from: f.rows[0]?.[1], to: f.rows[f.rows.length - 1]?.[1],
    };
  }
  wr('coverage.json', { t: NOW_ISO, leagues: cov });

  // kaynak -> piyasa tablosu (gerçekten gözlenen)
  const seenMk = rd('markets.json', { mk: {} });
  const cnt = {};
  for (const [s, arr] of [['sm', fetched.sm?.odds], ['mb', fetched.mb?.odds], ['fd', fetched.fd && !fetched.fd.cached ? fetched.fd.events.flatMap((e) => e.odds) : null]]) {
    for (const o of arr || []) { const k = o.mk.startsWith('x:') ? 'x:' : o.mk; ((cnt[k] ||= {})[s] ||= { n: 0, live: 0, lines: new Set() }); cnt[k][s].n++; if (o.live) cnt[k][s].live++; if (o.line != null) cnt[k][s].lines.add(o.line); }
  }
  for (const [k, v] of Object.entries(cnt)) for (const [s, x] of Object.entries(v)) {
    seenMk.mk[k] ||= {};
    seenMk.mk[k][s] = { n: x.n, live: x.live, lines: [...x.lines].sort((a, b) => a - b).slice(0, 40), last: NOW_ISO };
  }
  seenMk.t = NOW_ISO;
  wr('markets.json', seenMk);

  // durum
  status.lastRun = NOW_ISO;
  status.history = { files: files.length, matches: files.reduce((a, f) => a + f.rows.length, 0), leagues: files.map((f) => f.code) };
  status.counts = { matches: index.length, upcoming: index.filter((x) => x.st === 'upcoming').length, live: index.filter((x) => x.st === 'live').length, ft: index.filter((x) => x.st === 'ft').length, leagues: new Set(index.map((x) => x.lg)).size, countries: new Set(index.map((x) => x.co)).size, series: [...matchFiles.values()].reduce((a, f) => a + Object.keys(f.odds).length, 0) };
  status.uncertain = state.uncertain.slice(0, 30);
  status.runs = [{ t: NOW_ISO, dur: Math.round((Date.now() - NOW) / 1000), mb: src('mb').state, sm: src('sm').state, fd: src('fd').state, matches: index.length }, ...(status.runs || [])].slice(0, 50);
  wr('status.json', status);

  const sc = state.smContracts; delete state.smContracts;
  wr('state/state.json', state);
  wr('state/sm_contracts.json', sc);
  log(`Bitti: ${index.length} maç, ${status.counts.leagues} lig, ${status.counts.series} oran serisi, ${Math.round((Date.now() - NOW) / 1000)} sn`);
}

main().catch((e) => { console.error(e); process.exit(1); });
