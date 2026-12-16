// Sistem kütüphanesi ve kural motoru.
// - 'dis'    : internette bulunup içeriği gerçekten incelenen kaynaktan (kaynakta yazan kural; uygulamanın yorumu ayrıca belirtilir)
// - 'ornek'  : bu uygulamada oluşturulmuş ÖRNEK matematiksel kural (başarı iddiası yok; eşiklerin gerekçesi yazılı)
// - 'kullanici': kullanıcının telefonda kurduğu kural
// Kural motoru üç değerli sonuç verir: işaret var / koşul sağlanmadı / veri eksik.

import { fairProbs } from './odds.js';

export const SRC_TR = {
  avg: 'Piyasa ortalaması (football-data)', b365: 'Bet365 (football-data)', pin: 'Pinnacle (football-data)',
  exch: 'Borsa (Matchbook/Smarkets; geçmişte Betfair Exchange)',
};
export const WHEN_TR = {
  pre: 'ilk kayıt (geçmişte: football-data ön-kapanış oranı)',
  close: 'son kayıt (geçmişte: kapanış oranı)',
};

// ---- Bağlam (context) ----
// ctx.odd(src, mk, line, sel, when) -> oran | null
// Geçmiş satırı için bağlam (football-data). Alan adları collector/footballdata.mjs HIST_FIELDS ile aynı.
export const HF = ['s', 'd', 'k', 'h', 'a', 'fh', 'fa', 'hh', 'ha', 'hc', 'ac', 'hy', 'ay', 'hr', 'ar',
  'a1', 'ax', 'a2', 'ac1', 'acx', 'ac2', 'b1', 'bx', 'b2', 'bc1', 'bcx', 'bc2', 'p1', 'px', 'p2', 'pc1', 'pcx', 'pc2',
  'e1', 'ex', 'e2', 'ec1', 'ecx', 'ec2', 'ao', 'au', 'aco', 'acu', 'ahl', 'ah1', 'ah2', 'ahcl', 'ahc1', 'ahc2'];
export const HI = Object.fromEntries(HF.map((f, i) => [f, i]));

const PREF = { avg: ['a', 'ac'], b365: ['b', 'bc'], pin: ['p', 'pc'], exch: ['e', 'ec'] };
const S3 = { 1: '1', X: 'x', 2: '2' };

export function histCtx(row, league) {
  return {
    kind: 'hist', row, league, date: row[HI.d], home: row[HI.h], away: row[HI.a],
    result: { fh: row[HI.fh], fa: row[HI.fa], hh: row[HI.hh], ha: row[HI.ha], hc: row[HI.hc], ac: row[HI.ac], hy: row[HI.hy], ay: row[HI.ay], hr: row[HI.hr], ar: row[HI.ar] },
    odd(src, mk, line, sel, when) {
      const close = when === 'close';
      if (mk === '1x2') { const p = PREF[src]; if (!p) return null; return row[HI[(close ? p[1] : p[0]) + S3[sel]]] ?? null; }
      if (src !== 'avg') return null;
      if (mk === 'ou' && +line === 2.5) return row[HI[close ? (sel === 'O' ? 'aco' : 'acu') : (sel === 'O' ? 'ao' : 'au')]] ?? null;
      if (mk === 'ah') {
        const l = row[HI[close ? 'ahcl' : 'ahl']];
        if (l == null || +line !== l) return null;
        return row[HI[(close ? 'ahc' : 'ah') + sel]] ?? null;
      }
      return null;
    },
    ahLine(src, when) { return src === 'avg' ? row[HI[when === 'close' ? 'ahcl' : 'ahl']] ?? null : null; },
  };
}

