// Benzer maç arama, geçmişe dönük test ve sistemlerin ortak görüşü.
// Sızıntı kuralı: bir maç için yalnızca o maçtan ÖNCEKİ tarihli maçlar kullanılır; kapanış oranı yalnızca
// karar anı "son kayıt/kapanış" olarak tanımlanmış sistemlerde kullanılır.

import { HI, histCtx, runRule, decisionTime, evalExpr } from './systems.js';
import { fairProbs } from './odds.js';
import { settle, profit, selKey } from './markets.js';
import { teamSimilarity, normTeam, teamCategory } from './teams.js';

/** Geçmiş havuzu: { rows: [[...], ...], lg: [lig kodu, ...] } */
export function makePool(files) {
  const rows = [], lg = [];
  for (const f of files) for (const r of f.rows) { rows.push(r); lg.push(f.code); }
  const order = rows.map((_, i) => i).sort((a, b) => (rows[a][HI.d] < rows[b][HI.d] ? -1 : rows[a][HI.d] > rows[b][HI.d] ? 1 : 0));
  return { rows: order.map((i) => rows[i]), lg: order.map((i) => lg[i]), cache: new Map() };
}

const PRE = { avg: ['a', 'ac'], b365: ['b', 'bc'], pin: ['p', 'pc'], exch: ['e', 'ec'] };

function rowVec(r, src, when, mode) {
  const p = PRE[src][when === 'close' ? 1 : 0];
  const o = [r[HI[`${p}1`]], r[HI[`${p}x`]], r[HI[`${p}2`]]];
  if (o.some((x) => !(x > 1))) return null;
  return mode === 'prob' ? fairProbs(o) : o;
}

function sortedIndex(pool, src, when, mode) {
  const key = `${src}|${when}|${mode}`;
  if (pool.cache.has(key)) return pool.cache.get(key);
  const items = [];
  pool.rows.forEach((r, i) => { const v = rowVec(r, src, when, mode); if (v) items.push([v[0], v[1], v[2], i]); });
  items.sort((a, b) => a[0] - b[0]);
  const idx = { items, v0: Float64Array.from(items.map((x) => x[0])) };
  pool.cache.set(key, idx);
  return idx;
}

function lowerBound(arr, x) { let lo = 0, hi = arr.length; while (lo < hi) { const m = (lo + hi) >> 1; if (arr[m] < x) lo = m + 1; else hi = m; } return lo; }

/** Hedef vektöre benzer geçmiş maçların indeksleri. opt: { before: 'YYYY-MM-DD', league, homeTeam } */
export function findSimilar(pool, vec, spec, opt = {}) {
  const idx = sortedIndex(pool, spec.histSrc, spec.histWhen, spec.mode);
  const tol = spec.tol;
  const out = [];
  for (let i = lowerBound(idx.v0, vec[0] - tol - 1e-9); i < idx.items.length && idx.items[i][0] <= vec[0] + tol + 1e-9; i++) {
    const it = idx.items[i];
    if (Math.abs(it[1] - vec[1]) > tol + 1e-9 || Math.abs(it[2] - vec[2]) > tol + 1e-9) continue;
    const r = pool.rows[it[3]];
    if (opt.before && r[HI.d] >= opt.before) continue;
    if (opt.league && pool.lg[it[3]] !== opt.league) continue;
    if (opt.homeTeam && teamSimilarity(r[HI.h], opt.homeTeam) < 0.85) continue;
    if (opt.awayTeam && teamSimilarity(r[HI.a], opt.awayTeam) < 0.85) continue;
    out.push(it[3]);
  }
  return out;
}

/** Sonuç dağılımı */
export function distribution(pool, ids) {
  const d = { n: ids.length, r: { 1: 0, X: 0, 2: 0 }, ou: { O: 0, U: 0 }, kg: { Y: 0, N: 0 }, nHt: 0, htft: {}, scores: {}, leagues: {}, from: null, to: null, nCorner: 0, cornersAvg: null };
  let cs = 0;
  for (const i of ids) {
    const r = pool.rows[i];
    const fh = r[HI.fh], fa = r[HI.fa];
    d.r[fh > fa ? '1' : fh === fa ? 'X' : '2']++;
    d.ou[fh + fa > 2.5 ? 'O' : 'U']++;
    d.kg[fh > 0 && fa > 0 ? 'Y' : 'N']++;
    const sc = `${fh}-${fa}`; d.scores[sc] = (d.scores[sc] || 0) + 1;
    if (r[HI.hh] != null) {
      d.nHt++;
      const k = `${r[HI.hh] > r[HI.ha] ? '1' : r[HI.hh] === r[HI.ha] ? 'X' : '2'}/${fh > fa ? '1' : fh === fa ? 'X' : '2'}`;
      d.htft[k] = (d.htft[k] || 0) + 1;
    }
    if (r[HI.hc] != null) { d.nCorner++; cs += r[HI.hc] + r[HI.ac]; }
    d.leagues[pool.lg[i]] = (d.leagues[pool.lg[i]] || 0) + 1;
    if (!d.from || r[HI.d] < d.from) d.from = r[HI.d];
    if (!d.to || r[HI.d] > d.to) d.to = r[HI.d];
  }
  if (d.nCorner) d.cornersAvg = cs / d.nCorner;
  d.topScores = Object.entries(d.scores).sort((a, b) => b[1] - a[1]).slice(0, 6);
  return d;
}

