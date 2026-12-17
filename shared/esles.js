// "Oran eşleştirme" (kullanıcının sistemi): yaklaşan maçın oranlarıyla ±0,01 içinde aynı olan eski maçlar bulunur.
// Karşılaştırılan oranlar: MS 1, MS 0, MS 2, 2,5 Üst, 2,5 Alt, handikap ev/dep. Hangileri olursa olsun en az 2 oranı
// tutan eski maçlar alınır; maç sayısı 4'ten fazlaysa eşik 3, 4... orana çıkarılır (2'nin altına düşürmeden).
// Sonra eşleşen eski maçların HEPSİNDE aynı çıkan sonuçlar listelenir (MS, İY, İY/MS, çifte şans, alt/üst, İY alt/üst, KG, tek/çift, skor, handikap).
import { settle, selName } from './markets.js';
import { fairProbs } from './odds.js';

export const ESLES = { tol: 0.0101, target: 4, min: 2 };

// geçmiş satırı alan adları: piyasa ortalaması (maç öncesi, kapanıştan önce)
const STEPS = [
  { k: '1x2||1', h: 'a1', name: 'MS 1' },
  { k: '1x2||2', h: 'a2', name: 'MS 2' },
  { k: '1x2||X', h: 'ax', name: 'MS 0' },
  { k: 'ou|2.5|O', h: 'ao', name: '2,5 Üst' },
  { k: 'ou|2.5|U', h: 'au', name: '2,5 Alt' },
  { k: 'ah1', h: 'ah1', name: 'Handikap ev', ah: true },
  { k: 'ah2', h: 'ah2', name: 'Handikap dep', ah: true },
];

/** Geçmişteki ortalama bahisçi payı (1X2 ve 2,5 için) */
export function histMargins(rows) {
  let s1 = 0, n1 = 0, s2 = 0, n2 = 0;
  for (const r of rows) {
    if (r.a1 && r.ax && r.a2) { s1 += 1 / r.a1 + 1 / r.ax + 1 / r.a2; n1++; }
    if (r.ao && r.au) { s2 += 1 / r.ao + 1 / r.au; n2++; }
  }
  return { ms: n1 ? s1 / n1 : 1.05, ou: n2 ? s2 / n2 : 1.06 };
}

/** Yaklaşan maçın karşılaştırılacak oranları. Öncelik: Avrupa ortalaması (geçmişle aynı kaynak),
 *  yoksa borsa ya da iddaa oranından payı çıkarılıp geçmişin ortalama payıyla Avrupa ölçeğine çevrilmiş oran. */
export function currentOdds(q, M) {
  const get = (src, k) => q?.[src]?.[k]?.[1] ?? null;
  const out = {};
  let src = null;
  const scale = (srcName, keys, margin) => {
    const os = keys.map((k) => get(srcName, k));
    const p = fairProbs(os);
    if (!p) return false;
    keys.forEach((k, i) => (out[k] = Math.round((1 / (p[i] * margin)) * 100) / 100));
    return true;
  };
  const ms = ['1x2||1', '1x2||X', '1x2||2'], ou = ['ou|2.5|O', 'ou|2.5|U'];
  if (get('avg', ms[0]) && get('avg', ms[1]) && get('avg', ms[2])) { src = 'Avrupa ortalaması'; for (const k of ms) out[k] = get('avg', k); }
  else if (scale('exch', ms, M.ms)) src = 'borsa (Avrupa ölçeğine çevrildi)';
  else if (scale('iddaa', ms, M.ms)) src = 'iddaa (Avrupa ölçeğine çevrildi)';
  else return null;
  if (get('avg', ou[0]) && get('avg', ou[1])) for (const k of ou) out[k] = get('avg', k);
  else scale('exch', ou, M.ou) || scale('iddaa', ou, M.ou);
  const ahKey = Object.keys(q?.avg || {}).find((k) => k.startsWith('ah|') && k.endsWith('|1'));
  if (ahKey) {
    const line = +ahKey.split('|')[1];
    out.ahLine = line; out.ah1 = get('avg', ahKey); out.ah2 = get('avg', `ah|${ahKey.split('|')[1]}|2`);
  }
  return { src, o: out };
}

const OUT_MK = [
  ['1x2', null, ['1', 'X', '2']], ['ht1x2', null, ['1', 'X', '2']], ['dc', null, ['1X', '12', 'X2']],
  ['htft', null, ['1/1', '1/X', '1/2', 'X/1', 'X/X', 'X/2', '2/1', '2/X', '2/2']],
  ['ou', 1.5, ['O', 'U']], ['ou', 2.5, ['O', 'U']], ['ou', 3.5, ['O', 'U']],
  ['htou', 0.5, ['O', 'U']], ['htou', 1.5, ['O', 'U']],
  ['btts', null, ['Y', 'N']], ['htbtts', null, ['Y', 'N']], ['oe', null, ['odd', 'even']],
];