/** Güncel maç bağlamı. q: { src: { 'mk|line|sel': [ilk, son] } } (collector index biçimi) */
export function liveCtx(m) {
  const q = m.q || {};
  return {
    kind: 'live', match: m, league: m.lg, date: m.k?.slice(0, 10), home: m.h, away: m.a, result: m.sc || null,
    derived: null,
    odd(src, mk, line, sel, when) {
      const v = q[src]?.[`${mk}|${line ?? ''}|${sel}`];
      if (v) return (when === 'close' ? v[1] : v[0]) ?? null;
      // Piyasa ortalaması (football-data) yoksa: borsa, Pinnacle veya iddaa oranlarından payı çıkarılıp
      // tipik ortalama payıyla (%5) "ortalama benzeri" oran türetilir. Geçmiş havuz da ortalama oran kullandığı için kıyas tutarlı kalır.
      if (src !== 'avg') return null;
      const sels = GROUP[mk];
      if (!sels || !sels.includes(sel)) return null;
      for (const alt of ['pin', 'exch', 'iddaa']) {
        const os = sels.map((s) => q[alt]?.[`${mk}|${line ?? ''}|${s}`]?.[when === 'close' ? 1 : 0]);
        if (os.some((o) => !(o > 1))) continue;
        const sum = os.reduce((a, o) => a + 1 / o, 0);
        if (alt === 'exch' && (sum > 1.08 || sum < 0.97)) continue;
        const fp = fairProbs(os);
        this.derived = alt;
        return Math.round((1 / (fp[sels.indexOf(sel)] * 1.05)) * 100) / 100;
      }
      return null;
    },
    ahLine(src, when) {
      const keys = Object.keys(q[src] || {}).filter((k) => k.startsWith('ah|'));
      if (!keys.length) return null;
      // ana çizgi: iki tarafın oranı birbirine en yakın olan çizgi
      const lines = [...new Set(keys.map((k) => +k.split('|')[1]))];
      let best = null, bd = 9;
      for (const l of lines) {
        const a = this.odd(src, 'ah', l, '1', when), b = this.odd(src, 'ah', l, '2', when);
        if (a && b && Math.abs(a - b) < bd) { bd = Math.abs(a - b); best = l; }
      }
      return best;
    },
  };
}

const GROUP = { '1x2': ['1', 'X', '2'], ht1x2: ['1', 'X', '2'], ou: ['O', 'U'], btts: ['Y', 'N'], ah: ['1', '2'] };

/** İfade değerlendirme. Dönen: sayı | null (veri eksik) */
export function evalExpr(e, ctx) {
  switch (e.t) {
    case 'const': return e.v;
    case 'odd': return ctx.odd(e.src, e.mk, e.line ?? null, e.sel, e.when || 'close');
    case 'prob': {
      const sels = GROUP[e.mk];
      if (!sels) return null;
      const os = sels.map((s) => ctx.odd(e.src, e.mk, e.line ?? null, s, e.when || 'close'));
      const fp = fairProbs(os);
      return fp ? fp[sels.indexOf(e.sel)] : null;
    }
    case 'fav': case 'dog': {
      const os = ['1', '2'].map((s) => ctx.odd(e.src, '1x2', null, s, e.when || 'close'));
      if (os.some((o) => o == null)) return null;
      return e.t === 'fav' ? Math.min(...os) : Math.max(...os);
    }
    case 'move': {
      const sel = e.sel === 'FAV' ? favSide(ctx, e.src, 'pre') : e.sel;
      if (!sel) return null;
      const a = ctx.odd(e.src, e.mk, e.line ?? null, sel, 'pre'), b = ctx.odd(e.src, e.mk, e.line ?? null, sel, 'close');
      return a && b ? (b - a) / a : null;
    }
    case 'ratio': { const x = evalExpr(e.x, ctx), y = evalExpr(e.y, ctx); return x != null && y ? x / y : null; }
    case 'diff': { const x = evalExpr(e.x, ctx), y = evalExpr(e.y, ctx); return x != null && y != null ? x - y : null; }
    case 'absdiff': { const x = evalExpr(e.x, ctx), y = evalExpr(e.y, ctx); return x != null && y != null ? Math.abs(x - y) : null; }
    case 'ahline': return ctx.ahLine(e.src, e.when || 'close');
    default: return null;
  }
}

export function favSide(ctx, src, when) {
  const a = ctx.odd(src, '1x2', null, '1', when), b = ctx.odd(src, '1x2', null, '2', when);
  if (!a || !b || a === b) return null;
  return a < b ? '1' : '2';
}

function cmp(op, x, v, v2) {
  switch (op) {
    case '>=': return x >= v; case '<=': return x <= v; case '>': return x > v; case '<': return x < v;
    case 'between': return x >= v && x <= v2;
    default: return false;
  }
}

