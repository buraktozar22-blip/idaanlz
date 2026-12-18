// Süzgeç: maç başına en fazla bir öneri. Üç şart birden:
//  1) Avrupa (borsa, yoksa Pinnacle) marjsız olasılığı en az %40 (tutma şansı yüksek olanlar),
//  2) iddaa oranı adil orandan yüksek ya da eşit (değerli),
//  3) iddaa oranı en az 1,50.
// Geçmiş test (37 lig, 2019+, Pinnacle adil olasılığı ve Bet365 oranıyla aynı kural): 174 öneri, tutma %46,6,
// ortalama oran 2,20, birim getiri +%0,8. Şartlar sağlanmazsa öneri yok (“pas”).
import { fairProbs } from './odds.js';

export const SUZGEC = { minP: 0.4, minO: 1.5, minEv: 0 };
export const SUZGEC_TEST = { n: 174, hit: 0.466, odds: 2.2, roi: 0.008 };
// Değerli tercih yoksa “aday”: aynı iki şart (≥%40, ≥1,50) içinde iddaa’nın en az kestiği tercih.
// Geçmiş test (aynı veri, Bet365 oranıyla): 38.488 öneri, tutma %53,9, ortalama oran 1,81, birim getiri −%4,4.
// iddaa’nın payı daha büyük olduğundan iddaa oranıyla getiri daha düşüktür (genelde −%10 ile −%15).
export const ADAY_TEST = { n: 38488, hit: 0.539, odds: 1.81, roi: -0.044 };

export const GROUPS = [
  { mk: '1x2', line: '', sels: ['1', 'X', '2'] },
  { mk: 'ht1x2', line: '', sels: ['1', 'X', '2'] },
  { mk: 'ou', line: '1.5', sels: ['O', 'U'] },
  { mk: 'ou', line: '2.5', sels: ['O', 'U'] },
  { mk: 'ou', line: '3.5', sels: ['O', 'U'] },
  { mk: 'btts', line: '', sels: ['Y', 'N'] },
  { mk: 'htft', line: '', sels: ['1/1', '1/X', '1/2', 'X/1', 'X/X', 'X/2', '2/1', '2/X', '2/2'], maxSum: 1.2 },
];

export function refProb(q, g) {
  for (const [src, name] of [['exch', 'borsa'], ['pin', 'Pinnacle']]) {
    const os = g.sels.map((s) => q?.[src]?.[`${g.mk}|${g.line}|${s}`]?.[1]);
    const p = fairProbs(os);
    if (!p) continue;
    const sum = os.reduce((a, o) => a + 1 / o, 0);
    if (src === 'exch' && (sum > (g.maxSum || 1.08) || sum < 0.97)) continue;
    return { p, src: name };
  }
  return null;
}

/** Bir maçın tüm iddaa tercihleri: adil olasılık, adil oran, beklenen getiri */
export function candidates(q) {
  const out = [];
  if (!q?.iddaa) return out;
  const add = (mk, line, sel, p, src) => {
    const nes = q.iddaa[`${mk}|${line}|${sel}`]?.[1];
    const ik = q.iddk?.[`${mk}|${line}|${sel}`]?.[1] ?? null; // iddaa.com sitesinin kendi (Kral) oranı
    if (!(nes > 1) || !(p > 0)) return;
    const io = ik > nes ? ik : nes; // oynanabilecek en yüksek resmî oran
    out.push({ mk, line, sel, io, nes, ik, where: ik > nes ? 'iddaa.com' : 'Nesine/bayi', p, fair: 1 / p, ev: io * p - 1, evNes: nes * p - 1, src });
  };
  for (const g of GROUPS) {
    const r = refProb(q, g);
    if (!r) continue;
    g.sels.forEach((s, i) => add(g.mk, g.line, s, r.p[i], r.src));
    if (g.mk === '1x2') {
      const [a, x, b] = r.p;
      add('dc', '', '1X', a + x, r.src); add('dc', '', '12', a + b, r.src); add('dc', '', 'X2', x + b, r.src);
    }
  }
  return out;
}

/** Süzgeçten geçen en iyi öneri (yoksa null): en yüksek tutma olasılığı, eşitse en yüksek değer. kind: 'deger' */
export function suzgec(q, opt = SUZGEC) {
  const c = candidates(q).filter((x) => x.p >= opt.minP && x.io >= opt.minO && x.ev >= opt.minEv);
  c.sort((a, b) => b.p - a.p || b.ev - a.ev);
  return c[0] ? { ...c[0], kind: 'deger' } : null;
}

/** Maçın tek önerisi: değerli varsa o, yoksa aday (iddaa’nın en az kestiği, ≥%40, ≥1,50). kind: 'deger' | 'aday' */
export function oneri(q, opt = SUZGEC) {
  const d = suzgec(q, opt);
  if (d) return d;
  const n = nearest(q, opt);
  return n ? { ...n, kind: 'aday' } : null;
}

/** Süzgece en çok yaklaşan tercih (bilgi için): olasılık ≥ %40 ve oran ≥ 1,50 olanlar içinde en az kaybettiren */
export function nearest(q, opt = SUZGEC) {
  const c = candidates(q).filter((x) => x.p >= opt.minP && x.io >= opt.minO);
  c.sort((a, b) => b.ev - a.ev);
  return c[0] || null;
}
