import test from 'node:test';
import assert from 'node:assert/strict';
import { parseTransfer, bookmarklet } from '../shared/nesine.js';

test('Nesine aktarımı çözülür (MS, alt/üst çizgisi, kapalı oran atılır)', () => {
  const raw = `29954400|3365992;29954000;B.%20Leverkusen;Be%C5%9Fikta%C5%9F;10015;1:0:1.27:5.03:5.79,101:2.5:3.02:1.15,101:1.5:6.9:1,89:0:1.36:2.36,90:0:1.65:16.05:34.5:4.31:8.56:13.7:17:17.9:9.43`;
  const { t, events } = parseTransfer(raw);
  assert.equal(t, 29954400);
  assert.equal(events.length, 1);
  const e = events[0];
  assert.equal(e.h, 'B. Leverkusen'); assert.equal(e.a, 'Beşiktaş');
  assert.equal(e.odds['1x2||X'], 5.03);
  assert.equal(e.odds['ou|2.5|O'], 1.15);
  assert.equal(e.odds['ou|1.5|U'], 6.9);
  assert.equal(e.odds['ou|1.5|O'], undefined); // 1,00 = kapalı
  assert.equal(e.odds['btts||N'], 2.36);
  assert.equal(e.odds['htft||X/1'], 4.31);
});

test('yer imi kodu tek satır ve uygulama adresini içerir', () => {
  const b = bookmarklet('https://buraktozar22-blip.github.io/idaanlz/');
  assert.ok(b.startsWith('javascript:(function(){'));
  assert.ok(!b.includes('\n'));
  assert.ok(b.includes('https://buraktozar22-blip.github.io/idaanlz/'));
});

import { normIddaa } from '../collector/iddaa.mjs';
test('iddaa bülteni: wodd kullanılır, kapalı oran atılır, futbol dışı atlanır', () => {
  const json = { data: { events: [
    { i: 3365992, hn: 'B. Leverkusen', an: 'Beşiktaş', sid: 1, d: 1796932800, ci: 10015, m: [
      { st: 1, sov: '0', o: [{ no: 1, odd: 1.3, wodd: 1.27 }, { no: 2, odd: 5.2, wodd: 5.03 }, { no: 3, odd: 5.9, wodd: 5.79 }] },
      { st: 101, sov: '2.5', o: [{ no: 1, odd: 3.1, wodd: 3.02 }, { no: 2, odd: 1.18, wodd: 1.15 }] },
      { st: 101, sov: '1.5', o: [{ no: 1, odd: 7.08, wodd: 6.9 }, { no: 2, odd: 1.0, wodd: 1.0 }] },
    ] },
    { i: 1, hn: 'A', an: 'B', sid: 2, d: 1796932800, m: [] },
  ] } };
  const r = normIddaa(json, { now: 1796900000000 });
  assert.equal(r.events.length, 1);
  const o = Object.fromEntries(r.odds.filter((x) => !x.bk).map((x) => [`${x.mk}|${x.line ?? ''}|${x.sel}`, x.o]));
  const k = Object.fromEntries(r.odds.filter((x) => x.bk === 'iddaa.com').map((x) => [`${x.mk}|${x.line ?? ''}|${x.sel}`, x.o]));
  assert.equal(o['1x2||1'], 1.27);
  assert.equal(k['1x2||1'], 1.3); // iddaa.com sitesinin kendi oranı ayrı tutulur
  assert.equal(o['ou|2.5|U'], 3.02);
  assert.equal(o['ou|1.5|O'], undefined);
  assert.equal(r.events[0].kickoff, '2026-12-10T20:00:00.000Z');
});