/** Bir kuralın 'close' (son kayıt / kapanış) verisine ihtiyacı var mı? -> karar anı */
export function decisionTime(sys) {
  const uses = (e) => !e ? false : (e.when === 'close' || e.t === 'move') || uses(e.x) || uses(e.y);
  return (sys.conditions || []).some((c) => uses(c.a)) ? 'close' : 'pre';
}

/** Kural sistemini bir bağlamda çalıştırır */
export function runRule(sys, ctx) {
  const vals = [];
  let missing = false, ok = sys.logic === 'OR' ? false : true;
  for (const c of sys.conditions || []) {
    const x = evalExpr(c.a, ctx);
    vals.push(x);
    if (x == null) { missing = true; continue; }
    const r = cmp(c.op, x, c.v, c.v2);
    ok = sys.logic === 'OR' ? ok || r : ok && r;
  }
  if (missing && !(sys.logic === 'OR' && ok)) return { status: 'na', vals, reason: 'Gerekli oran verisi yok' };
  if (!ok) return { status: 'none', vals };
  let { mk, sel, line } = sys.pick;
  const when = decisionTime(sys);
  if (sel === 'FAV' || sel === 'DOG') {
    const f = favSide(ctx, sys.pickSrc || sys.src || 'avg', when);
    if (!f) return { status: 'na', vals, reason: 'Favori belirlenemedi' };
    sel = sel === 'FAV' ? f : f === '1' ? '2' : '1';
  }
  return { status: 'sig', pick: { mk, sel, line: line ?? null }, vals, when };
}

// --------------- Yerleşik sistemler ---------------
const SRC_OAB = {
  site: 'Oran Analiz Bot (orananalizbot.com)', url: 'https://orananalizbot.com/excel-oran-analizi',
  page: 'İddaa Excel Oran Analizi: Ücretsiz Şablon ve Formüller', checked: '2026-12-13',
  quote: '“Benzer oranlı maç sayısı =ÇOKEĞERSAY(I:I;">="&(B4-B7);I:I;"<="&(B4+B7);…)” — örnek: “MS oranları 2,10 / 3,00 / 2,50\'ye ±0,20 yakın 55 maç” ve “Benzer maç sayısı 30\'un altında kalıyorsa toleransı artırın.”',
};