const HTFT = ['1/1', '1/X', '1/2', 'X/1', 'X/X', 'X/2', '2/1', '2/X', '2/2'];
const P = (x) => `%${Math.round(x * 100)}`;

/**
 * İY/MS uyarlaması: ev sahibinin evinde + deplasman takımının deplasmanda, MS oranları benzer geçmiş maçlarının
 * 9 İY/MS sonucu dağılımı; aynı oranlı TÜM maçların dağılımıyla karşılaştırılır (takım eğilimi).
 */
/** Takım adına göre geçmiş satırları (ev / deplasman), önbellekli */
function teamRows(pool, name, side) {
  let T = pool.cache.get('teams');
  if (!T) {
    T = { h: new Map(), a: new Map(), names: new Set(), look: new Map() };
    pool.rows.forEach((r, i) => {
      for (const [sd, col] of [['h', HI.h], ['a', HI.a]]) { const k = normTeam(r[col]); T.names.add(k); (T[sd].get(k) || T[sd].set(k, []).get(k)).push(i); }
    });
    pool.cache.set('teams', T);
  }
  let keys = T.look.get(name);
  if (!keys) {
    const k = normTeam(name);
    keys = T.names.has(k) ? [k] : [...T.names].filter((x) => teamSimilarity(x, name) >= 0.85);
    T.look.set(name, keys);
  }
  return keys.flatMap((k) => T[side].get(k) || []);
}

function teamSimilar(pool, vec, sp, name, side, before) {
  const out = [];
  for (const i of teamRows(pool, name, side)) {
    const r = pool.rows[i];
    if (before && r[HI.d] >= before) continue;
    const c = histCtx(r, pool.lg[i]);
    const o = ['1', 'X', '2'].map((s) => c.odd(sp.histSrc, '1x2', null, s, sp.histWhen));
    if (o.some((x) => !(x > 1))) continue;
    if (o.every((x, j) => Math.abs(x - vec[j]) <= sp.teamTol + 1e-9)) out.push(i);
  }
  return out;
}

function runHtft(sys, ctx, pool, opt, vec, o, when) {
  const sp = sys.spec, before = opt.before || ctx.date;
  const gen = findSimilar(pool, vec, sp, { before });
  if (ctx.kind === 'live' && (teamCategory(ctx.home) !== 'M' || teamCategory(ctx.away) !== 'M' || ctx.match?.cat && ctx.match.cat !== 'M')) return { status: 'na', reason: 'Geçmiş veride yalnızca erkek A takımları var (kadın, genç ve B takımları yok)' };
  const tH = teamSimilar(pool, vec, sp, ctx.home, 'h', before);
  const tA = teamSimilar(pool, vec, sp, ctx.away, 'a', before);
  const team = [...new Set([...tH, ...tA])];
  const dT = distribution(pool, team), dG = distribution(pool, gen);
  const base = { dist: dT, n: dT.nHt, when };
  if (!tH.length && !tA.length) return { status: 'na', reason: 'Takımların geçmiş verisi bulunamadı veya adı eşleşmedi', ...base };
  const sh = (d, k) => (d.nHt ? (d.htft[k] || 0) / d.nHt : 0);
  const txt = (d) => HTFT.map((k) => [k, sh(d, k)]).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, v]) => `${k} ${P(v)}`).join(', ');
  const info = `Takımların benzer oranlı ${dT.nHt} maçı (ev sahibi evinde ${tH.length}, deplasman takımı deplasmanda ${tA.length}): ${txt(dT)}. Aynı oranlı tüm ${dG.nHt} maç: ${txt(dG)}.`;
  if (dT.nHt < sp.minN) return { status: 'none', reason: `Benzer oranlı takım maçı yetersiz (${dT.nHt} < ${sp.minN}). ${dT.nHt ? info : ''}`, ...base };
  const edges = HTFT.map((k) => sh(dT, k) - sh(dG, k));
  let bi = 0; edges.forEach((e, i) => { if (e > edges[bi]) bi = i; });
  if (edges[bi] < sp.minEdge || sh(dT, HTFT[bi]) < sp.minShare) return { status: 'none', reason: `Takımların İY/MS dağılımı genel dağılımdan belirgin farklı değil. ${info}`, ...base };
  return { status: 'sig', pick: { mk: 'htft', sel: HTFT[bi], line: null }, reason: `${HTFT[bi]}: takımlarda ${P(sh(dT, HTFT[bi]))}, genelde ${P(sh(dG, HTFT[bi]))}. ${info}`, ...base, edges };
}

