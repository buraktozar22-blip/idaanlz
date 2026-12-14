// Piyasa kayıt defteri: standart anahtar, Türkçe ad, grup, seçim adları ve sonuçlandırma.
// Bilinmeyen kaynak piyasaları 'x:<ham ad>' olarak saklanır; uydurma eşleştirme yapılmaz.

export const GROUPS = [
  ['ms', 'Maç sonucu ve devre'],
  ['gol', 'Gol piyasaları'],
  ['skor', 'Skor ve handikap'],
  ['kombi', 'Kombine piyasalar'],
  ['takim', 'Takım piyasaları'],
  ['zaman', 'Zaman / ilk gol'],
  ['korner', 'Korner ve kart'],
  ['oyuncu', 'Oyuncu piyasaları'],
  ['diger', 'Diğer'],
];

// sel: seçim kodları ve Türkçe adları. line: çizgili piyasa mı?
export const MARKETS = {
  '1x2': { g: 'ms', tr: 'Maç sonucu (1/X/2)', sel: { 1: 'MS 1', X: 'MS X', 2: 'MS 2' } },
  ht1x2: { g: 'ms', tr: 'İlk yarı sonucu', sel: { 1: 'İY 1', X: 'İY X', 2: 'İY 2' } },
  '2h1x2': { g: 'ms', tr: 'İkinci yarı sonucu', sel: { 1: '2Y 1', X: '2Y X', 2: '2Y 2' } },
  htft: { g: 'ms', tr: 'İlk yarı / Maç sonucu', sel: Object.fromEntries(['1/1', '1/X', '1/2', 'X/1', 'X/X', 'X/2', '2/1', '2/X', '2/2'].map((k) => [k, `İY/MS ${k}`])) },
  dc: { g: 'ms', tr: 'Çifte şans', sel: { '1X': '1-X', '12': '1-2', X2: 'X-2' } },
  htdc: { g: 'ms', tr: 'İlk yarı çifte şans', sel: { '1X': 'İY 1-X', '12': 'İY 1-2', X2: 'İY X-2' } },
  dnb: { g: 'ms', tr: 'Beraberlikte iade', sel: { 1: 'Ev (iade)', 2: 'Dep (iade)' } },
  qualify: { g: 'ms', tr: 'Tur atlar', sel: { 1: 'Ev tur atlar', 2: 'Dep tur atlar' } },
  wbh_h: { g: 'ms', tr: 'Ev sahibi iki yarıyı da kazanır', sel: { Y: 'Evet', N: 'Hayır' } },
  wbh_a: { g: 'ms', tr: 'Deplasman iki yarıyı da kazanır', sel: { Y: 'Evet', N: 'Hayır' } },
  weh_h: { g: 'ms', tr: 'Ev sahibi en az bir yarıyı kazanır', sel: { Y: 'Evet', N: 'Hayır' } },
  weh_a: { g: 'ms', tr: 'Deplasman en az bir yarıyı kazanır', sel: { Y: 'Evet', N: 'Hayır' } },

  ou: { g: 'gol', tr: 'Toplam gol alt/üst', line: true, sel: { O: 'Üst', U: 'Alt' } },
  htou: { g: 'gol', tr: 'İlk yarı alt/üst', line: true, sel: { O: 'İY Üst', U: 'İY Alt' } },
  '2hou': { g: 'gol', tr: 'İkinci yarı alt/üst', line: true, sel: { O: '2Y Üst', U: '2Y Alt' } },
  btts: { g: 'gol', tr: 'Karşılıklı gol', sel: { Y: 'KG Var', N: 'KG Yok' } },
  htbtts: { g: 'gol', tr: 'İlk yarı karşılıklı gol', sel: { Y: 'İY KG Var', N: 'İY KG Yok' } },
  '2hbtts': { g: 'gol', tr: 'İkinci yarı karşılıklı gol', sel: { Y: '2Y KG Var', N: '2Y KG Yok' } },
  oe: { g: 'gol', tr: 'Tek / çift', sel: { odd: 'Tek', even: 'Çift' } },
  htoe: { g: 'gol', tr: 'İlk yarı tek / çift', sel: { odd: 'İY Tek', even: 'İY Çift' } },
  '2hoe': { g: 'gol', tr: 'İkinci yarı tek / çift', sel: { odd: '2Y Tek', even: '2Y Çift' } },
  exg: { g: 'gol', tr: 'Toplam gol sayısı', sel: {} },
  htexg: { g: 'gol', tr: 'İlk yarı gol sayısı', sel: {} },
  '2hexg': { g: 'gol', tr: 'İkinci yarı gol sayısı', sel: {} },
  range: { g: 'gol', tr: 'Toplam gol aralığı', sel: {} },
  hsh: { g: 'gol', tr: 'Daha çok gol olacak yarı', sel: { '1H': '1. yarı', EQ: 'Eşit', '2H': '2. yarı' } },

  cs: { g: 'skor', tr: 'Doğru skor (MS)', sel: {} },
  htcs: { g: 'skor', tr: 'Doğru skor (İY)', sel: {} },
  ah: { g: 'skor', tr: 'Asya handikapı', line: true, sel: { 1: 'Ev', 2: 'Dep' } },
  htah: { g: 'skor', tr: 'İlk yarı Asya handikapı', line: true, sel: { 1: 'Ev', 2: 'Dep' } },
  eh: { g: 'skor', tr: 'Avrupa (3 yollu) handikap', line: true, sel: { 1: 'H1', X: 'HX', 2: 'H2' } },
  hteh: { g: 'skor', tr: 'İlk yarı Avrupa handikap', line: true, sel: { 1: 'İY H1', X: 'İY HX', 2: 'İY H2' } },
  margin: { g: 'skor', tr: 'Kazanma farkı', sel: {} },

  '1x2btts': { g: 'kombi', tr: 'MS + Karşılıklı gol', sel: {} },
  '1x2ou': { g: 'kombi', tr: 'MS + Alt/Üst', line: true, sel: {} },
  bttsou: { g: 'kombi', tr: 'KG + Alt/Üst', line: true, sel: {} },
  ht1x2btts: { g: 'kombi', tr: 'İY sonucu + İY KG', sel: {} },
  ht1x2ou: { g: 'kombi', tr: 'İY sonucu + İY Alt/Üst', line: true, sel: {} },

  hou: { g: 'takim', tr: 'Ev sahibi gol alt/üst', line: true, sel: { O: 'Ev Üst', U: 'Ev Alt' } },
  aou: { g: 'takim', tr: 'Deplasman gol alt/üst', line: true, sel: { O: 'Dep Üst', U: 'Dep Alt' } },
  cs_h: { g: 'takim', tr: 'Ev sahibi gol yemez', sel: { Y: 'Evet', N: 'Hayır' } },
  cs_a: { g: 'takim', tr: 'Deplasman gol yemez', sel: { Y: 'Evet', N: 'Hayır' } },
  wtn_h: { g: 'takim', tr: 'Ev sahibi gol yemeden kazanır', sel: { Y: 'Evet', N: 'Hayır' } },
  wtn_a: { g: 'takim', tr: 'Deplasman gol yemeden kazanır', sel: { Y: 'Evet', N: 'Hayır' } },
  sbh_h: { g: 'takim', tr: 'Ev sahibi iki yarıda da gol atar', sel: { Y: 'Evet', N: 'Hayır' } },
  sbh_a: { g: 'takim', tr: 'Deplasman iki yarıda da gol atar', sel: { Y: 'Evet', N: 'Hayır' } },

  fg_time: { g: 'zaman', tr: 'İlk gol dakika aralığı', sel: {} },
  first_team: { g: 'zaman', tr: 'İlk golü atan takım', sel: { 1: 'Ev', 2: 'Dep', none: 'Gol yok' } },
  last_team: { g: 'zaman', tr: 'Son golü atan takım', sel: { 1: 'Ev', 2: 'Dep', none: 'Gol yok' } },

  corners_ou: { g: 'korner', tr: 'Toplam korner alt/üst', line: true, sel: { O: 'Üst', U: 'Alt' } },
  cards_ou: { g: 'korner', tr: 'Toplam kart alt/üst', line: true, sel: { O: 'Üst', U: 'Alt' } },

  p_anytime: { g: 'oyuncu', tr: 'Maçta gol atar (oyuncu)', sel: {} },
  p_first: { g: 'oyuncu', tr: 'İlk golü atar (oyuncu)', sel: {} },
  p_last: { g: 'oyuncu', tr: 'Son golü atar (oyuncu)', sel: {} },
  p_2goals: { g: 'oyuncu', tr: 'En az 2 gol atar (oyuncu)', sel: {} },
  p_hattrick: { g: 'oyuncu', tr: 'Hat-trick yapar (oyuncu)', sel: {} },
  p_score_assist: { g: 'oyuncu', tr: 'Gol veya asist (oyuncu)', sel: {} },
  p_card: { g: 'oyuncu', tr: 'Kart görür (oyuncu)', sel: {} },
  p_sentoff: { g: 'oyuncu', tr: 'Kırmızı kart görür (oyuncu)', sel: {} },
  p_shots: { g: 'oyuncu', tr: 'Şut sayısı üstü (oyuncu)', line: true, sel: {} },
  p_sot: { g: 'oyuncu', tr: 'İsabetli şut üstü (oyuncu)', line: true, sel: {} },
  p_fouls: { g: 'oyuncu', tr: 'Faul sayısı üstü (oyuncu)', line: true, sel: {} },
  p_saves: { g: 'oyuncu', tr: 'Kurtarış sayısı üstü (kaleci)', line: true, sel: {} },
  p_header: { g: 'oyuncu', tr: 'Kafa golü atar (oyuncu)', sel: {} },
  p_outside: { g: 'oyuncu', tr: 'Ceza sahası dışından gol (oyuncu)', sel: {} },
};