export const BUILTIN = [
  {
    id: 'dis-oab-benzer', name: 'Benzer oranlı maçlar (MS 1/X/2 ± 0,20)', origin: 'dis', kind: 'similar', source: SRC_OAB,
    markets: ['1x2'], inputs: 'Bugünkü maçın MS 1, X, 2 oranları; geçmiş maçların MS oranları ve skorları',
    method: 'Geçmiş maçın MS 1, X ve 2 oranlarının HER BİRİ bugünkü maçın oranından en fazla 0,20 farklıysa maç “benzer” sayılır. Benzer maçların 1/X/2, 2,5 üst ve KG dağılımı çıkarılır ve 1/oran ile karşılaştırılır.',
    conditionsText: ['Tolerans ±0,20 (kaynaktaki B7 hücresi)', 'En az 30 benzer maç (kaynağın uyarısı)'],
    pickText: 'Kaynak bir “seçim” formülü vermez, yüzdeleri 1/oran ile karşılaştırmayı önerir. UYGULAMA YORUMU: geçmiş yüzdesi ile 1/oran arasındaki pozitif fark en büyük olan sonuç işaretlenir (fark < 3 puan ise işaret yok).',
    spec: { mode: 'odds', tol: 0.2, histSrc: 'avg', histWhen: 'close', curSrc: 'avg', minN: 30, minEdge: 0.03 },
    needs: 'football-data piyasa ortalaması MS oranı (bugünkü maçta). Geçmiş: aynı tür kapanış oranları.',
    notes: ['Kaynağın örnek verisinin hangi şirkete ait olduğu yazmıyor; marjı yüksek (iddaa tipine benziyor). Burada Avrupa piyasa ortalaması kullanılır; ±0,20 iki oran kümesinde aynı anlamı taşımaz.'],
  },
  {
    id: 'ornek-oab-olasilik', name: 'ÖRNEK uyarlama: benzer olasılıklı maçlar (± 3 puan)', origin: 'ornek', kind: 'similar',
    markets: ['1x2'], inputs: 'Borsa MS oranlarından marjsız olasılık; geçmişte piyasa ortalaması kapanışından marjsız olasılık',
    method: 'Yukarıdaki sistemin bu uygulamadaki uyarlaması: oran yerine marjı çıkarılmış olasılıklar karşılaştırılır (borsa ve bahisçi oranları farklı marj taşıdığı için). Üç olasılığın her biri ±3 yüzde puanı içindeyse maç benzerdir.',
    conditionsText: ['Tolerans ±0,03 olasılık (MS 2,10 civarında yaklaşık ±0,15 orana karşılık gelir; ±0,20 tolerans ile kabaca aynı genişlik seçildi)', 'En az 30 benzer maç'],
    pickText: 'En büyük pozitif fark (geçmiş yüzdesi − güncel adil olasılık) ≥ 3 puan ise o sonuç işaretlenir.',
    spec: { mode: 'prob', tol: 0.03, histSrc: 'avg', histWhen: 'close', curSrc: 'exch', minN: 30, minEdge: 0.03 },
    needs: 'Borsa MS oranları (Matchbook veya Smarkets).',
    notes: ['Bu sistem internetten alınmadı; eşik ve tolerans bu uygulamada seçildi.'],
  },
  {
    id: 'dis-oae-ayni-acilis', name: 'Aynı oranla açılan maçlar', origin: 'dis', kind: 'similar',
    source: { site: 'İDDAA ORAN ANALİZ EXCEL (orananalizexcel.blogspot.com)', url: 'https://orananalizexcel.blogspot.com/', page: '“Hollanda - (2H) İzlanda” yazısı (3 Eylül 2015)', checked: '2026-12-13', quote: '“2H ve aynı oranla açılan 10 maç var 2Handikapa göre ms 1 olan 2 maç var ms1 olma yüzdesi 20”' },
    markets: ['1x2'], inputs: 'Bugünkü maçın ilk kaydedilen MS oranları; geçmiş maçların ilk (ön-kapanış) MS oranları',
    method: 'MS 1, X, 2 açılış oranları birebir aynı (iki ondalık) olan geçmiş maçlar sayılır ve sonuç yüzdeleri gösterilir.',
    conditionsText: ['Tolerans 0 (birebir aynı oran)', 'En az 10 maç (kaynaktaki örnekte 10 maç)'],
    pickText: 'Kaynak bir eşik vermez. UYGULAMA YORUMU: en büyük pozitif fark ≥ 5 puan ise işaret.',
    spec: { mode: 'odds', tol: 0.001, histSrc: 'avg', histWhen: 'pre', curSrc: 'avg', curWhen: 'pre', minN: 10, minEdge: 0.05 },
    needs: 'football-data piyasa ortalaması MS oranı.',
    notes: ['Kaynak iddaa açılış oranlarını kullanıyor; burada football-data “ön-kapanış” oranı (Cuma/Salı toplanan) kullanılır. Gerçek açılış oranı değildir.', 'Kaynaktaki 2H (handikap) koşulu iddaa’ya özgü 3 yollu handikap; geçmiş veride bu piyasa yok, uygulanmadı.'],
  },
  {
    id: 'dis-dh-ayni-takim', name: 'Aynı takım, aynı saha, benzer oran', origin: 'dis', kind: 'similar',
    source: { site: 'DonanımHaber Forum', url: 'https://forum.donanimhaber.com/iddaa-gecmis-maclarin-oranlari-ve-sonuclari-excel-tablosu--120809209', page: '“iddaa geçmiş maçların oranları ve sonuçları excel tablosu” konusu (Ekim 2016)', checked: '2026-12-13', quote: '“…bu oranlardan deplasmanda maç yapmış mı yapmışsa maç nasıl sonuçlanmış filtreleyerek bakabilirsiniz”' },
    markets: ['1x2'], inputs: 'Ev sahibinin evindeki geçmiş maçları + MS oranları',
    method: 'Bugünkü ev sahibinin kendi evinde, MS oranları bugünküne yakın oynadığı geçmiş maçlar bulunur ve sonuçları gösterilir.',
    conditionsText: ['Aynı ev sahibi takım, kendi sahasında', 'MS oranları ±0,15 (kaynak tolerans vermez; “bu oranlardan” — UYGULAMA SEÇİMİ)', 'En az 5 maç'],
    pickText: 'UYGULAMA YORUMU: aynı sonucun payı ≥ %60 ve 1/oran’dan ≥ 10 puan yüksekse işaret.',
    spec: { mode: 'odds', tol: 0.15, histSrc: 'avg', histWhen: 'close', curSrc: 'avg', minN: 5, minEdge: 0.1, minShare: 0.6, sameTeam: true },
    needs: 'football-data piyasa ortalaması MS oranı ve takım adının geçmiş veride eşleşmesi.',
    notes: ['Takım adı eşleşmesi kesin değilse sistem çalışmaz (veri eksik).'],
  },
  {
    id: 'dis-dh-iyms', name: 'ÖRNEK uyarlama: TAKIM + İY/MS (9 sonuç)', origin: 'ornek', kind: 'similar', family: 'iyms',
    source: {
      site: 'DonanımHaber Forum', url: 'https://forum.donanimhaber.com/iddaa-excel-oran-analizi--111982269',
      page: '“İddaa excel futbol ve basketbol oran arşivi” konusu, 1. sayfa, “Analiz 1” mesajı', author: 'volkanicax (konu sahibi)', date: '18 Kasım 2015 23:42',
      checked: '2026-12-16',
      quote: '“Analiz 1: GÜN + TAKIM + 1/1 VE 2/2 oranlarını alıyoruz.”',
      quotes: ['“Örnek maçımız dün oynan 515- Türkiye 0-0 Yunanistan maçı, maç 0/0 ve 0-0 skorla bitti.”', '“( Türkiyenin bu orandan maçı yoktu, ama yunanistanın vardı o maçta 0/0 ve 0-0 bitmiş)”', '“Yukardaki resimde. 1/1 ve 2/2 oranları aynı”'],
      says: 'Kaynak yalnızca şunu söylüyor: aynı takımın, İY/MS 1/1 ve 2/2 oranları bugünküyle aynı olan eski maçlarına Excel arşivinden bakılır ve o maçların nasıl bittiği görülür. Oranlar ve sonuçlar yalnızca ekran görüntüsünde.',
      missing: 'Kaynak hangi tercihin oynanacağını, oranların ne kadar yakın olması gerektiğini ve “GÜN” koşulunun ne olduğunu yazmıyor. Yazar 25 sistemi olduğunu söylüyor ama konuda yalnızca Analiz 1 paylaşılmış.',
    },
    markets: ['htft'], inputs: 'Ev sahibinin evindeki ve deplasman takımının deplasmandaki geçmiş maçları, MS oranları, ilk yarı ve maç sonu skorları',
    method: 'Ev sahibinin kendi evinde ve deplasman takımının deplasmanda, MS oranları bugünküne yakın (±0,30) oynadığı geçmiş maçlar bulunur. Bu maçlarda 9 İY/MS sonucunun (1/1, 1/X, 1/2, X/1, X/X, X/2, 2/1, 2/X, 2/2) yüzdesi hesaplanır ve aynı oranlı TÜM maçların yüzdesiyle karşılaştırılır.',
    conditionsText: ['Takım maçlarında MS oranları ±0,30; genel karşılaştırmada ±0,10', 'En az 8 takım maçı (ilk yarı skoru olan)', 'KAYNAKTAN FARKI: kaynak eski maçları 1/1 ve 2/2 ORANLARINA göre bulur; eski İY/MS oranları ücretsiz hiçbir yerde olmadığı için burada eski maçlar MS oranlarına göre bulunur. Kaynak sonucu yalnızca gösterir; 9 İY/MS sonucunu sayıp genel dağılımla karşılaştırmak ve işaret kuralı UYGULAMANIN eklemesidir. “GÜN” koşulu tanımsız olduğu için uygulanmadı.'],
    pickText: 'UYGULAMA YORUMU: takımların bir İY/MS sonucundaki payı, aynı oranlı tüm maçlardakinden ≥ 10 puan yüksek ve en az %25 ise o İY/MS işaretlenir.',
    spec: { target: 'htft', mode: 'odds', tol: 0.1, teamTol: 0.3, histSrc: 'avg', histWhen: 'close', curSrc: 'avg', minN: 8, minEdge: 0.1, minShare: 0.25 },
    needs: 'MS oranı (piyasa ortalaması; yoksa borsa/Pinnacle/iddaa oranından türetilir) ve takım adlarının geçmiş veride (38 lig, 2019+) eşleşmesi.',
    notes: ['Geçmiş İY/MS oranı olmadığı için geçmiş testte getiri (ROI) hesaplanamaz; yalnızca isabet oranı gösterilir.'],
  },
  {
    id: 'ornek-ev-favori', name: 'ÖRNEK: Ev favorisi oran bandı', origin: 'ornek', kind: 'rule', src: 'avg',
    markets: ['1x2'], inputs: 'Piyasa ortalaması MS 1 ve MS 2',
    method: 'MS 1 oranı 1,40–1,70 arasında ve MS 2 oranı en az 5,00 ise MS 1 işaretlenir.',
    rationale: 'Eski Excel sistemlerindeki “oran aralığı” mantığının örneği. 1,40–1,70 bandı ev favorilerinin en kalabalık aralığı olduğu için seçildi (yeterli örneklem). MS 2 ≥ 5,00 favorinin belirgin olmasını sağlar. Bu eşikler bir başarı iddiası değildir; geçmiş test sonucu aşağıda.',
    conditions: [
      { a: { t: 'odd', src: 'avg', mk: '1x2', sel: '1', when: 'pre' }, op: 'between', v: 1.4, v2: 1.7 },
      { a: { t: 'odd', src: 'avg', mk: '1x2', sel: '2', when: 'pre' }, op: '>=', v: 5 },
    ], logic: 'AND', pick: { mk: '1x2', sel: '1' }, pickSrc: 'avg', family: 'ms',
  },
  {
    id: 'ornek-dengeli-x', name: 'ÖRNEK: Dengeli maçta beraberlik', origin: 'ornek', kind: 'rule', src: 'avg',
    markets: ['1x2'], inputs: 'Piyasa ortalaması MS 1, X, 2',
    method: '|MS 1 − MS 2| ≤ 0,30 ve MS X ≤ 3,40 ise MS X işaretlenir.',
    rationale: 'Ev ve deplasman oranları birbirine çok yakınsa beraberliğin fiyatı da genelde düşüktür. 0,30 ve 3,40 eşikleri Avrupa ortalama oranlarında dengeli maçların tipik aralığından seçildi.',
    conditions: [
      { a: { t: 'absdiff', x: { t: 'odd', src: 'avg', mk: '1x2', sel: '1', when: 'pre' }, y: { t: 'odd', src: 'avg', mk: '1x2', sel: '2', when: 'pre' } }, op: '<=', v: 0.3 },
      { a: { t: 'odd', src: 'avg', mk: '1x2', sel: 'X', when: 'pre' }, op: '<=', v: 3.4 },
    ], logic: 'AND', pick: { mk: '1x2', sel: 'X' }, pickSrc: 'avg', family: 'ms',
  },
  {
    id: 'ornek-oran-orani-ust', name: 'ÖRNEK: Belirgin favori + düşük 2,5 Üst oranı', origin: 'ornek', kind: 'rule', src: 'avg',
    markets: ['1x2', 'ou'], inputs: 'MS 2 / MS 1 oranı ve 2,5 Üst oranı (piyasa ortalaması)',
    method: 'MS 2 / MS 1 ≥ 3,0 ve 2,5 Üst oranı ≤ 1,75 ise 2,5 Üst işaretlenir.',
    rationale: 'Ev/deplasman oran oranı ile alt/üst piyasası arasındaki ilişkiyi test eden örnek. Eşikler yuvarlak sayılardır.',
    conditions: [
      { a: { t: 'ratio', x: { t: 'odd', src: 'avg', mk: '1x2', sel: '2', when: 'pre' }, y: { t: 'odd', src: 'avg', mk: '1x2', sel: '1', when: 'pre' } }, op: '>=', v: 3 },
      { a: { t: 'odd', src: 'avg', mk: 'ou', line: 2.5, sel: 'O', when: 'pre' }, op: '<=', v: 1.75 },
    ], logic: 'AND', pick: { mk: 'ou', line: 2.5, sel: 'O' }, pickSrc: 'avg', family: 'ms+ou',
  },
  {
    id: 'ornek-favori-dusus', name: 'ÖRNEK: Favori oranı %8+ düştü', origin: 'ornek', kind: 'rule', src: 'avg',
    markets: ['1x2'], inputs: 'Favorinin ilk kayıt → son kayıt oran değişimi',
    method: 'Favorinin oranı ilk kayda göre en az %8 düştüyse (geçmişte: ön-kapanış → kapanış) favori işaretlenir. Karar son kayıtta verilir; getiri son kayıt oranıyla hesaplanır.',
    rationale: '%8, normal gün içi dalgalanmadan (tipik ±%2–4) belirgin biçimde büyük bir hareket olarak seçildi. Hareketin nedeni bilinmez; “olağan dışı hareket” yalnızca araştırma sinyalidir.',
    conditions: [{ a: { t: 'move', src: 'avg', mk: '1x2', sel: 'FAV' }, op: '<=', v: -0.08 }],
    logic: 'AND', pick: { mk: '1x2', sel: 'FAV' }, pickSrc: 'avg', family: 'hareket',
  },
  {
    id: 'ornek-borsa-fark', name: 'ÖRNEK: Borsa ev sahibine bahisçilerden daha yüksek olasılık veriyor', origin: 'ornek', kind: 'rule', src: 'exch',
    markets: ['1x2'], inputs: 'Borsa ve piyasa ortalaması MS oranlarından marjsız olasılık',
    method: 'Borsanın ev sahibi için marjsız olasılığı, piyasa ortalamasının olasılığından en az 3 puan yüksekse MS 1 işaretlenir.',
    rationale: 'Farklı fiyat kaynakları arasındaki uyuşmazlığı ölçen örnek. 3 puan, iki kaynağın tipik farkının (1–2 puan) üstünde seçildi. Geçmişte Betfair Exchange verisi 2024/25’ten beri var.',
    conditions: [{ a: { t: 'diff', x: { t: 'prob', src: 'exch', mk: '1x2', sel: '1', when: 'pre' }, y: { t: 'prob', src: 'avg', mk: '1x2', sel: '1', when: 'pre' } }, op: '>=', v: 0.03 }],
    logic: 'AND', pick: { mk: '1x2', sel: '1' }, pickSrc: 'avg', family: 'kaynak-farki',
  },
];

