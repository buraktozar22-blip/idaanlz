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
  const b = bookmarklet('https://glorks111.github.io/mkm/');
  assert.ok(b.startsWith('javascript:(function(){'));
  assert.ok(!b.includes('\n'));
  assert.ok(b.includes('https://glorks111.github.io/mkm/'));
});