/** rows: {d,h,a,lg,fh,fa,hh,ha,a1,ax,a2,ao,au,ahl,ah1,ah2} ; cur: currentOdds(...) */
export function esles(rows, cur, opt = ESLES) {
  if (!cur) return null;
  const o = cur.o;
  const steps = STEPS.filter((s) => (s.ah ? o.ahLine != null && o[s.k] : o[s.k]));
  if (steps.length < 2) return null;
  const ok = (r, s) => r[s.h] && Math.abs(r[s.h] - o[s.k]) <= opt.tol && (!s.ah || r.ahl === o.ahLine);
  // Hangi oranlar olursa olsun: her eski maçta kaç oranın (±0,01) tuttuğu sayılır; en az 2 oran tutan maçlar alınır.
  // Maç sayısı hedefin (4) üstündeyse eşik 3, 4, ... oran yapılır; eşik maç sayısını 2'nin altına düşürecekse durulur.
  const hits = [];
  for (const r of rows) {
    if (r.fh == null) continue;
    let c = 0;
    for (const st of steps) if (ok(r, st)) c++;
    if (c >= 2) hits.push([r, c]);
  }
  let k = 2;
  while (k < steps.length) {
    const nk = hits.filter((x) => x[1] >= k + 1).length;
    if (hits.filter((x) => x[1] >= k).length <= opt.target || nk < opt.min) break;
    k++;
  }
  const cands = hits.filter((x) => x[1] >= k).map((x) => x[0]);
  const mt = (r) => steps.filter((st) => ok(r, st)).map((st) => st.name);
  const lvNames = [`en az ${k} oran`];
  if (cands.length < opt.min) return { n: cands.length, lv: lvNames, src: cur.src, ms: [], ag: [] };
  const ag = [];
  const test = (mk, line, sel) => cands.every((r) => settle(mk, sel, line, r)?.w === 1);
  for (const [mk, line, sels] of OUT_MK) for (const sel of sels) if (test(mk, line, sel)) ag.push({ mk, line, sel });
  const sc = `${cands[0].fh}-${cands[0].fa}`;
  if (test('cs', null, sc)) ag.push({ mk: 'cs', line: null, sel: sc });
  if (o.ahLine != null) for (const sel of ['1', '2']) if (test('ah', o.ahLine, sel)) ag.push({ mk: 'ah', line: o.ahLine, sel });
  return {
    n: cands.length, lv: lvNames, src: cur.src,
    cur: Object.fromEntries(steps.map((s) => [s.name, s.ah ? `${o[s.k]} (çizgi ${o.ahLine})` : o[s.k]])),
    ms: cands.slice(-10).reverse().map((r) => ({ d: r.d, h: r.h, a: r.a, lg: r.lg, sc: `${r.fh}-${r.fa}`, ht: r.hh != null ? `${r.hh}-${r.ha}` : null, mt: mt(r) })),
    ag,
  };
}

export const agName = (x) => selName(x.mk, x.sel, x.line);

// Aynı kuralın geçmiş testi (37 lig, 2019+, Avrupa ortalama oranıyla; her maç yalnızca kendinden önceki maçlarla
// eşleştirildi; sınanan: 2023-07 sonrası 26.392 maç). Tuttu oranları; getiri yalnızca geçmişte oranı olan piyasalarda.
export const ESLES_TEST = [
  ['MS', 3721, 0.519, -0.046], ['2,5 Alt/Üst', 4728, 0.536, -0.061], ['Handikap', 2765, 0.425, -0.2],
  ['Çifte şans', 17998, 0.745, null], ['1,5 Alt/Üst', 8244, 0.752, null], ['3,5 Alt/Üst', 6854, 0.682, null],
  ['KG', 4660, 0.528, null], ['İY', 2951, 0.398, null], ['İY/MS', 1389, 0.294, null], ['Skor', 465, 0.101, null],
  ['İY 0,5', 6856, 0.686, null], ['İY 1,5', 5796, 0.627, null], ['Tek/çift', 4532, 0.489, null],
];

/** Kullanıcıya gösterilecek ad: piyasa adı + seçim */
export function agLabel(x) {
  const n = selName(x.mk, x.sel, x.line);
  return { dc: `ÇŞ ${n}`, cs: `Skor ${x.sel}`, ah: `Handikap ${n}`, ht1x2: n.startsWith('İY') ? n : `İY ${n}`, htbtts: n.startsWith('İY') ? n : `İY KG ${n}`, btts: n.startsWith('KG') ? n : `KG ${n}`, oe: x.sel === 'odd' ? 'Tek' : x.sel === 'even' ? 'Çift' : n }[x.mk] || n;
}