export const ORIGIN_TR = { dis: 'Doğrulanmış dış kaynak', ornek: 'Uygulamada oluşturulmuş ÖRNEK kural', kullanici: 'Kullanıcı tarafından eklendi' };

/** Kural ifadesini Türkçe metne çevirir (sistem kartı için) */
export function exprText(e) {
  if (!e) return '';
  const w = e.when === 'pre' ? 'ilk' : 'son';
  const src = { avg: 'Ort.', b365: 'B365', pin: 'Pinnacle', exch: 'Borsa' }[e.src] || e.src;
  const sl = e.sel === 'FAV' ? 'favori' : `${e.mk === '1x2' ? 'MS ' : ''}${e.sel}${e.line != null ? ` ${e.line}` : ''}`;
  switch (e.t) {
    case 'const': return String(e.v);
    case 'odd': return `${src} ${e.mk === 'ou' ? (e.sel === 'O' ? 'Üst' : 'Alt') + ' ' + e.line : sl} (${w})`;
    case 'prob': return `${src} adil olasılık ${sl} (${w})`;
    case 'fav': return `${src} favori oranı`;
    case 'dog': return `${src} sürpriz tarafın oranı`;
    case 'move': return `${src} ${sl} oran değişimi (ilk → son)`;
    case 'ratio': return `(${exprText(e.x)}) / (${exprText(e.y)})`;
    case 'diff': return `(${exprText(e.x)}) − (${exprText(e.y)})`;
    case 'absdiff': return `|${exprText(e.x)} − ${exprText(e.y)}|`;
    case 'ahline': return `${src} Asya handikap ana çizgisi`;
    default: return '?';
  }
}
export function condText(c) {
  const op = { '>=': '≥', '<=': '≤', '>': '>', '<': '<', between: 'arasında' }[c.op];
  const v = (x) => (Math.abs(x) < 1 && c.a.t !== 'odd' ? `${(x * 100).toFixed(1).replace('.', ',')}%` : String(x).replace('.', ','));
  return c.op === 'between' ? `${exprText(c.a)} ${v(c.v)} – ${v(c.v2)} arasında` : `${exprText(c.a)} ${op} ${v(c.v)}`;
}