export function marketName(mk) {
  if (MARKETS[mk]) return MARKETS[mk].tr;
  if (mk?.startsWith('x:')) return `${mk.slice(2)} (kaynak adı)`;
  return mk;
}

export function marketGroup(mk) {
  return MARKETS[mk]?.g || 'diger';
}

const COMBO_TR = { Y: 'KG Var', N: 'KG Yok', O: 'Üst', U: 'Alt' };

export function selName(mk, sel, line) {
  const m = MARKETS[mk];
  let base;
  if (m && m.sel && m.sel[sel]) base = m.sel[sel];
  else if (['1x2btts', 'ht1x2btts', '1x2ou', 'ht1x2ou', 'bttsou'].includes(mk) && sel?.length === 2) {
    const a = sel[0], b = sel[1];
    base = `${COMBO_TR[a] || (mk === 'bttsou' ? a : `MS ${a}`)} & ${COMBO_TR[b] || b}`;
    if (mk.startsWith('ht')) base = `İY ${base}`;
  } else if (mk === 'margin') base = sel === 'X' ? 'Beraberlik' : `${sel[0] === '1' ? 'Ev' : 'Dep'} ${sel.slice(2)} farkla`;
  else base = sel;
  if (line != null && m?.line) {
    const l = mk === 'ah' || mk === 'htah' || mk === 'eh' || mk === 'hteh' ? (line > 0 ? `+${line}` : `${line}`) : `${line}`;
    return `${base} ${l.replace('.', ',')}`;
  }
  return base;
}

