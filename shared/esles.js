// "Oran eşleştirme" (kullanıcının sistemi): yaklaşan maçın oranlarıyla ±0,01 içinde aynı olan eski maçlar bulunur.
// En az 2 oran eşleşir (MS 1 ve MS 2); eşleşen maç sayısı hedeften (2) fazlaysa sırayla yeni oran eklenir
// (MS 0, 2,5 Üst, 2,5 Alt, Asya handikap ev, dep) — maç sayısı 2'ye inene kadar, ama 2'nin altına düşürmeden.
// Sonra eşleşen eski maçların HEPSİNDE aynı çıkan sonuçlar listelenir (MS, İY, İY/MS, çifte şans, alt/üst, İY alt/üst, KG, tek/çift, skor, handikap).
import { settle, selName } from './markets.js';
import { fairProbs } from './odds.js';

export const ESLES = { tol: 0.0101, target: 2, min: 2 };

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
/** Önce birebir aynı oranlar (kuruş kuruş); en az 2 eski maç çıkmazsa ±0,01 ile yeniden aranır. */
export function esles(rows, cur, opt = ESLES) {
  const exact = eslesTol(rows, cur, { ...opt, tol: 0.0001 });
  if (!exact || exact.n >= opt.min) return exact && { ...exact, tolTxt: 'birebir aynı' };
  const wide = eslesTol(rows, cur, opt);
  return wide && { ...wide, tolTxt: '±0,01' };
}

function eslesTol(rows, cur, opt) {
  if (!cur) return null;
  const o = cur.o;
  const steps = STEPS.filter((s) => (s.ah ? o.ahLine != null && o[s.k] : o[s.k]));
  if (steps.length < 2) return null;
  const ok = (r, s) => r[s.h] && Math.abs(r[s.h] - o[s.k]) <= opt.tol && (!s.ah || r.ahl === o.ahLine);
  let cands = rows.filter((r) => r.fh != null && ok(r, steps[0]) && ok(r, steps[1]));
  const used = [steps[0], steps[1]];
  // maç sayısı hedefin üstündeyse sıradaki oranı ekle; o oran maç sayısını 2'nin altına düşürüyorsa atla, sonrakini dene
  for (let i = 2; i < steps.length && cands.length > opt.target; i++) {
    const next = cands.filter((r) => ok(r, steps[i]));
    if (next.length < opt.min) continue;
    cands = next; used.push(steps[i]);
  }
  const lvNames = used.map((s) => s.name);
  if (cands.length < opt.min) return { n: cands.length, lv: lvNames, src: cur.src, ms: [], ag: [] };
  const ag = [];
  const test = (mk, line, sel) => cands.every((r) => settle(mk, sel, line, r)?.w === 1);
  for (const [mk, line, sels] of OUT_MK) for (const sel of sels) if (test(mk, line, sel)) ag.push({ mk, line, sel });
  const sc = `${cands[0].fh}-${cands[0].fa}`;
  if (test('cs', null, sc)) ag.push({ mk: 'cs', line: null, sel: sc });
  if (o.ahLine != null) for (const sel of ['1', '2']) if (test('ah', o.ahLine, sel)) ag.push({ mk: 'ah', line: o.ahLine, sel });
  return {
    n: cands.length, lv: lvNames, src: cur.src,
    cur: Object.fromEntries(used.map((s) => [s.name, o[s.k]])),
    ms: cands.slice(-10).reverse().map((r) => ({ d: r.d, h: r.h, a: r.a, lg: r.lg, sc: `${r.fh}-${r.fa}`, ht: r.hh != null ? `${r.hh}-${r.ha}` : null })),
    ag,
  };
}

export const agName = (x) => selName(x.mk, x.sel, x.line);

// Aynı kuralın geçmiş testi (37 lig, 2019+, Avrupa ortalama oranıyla; her maç yalnızca kendinden önceki maçlarla
// eşleştirildi; sınanan: 2023-07 sonrası 26.392 maç). Tuttu oranları; getiri yalnızca geçmişte oranı olan piyasalarda.
export const ESLES_TEST = [
  ['MS', 5290, 0.473, -0.047], ['2,5 Alt/Üst', 7147, 0.522, -0.063], ['Handikap', 4290, 0.44, -0.166],
  ['Çifte şans', 23589, 0.729, null], ['1,5 Alt/Üst', 10903, 0.726, null], ['3,5 Alt/Üst', 9543, 0.682, null],
  ['KG', 7122, 0.516, null], ['İY', 4606, 0.387, null], ['İY/MS', 2171, 0.249, null], ['Skor', 751, 0.072, null],
  ['İY 0,5', 9400, 0.664, null], ['İY 1,5', 8411, 0.612, null], ['Tek/çift', 6854, 0.502, null],
];

/** Kullanıcıya gösterilecek ad: piyasa adı + seçim */
export function agLabel(x) {
  const n = selName(x.mk, x.sel, x.line);
  return { dc: `ÇŞ ${n}`, cs: `Skor ${x.sel}`, ah: `Handikap ${n}`, ht1x2: n.startsWith('İY') ? n : `İY ${n}`, htbtts: n.startsWith('İY') ? n : `İY KG ${n}`, btts: n.startsWith('KG') ? n : `KG ${n}`, oe: x.sel === 'odd' ? 'Tek' : x.sel === 'even' ? 'Çift' : n }[x.mk] || n;
}
