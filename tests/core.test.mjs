import test from 'node:test';
import assert from 'node:assert/strict';
import { settle, profit } from '../shared/markets.js';
import { teamSimilarity, teamCategory, matchScore } from '../shared/teams.js';
import { fairProbs, margin, oddsChange } from '../shared/odds.js';
import { normSmarkets } from '../collector/smarkets.mjs';
import { normMatchbook } from '../collector/matchbook.mjs';
import { zonedToUtc, parseCsv } from '../shared/util.js';
import { BUILTIN, HF, histCtx, runRule, liveCtx } from '../shared/systems.js';
import { makePool, backtest, findSimilar } from '../shared/analysis.js';

const R = (fh, fa, hh, ha) => ({ fh, fa, hh, ha });

test('MS, İY/MS, çifte şans, KG, alt/üst sonuçlandırma', () => {
  assert.equal(settle('1x2', '1', null, R(2, 1, 0, 1)).w, 1);
  assert.equal(settle('htft', '2/1', null, R(2, 1, 0, 1)).w, 1);
  assert.equal(settle('htft', '1/1', null, R(2, 1, 0, 1)).w, 0);
  assert.equal(settle('dc', 'X2', null, R(1, 1)).w, 1);
  assert.equal(settle('btts', 'Y', null, R(2, 1)).w, 1);
  assert.equal(settle('ou', 'O', 2.5, R(2, 1)).w, 1);
  assert.equal(settle('ou', 'U', 3, R(2, 1)).v, 1); // tam çizgide iade
  assert.equal(settle('2h1x2', '1', null, R(2, 1, 0, 1)).w, 1); // 2. yarı 2-0
  assert.equal(settle('hsh', '2H', null, R(2, 1, 0, 1)).w, 1);
  assert.equal(settle('ht1x2', '1', null, R(2, 1)), null); // İY skoru yoksa sonuçlandırılamaz
  assert.equal(settle('p_anytime', 'X', null, R(2, 1)), null);
});

test('Asya handikap çeyrek çizgileri', () => {
  // ev -0.25, beraberlik: yarım kayıp yarım iade
  assert.deepEqual(settle('ah', '1', -0.25, R(1, 1)), { w: 0, v: 0.5 });
  // ev -0.75, 1 farkla galibiyet: yarım kazanç yarım iade
  assert.deepEqual(settle('ah', '1', -0.75, R(2, 1)), { w: 0.5, v: 0.5 });
  assert.equal(settle('ah', '2', -0.5, R(1, 1)).w, 1);
  assert.equal(Math.round(profit(2, { w: 0.5, v: 0.5 }) * 100) / 100, 0.5);
  assert.equal(profit(2, { w: 0, v: 0 }), -1);
});

test('oran yardımcıları', () => {
  assert.equal(Math.round(oddsChange(2.4, 1.95) * 10000) / 10000, -0.1875);
  const m = margin([2, 3.5, 4]);
  assert.ok(m > 0.03 && m < 0.04);
  const p = fairProbs([2, 3.5, 4]);
  assert.equal(Math.round(p.reduce((a, b) => a + b, 0) * 1e9), 1e9);
  assert.equal(margin([2, null, 4]), null);
});

test('takım eşleştirme ve kategori', () => {
  assert.ok(teamSimilarity('1. FSV Mainz 05', 'Mainz') >= 0.9);
  assert.ok(teamSimilarity('Man City', 'Manchester City') >= 0.9);
  assert.ok(teamSimilarity('Sheffield Weds', 'Sheffield United') < 0.5);
  assert.ok(teamSimilarity('Real Madrid', 'Atletico Madrid') < 0.5);
  assert.equal(teamCategory('West Ham United (W)'), 'W');
  assert.equal(teamCategory('Chelsea U21'), 'Y');
  assert.equal(teamCategory('Barcelona B'), 'R');
  // kadın ve erkek takımı asla eşleşmez
  assert.equal(matchScore({ kickoff: '2026-12-14T15:00:00Z', home: 'Arsenal', away: 'Chelsea', cat: 'M' }, { kickoff: '2026-12-14T15:00:00Z', home: 'Arsenal Women', away: 'Chelsea Women', cat: 'W' }), 0);
  assert.equal(matchScore({ kickoff: '2026-12-14T15:00:00Z', home: 'Arsenal', away: 'Chelsea' }, { kickoff: '2026-12-14T19:00:00Z', home: 'Arsenal', away: 'Chelsea' }), 0);
});

test('Smarkets piyasa standartlaştırma', () => {
  const m = (name, param) => ({ name: 'x', market_type: { name, param } });
  assert.deepEqual(normSmarkets(m('WINNER_3_WAY'), { name: 'Draw', contract_type: { name: 'DRAW' } }), { mk: '1x2', line: null, sel: 'X' });
  assert.deepEqual(normSmarkets(m('OVER_UNDER', '3.5'), { name: 'Over 3.5 goals', contract_type: { name: 'OVER' } }), { mk: 'ou', line: 3.5, sel: 'O' });
  assert.deepEqual(normSmarkets(m('HALF_FULL'), { name: 'x', contract_type: { name: 'DRAW_AWAY' } }), { mk: 'htft', line: null, sel: 'X/2' });
  assert.deepEqual(normSmarkets(m('ASIAN_HANDICAP', '-1.5'), { name: 'x', contract_type: { name: 'AWAY' } }), { mk: 'ah', line: -1.5, sel: '2' });
  assert.deepEqual(normSmarkets(m('WINNER_AND_OVER', '2.5'), { name: 'x', contract_type: { name: 'HOME_UNDER' } }), { mk: '1x2ou', line: 2.5, sel: '1U' });
  assert.deepEqual(normSmarkets(m('EXACT_GOALS'), { name: '6 or more goals', contract_type: { name: 'EXACT_GOALS' } }), { mk: 'exg', line: null, sel: '6+' });
  assert.equal(normSmarkets(m('SOMETHING_NEW'), { name: 'a', contract_type: { name: 'A' } }).mk.startsWith('x:'), true);
});