/** Seçimin tam kimliği (çizgi dahil); aynı piyasanın farklı çizgileri asla karışmaz */
export const selKey = (mk, sel, line) => `${mk}|${line ?? ''}|${sel}`;

// ---------------- Sonuçlandırma ----------------
// r = { fh, fa, hh, ha, hc?, ac?, hy?, ay?, hr?, ar? } (normal süre). Dönen değer:
// { w: kazanılan pay (0..1), v: iade pay (0..1) } veya null (bu veriyle sonuçlandırılamaz)

const W = { w: 1, v: 0 }, L = { w: 0, v: 0 }, V = { w: 0, v: 1 };
const res3 = (a, b) => (a > b ? '1' : a === b ? 'X' : '2');

function ouLine(total, line, sel) {
  // çeyrek çizgiler (2.25, 2.75) iki yarıma bölünür
  const frac = Math.round((line % 1) * 100) / 100;
  if (frac === 0.25 || frac === 0.75) {
    const a = ouLine(total, line - 0.25, sel), b = ouLine(total, line + 0.25, sel);
    return { w: (a.w + b.w) / 2, v: (a.v + b.v) / 2 };
  }
  if (total === line) return V;
  const over = total > line;
  return (sel === 'O') === over ? W : L;
}

function ahLine(diff, line, sel) {
  // diff = ev − dep gol; line ev sahibi açısından (−1 = ev −1)
  const frac = Math.round((Math.abs(line) % 1) * 100) / 100;
  if (frac === 0.25 || frac === 0.75) {
    const a = ahLine(diff, line - 0.25, sel), b = ahLine(diff, line + 0.25, sel);
    return { w: (a.w + b.w) / 2, v: (a.v + b.v) / 2 };
  }
  const adj = diff + line;
  if (adj === 0) return V;
  return (sel === '1') === adj > 0 ? W : L;
}