/** MS adil olasılıklarına göre kova (ev %, deplasman %); her kovada tarih sıralı İY/MS ve skor kayıtları */
function htftBuckets(pool, sp) {
  const key = `htftB|${sp.histSrc}|${sp.histWhen}|${sp.w}`;
  if (pool.cache.has(key)) return pool.cache.get(key);
  const B = new Map();
  pool.rows.forEach((r, i) => {
    if (r[HI.hh] == null) return;
    const c = histCtx(r, pool.lg[i]);
    const p = fairProbs(['1', 'X', '2'].map((x) => c.odd(sp.histSrc, '1x2', null, x, sp.histWhen)));
    if (!p) return;
    const k = `${Math.round(p[0] / sp.w)}|${Math.round(p[2] / sp.w)}`;
    (B.get(k) || B.set(k, []).get(k)).push([r[HI.d], `${res3(r[HI.hh], r[HI.ha])}/${res3(r[HI.fh], r[HI.fa])}`, `${r[HI.fh]}-${r[HI.fa]}`]);
  });
  for (const v of B.values()) v.sort((a, b) => (a[0] < b[0] ? -1 : 1));
  pool.cache.set(key, B);
  return B;
}
const res3 = (a, b) => (a > b ? '1' : a === b ? 'X' : '2');

/**
 * İY/MS olasılık modeli: MS adil olasılıkları aynı kovadaki (±%1,5) geçmiş maçların 9 İY/MS ve skor dağılımı.
 * En olası İY/MS'in payı eşiği geçerse işaret. Sızıntı yok: yalnızca hedef tarihten önceki maçlar sayılır.
 */
function runHtftModel(sys, ctx, pool, opt, p, when) {
  const sp = sys.spec, before = opt.before || ctx.date;
  if (!p) return { status: 'na', reason: 'MS oranı yok' };
  const B = htftBuckets(pool, sp);
  const list = B.get(`${Math.round(p[0] / sp.w)}|${Math.round(p[2] / sp.w)}`) || [];
  const h = {}, sc = {};
  let n = 0, from = null, to = null;
  const dist = { n: 0, nHt: 0, r: { 1: 0, X: 0, 2: 0 }, ou: { O: 0, U: 0 }, kg: { Y: 0, N: 0 }, htft: h, scores: sc };
  for (const [d, hf, s] of list) {
    if (before && d >= before) break;
    n++; h[hf] = (h[hf] || 0) + 1; sc[s] = (sc[s] || 0) + 1;
    const [a, b] = s.split('-').map(Number);
    dist.r[hf.slice(2)]++; dist.ou[a + b > 2.5 ? 'O' : 'U']++; dist.kg[a > 0 && b > 0 ? 'Y' : 'N']++;
    if (!from) from = d; to = d;
  }
  Object.assign(dist, { n, nHt: n, from, to });
  if (n < sp.minN) return { status: 'none', reason: `Bu oranlarda yeterli geçmiş maç yok (${n} < ${sp.minN})`, n, dist };
  const top = Object.entries(h).sort((a, b) => b[1] - a[1]);
  const tops = Object.entries(sc).sort((a, b) => b[1] - a[1]).slice(0, 3);
  const P = (x) => `%${Math.round((x / n) * 100)}`;
  const alt = top.find(([k]) => k !== '1/1' && k !== '2/2');
  const aio = alt && ctx.kind === 'live' ? ctx.odd('iddaa', 'htft', null, alt[0], 'close') : null;
  const altTxt = alt ? ` 1/1–2/2 dışında en olası: ${alt[0]} ${P(alt[1])} (adil ${(n / alt[1]).toFixed(2).replace('.', ',')}${aio ? `, iddaa ${String(aio).replace('.', ',')} → ${aio * alt[1] / n >= 1 ? 'DEĞERLİ' : 'değersiz'}` : ''}).` : '';
  const info = `Oranları buna benzeyen ${n} eski maçta İY/MS: ${top.slice(0, 4).map(([k, v]) => `${k} ${P(v)}`).join(', ')}.${altTxt} En sık skorlar: ${tops.map(([k, v]) => `${k} ${P(v)}`).join(', ')}.`;
  const share = top[0][1] / n;
  const io = ctx.kind === 'live' ? ctx.odd('iddaa', 'htft', null, top[0][0], 'close') : null;
  const val = io ? ` iddaa ${String(io).replace('.', ',')} · adil ${(1 / share).toFixed(2).replace('.', ',')} → ${io * share >= 1 ? 'DEĞERLİ' : `değersiz (${Math.round((io * share - 1) * 100)}%)`}.` : '';
  if (share < sp.minShare) return { status: 'none', reason: `En olası İY/MS ${top[0][0]} yalnızca ${P(top[0][1])}; eşik %${Math.round(sp.minShare * 100)}. ${info}`, n, dist };
  return { status: 'sig', pick: { mk: 'htft', sel: top[0][0], line: null }, n, dist, reason: `${top[0][0]} tahmini tutma ${P(top[0][1])}.${val} ${info}`, when };
}