test('Matchbook piyasa standartlaştırma (çeyrek handikap, İY/MS)', () => {
  const H = 'Hoffenheim', A = 'FC Bayern München';
  assert.deepEqual(normMatchbook({ name: 'Handicap', 'asian-handicap': '+1.5/2.0' }, { name: '1899 Hoffenheim (+1.5/2.0)' }, H, A), { mk: 'ah', line: 1.75, sel: '1' });
  assert.deepEqual(normMatchbook({ name: 'Handicap', 'asian-handicap': '+1.5/2.0' }, { name: 'FC Bayern München (-1.5/2.0)' }, H, A), { mk: 'ah', line: 1.75, sel: '2' });
  assert.deepEqual(normMatchbook({ name: 'Handicap', handicap: -0.5 }, { name: 'FC Bayern München +0.5', handicap: 0.5 }, H, A), { mk: 'ah', line: -0.5, sel: '2' });
  assert.deepEqual(normMatchbook({ name: 'Half Time/Full Time' }, { name: 'DRAW/FC BAYERN MÜNCHEN' }, H, A), { mk: 'htft', line: null, sel: 'X/2' });
  assert.deepEqual(normMatchbook({ name: 'Total', handicap: 2.5 }, { name: 'UNDER 2.5', handicap: 2.5 }, H, A), { mk: 'ou', line: 2.5, sel: 'U' });
});

test('saat dilimi: İngiltere saati -> UTC (kış ve yaz)', () => {
  assert.equal(zonedToUtc('2026-12-14', '20:00', 'Europe/London'), '2026-12-14T20:00:00.000Z');
  assert.equal(zonedToUtc('2026-08-14', '20:00', 'Europe/London'), '2026-08-14T19:00:00.000Z');
  assert.equal(parseCsv('a,b\n1,"x,y"\n')[0].b, 'x,y');
});

function fakeRow(d, a1, ax, a2, fh, fa) {
  const r = new Array(HF.length).fill(null);
  const I = Object.fromEntries(HF.map((f, i) => [f, i]));
  Object.assign(r, { [I.s]: '2526', [I.d]: d, [I.h]: 'H', [I.a]: 'A', [I.fh]: fh, [I.fa]: fa, [I.a1]: a1, [I.ax]: ax, [I.a2]: a2, [I.ac1]: a1, [I.acx]: ax, [I.ac2]: a2 });
  return r;
}

test('geçmiş test: kural sistemi ve sızıntısız benzerlik', () => {
  const rows = [];
  for (let i = 0; i < 60; i++) rows.push(fakeRow(`2025-01-${String((i % 28) + 1).padStart(2, '0')}`, 1.5, 4, 6, i % 3 ? 1 : 0, 0));
  const pool = makePool([{ code: 'T', rows }]);
  const sys = BUILTIN.find((s) => s.id === 'ornek-ev-favori');
  const bt = backtest(sys, pool, {});
  assert.equal(bt.all.n, 60);
  assert.equal(bt.all.w, 40);
  assert.ok(bt.all.roi != null);
  // benzerlik: hedef tarihten sonraki maçlar kullanılmaz
  const ids = findSimilar(pool, [1.5, 4, 6], { mode: 'odds', tol: 0.2, histSrc: 'avg', histWhen: 'close' }, { before: '2025-01-02' });
  assert.ok(ids.every((i) => pool.rows[i][HF.indexOf('d')] < '2025-01-02'));
});

test('kural motoru: eksik veri ve canlı bağlam', () => {
  const sys = BUILTIN.find((s) => s.id === 'ornek-dengeli-x');
  const ctx = liveCtx({ q: { avg: { '1x2||1': [2.6, 2.5], '1x2||X': [3.2, 3.3], '1x2||2': [2.7, 2.8] } } });
  assert.equal(runRule(sys, ctx).status, 'sig');
  assert.equal(runRule(sys, liveCtx({ q: {} })).status, 'na');
});

test('iddaa Türkçe yazımları ve (K) kadın eki eşleşir', async () => {
  const { matchScore, teamCategory } = await import('../shared/teams.js');
  const M = (a, b, c, d) => matchScore({ kickoff: '2026-12-17T20:00:00Z', home: a, away: b, cat: teamCategory(a) }, { kickoff: '2026-12-17T20:00:00Z', home: c, away: d, cat: teamCategory(c) });
  assert.ok(M('Kızıl Yıldız', 'Trabzonspor', 'Crvena Zvezda', 'Trabzonspor') >= 0.75);
  assert.ok(M('Bayern Münih (K)', 'Barcelona (K)', 'Bayern Munich (W)', 'Barcelona (W)') >= 0.75);
  assert.equal(M('Manchester City (K)', 'Arsenal (K)', 'Manchester City', 'Arsenal'), 0);
  assert.equal(teamCategory('Inter (K)'), 'W');
});