export function settle(mk, sel, line, r) {
  if (!r || r.fh == null || r.fa == null) return null;
  const { fh, fa } = r;
  const hasHt = r.hh != null && r.ha != null;
  const sh = hasHt ? fh - r.hh : null, sa = hasHt ? fa - r.ha : null;
  const tot = fh + fa;
  const yes = (b) => ((sel === 'Y') === b ? W : L);
  switch (mk) {
    case '1x2': return res3(fh, fa) === sel ? W : L;
    case 'ht1x2': return hasHt ? (res3(r.hh, r.ha) === sel ? W : L) : null;
    case '2h1x2': return hasHt ? (res3(sh, sa) === sel ? W : L) : null;
    case 'htft': return hasHt ? (`${res3(r.hh, r.ha)}/${res3(fh, fa)}` === sel ? W : L) : null;
    case 'dc': return sel.includes(res3(fh, fa)) ? W : L;
    case 'htdc': return hasHt ? (sel.includes(res3(r.hh, r.ha)) ? W : L) : null;
    case 'dnb': if (fh === fa) return V; return res3(fh, fa) === sel ? W : L;
    case 'ou': return ouLine(tot, line, sel);
    case 'htou': return hasHt ? ouLine(r.hh + r.ha, line, sel) : null;
    case '2hou': return hasHt ? ouLine(sh + sa, line, sel) : null;
    case 'hou': return ouLine(fh, line, sel);
    case 'aou': return ouLine(fa, line, sel);
    case 'btts': return yes(fh > 0 && fa > 0);
    case 'htbtts': return hasHt ? yes(r.hh > 0 && r.ha > 0) : null;
    case '2hbtts': return hasHt ? yes(sh > 0 && sa > 0) : null;
    case 'oe': return (sel === 'odd') === (tot % 2 === 1) ? W : L;
    case 'htoe': return hasHt ? ((sel === 'odd') === ((r.hh + r.ha) % 2 === 1) ? W : L) : null;
    case '2hoe': return hasHt ? ((sel === 'odd') === ((sh + sa) % 2 === 1) ? W : L) : null;
    case 'exg': case 'htexg': case '2hexg': {
      const g = mk === 'exg' ? tot : !hasHt ? null : mk === 'htexg' ? r.hh + r.ha : sh + sa;
      if (g == null) return null;
      if (sel.endsWith('+')) return g >= +sel.slice(0, -1) ? W : L;
      return g === +sel ? W : L;
    }
    case 'range': {
      if (sel.endsWith('+')) return tot >= +sel.slice(0, -1) ? W : L;
      const [a, b] = sel.split('-').map(Number);
      return tot >= a && tot <= b ? W : L;
    }
    case 'hsh': {
      if (!hasHt) return null;
      const a = r.hh + r.ha, b = sh + sa;
      return (a > b ? '1H' : a === b ? 'EQ' : '2H') === sel ? W : L;
    }
    case 'cs': case 'htcs': {
      const x = mk === 'cs' ? [fh, fa] : hasHt ? [r.hh, r.ha] : null;
      if (!x) return null;
      if (/^\d+-\d+$/.test(sel)) return sel === `${x[0]}-${x[1]}` ? W : L;
      return null; // "diğer skor" seçimlerinin kapsamı kaynağa göre değişir: sonuçlandırılmaz
    }
    case 'ah': return ahLine(fh - fa, line, sel);
    case 'htah': return hasHt ? ahLine(r.hh - r.ha, line, sel) : null;
    case 'eh': return res3(fh + line, fa) === sel ? W : L;
    case 'hteh': return hasHt ? (res3(r.hh + line, r.ha) === sel ? W : L) : null;
    case 'margin': {
      const d = fh - fa;
      if (sel === 'X') return d === 0 ? W : L;
      const side = sel[0], n = sel.slice(2);
      const dd = side === '1' ? d : -d;
      if (dd <= 0) return L;
      if (n.endsWith('+')) return dd >= +n.slice(0, -1) ? W : L;
      return dd === +n ? W : L;
    }
    case '1x2btts': return res3(fh, fa) === sel[0] && (sel[1] === 'Y') === (fh > 0 && fa > 0) ? W : L;
    case 'ht1x2btts': return hasHt ? (res3(r.hh, r.ha) === sel[0] && (sel[1] === 'Y') === (r.hh > 0 && r.ha > 0) ? W : L) : null;
    case '1x2ou': if (tot === line) return null; return res3(fh, fa) === sel[0] && (sel[1] === 'O') === tot > line ? W : L;
    case 'ht1x2ou': { if (!hasHt) return null; const t = r.hh + r.ha; if (t === line) return null; return res3(r.hh, r.ha) === sel[0] && (sel[1] === 'O') === t > line ? W : L; }
    case 'bttsou': if (tot === line) return null; return (sel[0] === 'Y') === (fh > 0 && fa > 0) && (sel[1] === 'O') === tot > line ? W : L;
    case 'cs_h': return yes(fa === 0);
    case 'cs_a': return yes(fh === 0);
    case 'wtn_h': return yes(fh > fa && fa === 0);
    case 'wtn_a': return yes(fa > fh && fh === 0);
    case 'wbh_h': return hasHt ? yes(r.hh > r.ha && sh > sa) : null;
    case 'wbh_a': return hasHt ? yes(r.ha > r.hh && sa > sh) : null;
    case 'weh_h': return hasHt ? yes(r.hh > r.ha || sh > sa) : null;
    case 'weh_a': return hasHt ? yes(r.ha > r.hh || sa > sh) : null;
    case 'sbh_h': return hasHt ? yes(r.hh > 0 && sh > 0) : null;
    case 'sbh_a': return hasHt ? yes(r.ha > 0 && sa > 0) : null;
    case 'qualify': return null; // uzatma/penaltı bilgisi yok
    case 'corners_ou': return r.hc != null && r.ac != null ? ouLine(r.hc + r.ac, line, sel) : null;
    case 'cards_ou': return r.hy != null && r.ay != null ? ouLine(r.hy + r.ay + (r.hr || 0) + (r.ar || 0), line, sel) : null;
    case 'first_team': case 'last_team': if (tot === 0) return sel === 'none' ? W : L; return null; // gol dakikası yok
    default: return null;
  }
}

/** Sonuçlandırılabilecek piyasalar (geçmiş testlerde kullanılabilir) */
export const SETTLEABLE = Object.keys(MARKETS).filter((k) => !k.startsWith('p_') && !['qualify', 'fg_time', 'first_team', 'last_team', 'margin_x'].includes(k));

/** Birim bahis kârı (o = ondalık oran) */
export function profit(o, s) {
  if (!s) return null;
  return s.w * (o - 1) - (1 - s.w - s.v);
}

export const resultLabel = (r) => (r?.fh == null ? '—' : `${r.fh}-${r.fa}${r.hh != null ? ` (İY ${r.hh}-${r.ha})` : ''}`);
