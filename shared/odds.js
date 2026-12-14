// Oran yardımcıları: marj, adil (marjsız) olasılık, hareket. Hareket yalnızca AYNI kaynak + şirket + piyasa + çizgi + seçim +
// maç önü/canlı durumunda, iki farklı zamandaki kayıt arasında hesaplanır.

export const implied = (o) => (o > 1 ? 1 / o : null);

/** Tam bir seçim kümesinin marjı (ör. 1X2'nin üç oranı). Eksikse null. */
export function margin(odds) {
  if (!odds || odds.some((o) => !(o > 1))) return null;
  return odds.reduce((s, o) => s + 1 / o, 0) - 1;
}

/** Marjı orantılı yöntemle çıkarılmış olasılıklar */
export function fairProbs(odds) {
  if (!odds || odds.some((o) => !(o > 1))) return null;
  const inv = odds.map((o) => 1 / o);
  const s = inv.reduce((a, b) => a + b, 0);
  return inv.map((x) => x / s);
}

/** Oran değişimi (oransal). 2,40 -> 1,95 = −%18,75 */
export const oddsChange = (first, last) => (first > 1 && last > 1 ? (last - first) / first : null);

/** Seri anahtarı: kaynak|şirket|piyasa|çizgi|seçim */
export const seriesKey = (src, bk, mk, line, sel) => `${src}|${bk}|${mk}|${line ?? ''}|${sel}`;
export function parseKey(k) {
  const [src, bk, mk, line, sel] = k.split('|');
  return { src, bk, mk, line: line === '' ? null : +line, sel };
}

/** Bir zaman serisinden maç önü ilk/son kayıt. seri: [[dakika, oran, canli], ...] */
export function prematchEnds(series) {
  const pre = (series || []).filter((p) => !p[2]);
  if (!pre.length) return null;
  return { first: pre[0], last: pre[pre.length - 1], n: pre.length };
}

export const minToIso = (m) => new Date(m * 60000).toISOString();
export const isoToMin = (iso) => Math.round(Date.parse(iso) / 60000);

export const SRC_NAMES = { sm: 'Smarkets (borsa)', mb: 'Matchbook (borsa)', fd: 'football-data.co.uk', id: 'iddaa (resmî bülten)' };