/** Benzerlik sistemi: hedef bağlamı (canlı veya geçmiş) için işaret üretir */
export function runSimilar(sys, ctx, pool, opt = {}) {
  const sp = sys.spec;
  const src = ctx.kind === 'hist' ? sp.histSrc : sp.curSrc;
  const when = ctx.kind === 'hist' ? sp.histWhen : sp.curWhen || 'close';
  const o = ['1', 'X', '2'].map((s) => ctx.odd(src, '1x2', null, s, when));
  if (o.some((x) => !(x > 1))) return { status: 'na', reason: `${src === 'avg' ? 'Piyasa ortalaması' : 'Borsa'} MS oranı yok` };
  const vec = sp.mode === 'prob' ? fairProbs(o) : o;
  if (sp.target === 'htft') return runHtft(sys, ctx, pool, opt, vec, o, when);
  if (sp.target === 'htftmodel') return runHtftModel(sys, ctx, pool, opt, fairProbs(o), when);
  let homeTeam = null;
  if (sp.sameTeam) homeTeam = ctx.home;
  if (sp.sameTeam && ctx.kind === 'live' && (teamCategory(ctx.home) !== 'M' || ctx.match?.cat && ctx.match.cat !== 'M')) return { status: 'na', reason: 'Geçmiş veride yalnızca erkek A takımları var (kadın, genç ve B takımları yok)' };
  const ids = findSimilar(pool, vec, sp, { before: opt.before || ctx.date, league: sp.sameTeam ? opt.league : null, homeTeam });
  const dist = distribution(pool, ids);
  if (sp.sameTeam && !ids.length) return { status: 'na', reason: 'Takımın geçmiş verisi bulunamadı veya adı eşleşmedi', dist, n: 0 };
  if (ids.length < sp.minN) return { status: 'none', reason: `Benzer maç sayısı yetersiz (${ids.length} < ${sp.minN})`, dist, n: ids.length };
  const imp = sp.mode === 'prob' ? vec : o.map((x) => 1 / x);
  const sels = ['1', 'X', '2'];
  const edges = sels.map((s, i) => dist.r[s] / ids.length - imp[i]);
  let bi = 0; edges.forEach((e, i) => { if (e > edges[bi]) bi = i; });
  const share = dist.r[sels[bi]] / ids.length;
  if (edges[bi] < sp.minEdge || (sp.minShare && share < sp.minShare)) return { status: 'none', reason: 'Geçmiş dağılım oranların ima ettiğinden belirgin farklı değil', dist, n: ids.length, edges };
  return { status: 'sig', pick: { mk: '1x2', sel: sels[bi], line: null }, dist, n: ids.length, edges, when };
}

/** Herhangi bir sistemi bir bağlamda çalıştırır */
export function runSystem(sys, ctx, pool, opt) {
  if (sys.kind === 'blocked') return { status: 'na', reason: sys.blocked };
  if (sys.kind === 'similar') return pool ? runSimilar(sys, ctx, pool, opt) : { status: 'na', reason: 'Geçmiş veri yüklenmedi' };
  return runRule(sys, ctx);
}

// --------------- Geçmişe dönük test ---------------
export const MULTI_TEST_NOTE = 'Çok sayıda sistem ve eşik denendiğinde bazıları yalnızca şans eseri iyi görünür. Geliştirme döneminde iyi olan bir kuralın ayrılmış test döneminde de tutarlı olup olmadığına bakın; küçük örneklemlerdeki yüzdeler güvenilir değildir.';

function summarize(list) {
  const s = { n: list.length, w: 0, l: 0, v: 0, hw: 0, withOdds: 0, stake: 0, pl: 0, oddsSum: 0 };
  for (const x of list) {
    if (x.out == null) { s.v++; continue; }
    if (x.out.v === 1) s.v++; else if (x.out.w === 1) s.w++; else if (x.out.w > 0 || x.out.v > 0) s.hw++; else s.l++;
    if (x.o) { s.withOdds++; s.stake++; s.pl += profit(x.o, x.out); s.oddsSum += x.o; }
  }
  const settled = s.w + s.l + s.hw;
  s.hit = settled ? (s.w + s.hw * 0.5) / settled : null;
  s.roi = s.stake && s.withOdds === settled ? s.pl / s.stake : null; // tüm işaretlerde gerçek oran yoksa getiri hesaplanmaz
  s.avgOdds = s.withOdds ? s.oddsSum / s.withOdds : null;
  s.impliedHit = s.avgOdds ? 1 / s.avgOdds : null;
  return s;
}

/**
 * opt: { from, to, leagues:Set|null, maxTargets, split: 0.7 }
 * Dönen: { signals:[...], dev, test, all, splitDate, na, scanned }
 */
export function backtest(sys, pool, opt = {}) {
  const leagues = opt.leagues && opt.leagues.size ? opt.leagues : null;
  let idxs = [];
  for (let i = 0; i < pool.rows.length; i++) {
    const r = pool.rows[i];
    if (opt.from && r[HI.d] < opt.from) continue;
    if (opt.to && r[HI.d] > opt.to) continue;
    if (leagues && !leagues.has(pool.lg[i])) continue;
    idxs.push(i);
  }
  if (sys.kind === 'similar' && opt.maxTargets && idxs.length > opt.maxTargets) idxs = idxs.slice(-opt.maxTargets);
  const signals = []; let na = 0;
  const when = sys.kind === 'rule' ? decisionTime(sys) : sys.spec?.histWhen;
  for (const i of idxs) {
    const r = pool.rows[i];
    const ctx = histCtx(r, pool.lg[i]);
    const res = sys.kind === 'similar' ? runSimilar(sys, ctx, pool, { before: r[HI.d], league: pool.lg[i] }) : runRule(sys, ctx);
    if (res.status === 'na') { na++; continue; }
    if (res.status !== 'sig') continue;
    const p = res.pick;
    const oSrc = sys.kind === 'similar' ? sys.spec.histSrc : sys.pickSrc || sys.src || 'avg';
    const o = ctx.odd(oSrc, p.mk, p.line, p.sel, when);
    signals.push({ d: r[HI.d], lg: pool.lg[i], h: r[HI.h], a: r[HI.a], pick: p, o, out: settle(p.mk, p.sel, p.line, ctx.result), sc: `${r[HI.fh]}-${r[HI.fa]}` });
  }
  const splitAt = Math.floor(idxs.length * (opt.split ?? 0.7));
  const splitDate = idxs.length ? pool.rows[idxs[Math.min(splitAt, idxs.length - 1)]][HI.d] : null;
  const dev = signals.filter((s) => s.d < splitDate), test = signals.filter((s) => s.d >= splitDate);
  return { signals, all: summarize(signals), dev: summarize(dev), test: summarize(test), splitDate, na, scanned: idxs.length, when, from: idxs.length ? pool.rows[idxs[0]][HI.d] : null, to: idxs.length ? pool.rows[idxs[idxs.length - 1]][HI.d] : null };
}

// --------------- Ortak görüş ---------------
/** results: [{ sys, res }] -> gruplanmış görünüm */
export function consensus(results) {
  const groups = {};
  const na = [], none = [];
  for (const { sys, res } of results) {
    if (res.status === 'sig') {
      const k = selKey(res.pick.mk, res.pick.sel, res.pick.line);
      (groups[k] ||= { pick: res.pick, systems: [] }).systems.push(sys);
    } else if (res.status === 'na') na.push({ sys, reason: res.reason });
    else none.push({ sys, reason: res.reason });
  }
  const list = Object.values(groups).sort((a, b) => b.systems.length - a.systems.length);
  for (const g of list) {
    const fam = {};
    for (const s of g.systems) { const f = s.family || (s.kind === 'similar' ? 'benzerlik-ms' : 'diger'); (fam[f] ||= []).push(s.name); }
    g.correlated = Object.values(fam).filter((x) => x.length > 1);
  }
  return { groups: list, na, none, ran: results.length - na.length };
}

export { evalExpr };
