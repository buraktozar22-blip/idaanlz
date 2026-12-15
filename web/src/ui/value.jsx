// Ana sayfa: iddaa'nın Avrupa adil oranına en yakın (veya üstünde) olduğu tercihler
import { useState } from 'preact/hooks';
import { fairProbs } from '../../../shared/odds.js';
import { selName } from '../../../shared/markets.js';
import { trDateTime, trDate, trTime } from '../../../shared/util.js';
import { fmtO } from './common.jsx';

const GROUPS = [
  { mk: '1x2', line: '', sels: ['1', 'X', '2'] },
  { mk: 'ht1x2', line: '', sels: ['1', 'X', '2'] },
  { mk: 'ou', line: '1.5', sels: ['O', 'U'] },
  { mk: 'ou', line: '2.5', sels: ['O', 'U'] },
  { mk: 'ou', line: '3.5', sels: ['O', 'U'] },
  { mk: 'btts', line: '', sels: ['Y', 'N'] },
  { mk: 'htft', line: '', sels: ['1/1', '1/X', '1/2', 'X/1', 'X/X', 'X/2', '2/1', '2/X', '2/2'], maxSum: 1.2 },
];

function ref(q, g) {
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

/** Tüm maç öncesi maçlarda iddaa tercihlerini Avrupa adil olasılığıyla karşılaştırır */
export function valueList(matches, now = Date.now()) {
  const out = [];
  for (const m of matches) {
    if (m.st !== 'upcoming' || Date.parse(m.k) < now || !m.q?.iddaa) continue;
    const add = (mk, line, sel, p, src) => {
      const io = m.q.iddaa[`${mk}|${line}|${sel}`]?.[1];
      if (io > 1 && p > 0) out.push({ m, mk, line, sel, io, p, fair: 1 / p, ev: io * p - 1, src });
    };
    for (const g of GROUPS) {
      const r = ref(m.q, g);
      if (!r) continue;
      g.sels.forEach((s, i) => add(g.mk, g.line, s, r.p[i], r.src));
      if (g.mk === '1x2') { // çifte şans: MS adil olasılıklarından
        const [a, x, b] = r.p;
        add('dc', '', '1X', a + x, r.src); add('dc', '', '12', a + b, r.src); add('dc', '', 'X2', x + b, r.src);
      }
    }
  }
  return out.sort((a, b) => b.ev - a.ev);
}

function dayLabel(k) {
  const d = trDate(k), t = trDate(new Date().toISOString()), y = trDate(new Date(Date.now() + 864e5).toISOString());
  const w = new Intl.DateTimeFormat('tr-TR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Istanbul' }).format(new Date(k));
  return d === t ? `Bugün · ${w}` : d === y ? `Yarın · ${w}` : w;
}

const pc = (x) => `${x >= 0 ? '+' : '−'}%${Math.abs(x * 100).toFixed(1).replace('.', ',')}`;

export function BestOdds({ matches }) {
  const [n, setN] = useState(10);
  const [by, setBy] = useState('time');
  const all = valueList(matches);
  if (!all.length) return null;
    // Saate göre: her maçın en iyi tercihi, başlama saatine göre
  const L = by === 'time'
    ? all.filter((r, i, a) => a.findIndex((x) => x.m.id === r.m.id) === i)
      .sort((a, b) => Date.parse(a.m.k) - Date.parse(b.m.k) || b.ev - a.ev)
    : all;
  const pos = all.filter((r) => r.ev >= 0).length;
  const avg = all.reduce((a, r) => a + r.ev, 0) / all.length;
  return (
    <div class="best">
      <h3>En iyi iddaa oranları</h3>
      <div class={`box ${pos ? 'ok' : 'warn'}`}>
        {pos ? <><b>{pos} tercihte</b> iddaa oranı Avrupa’nın adil oranından yüksek (yeşil). Garanti değildir; oran değişmiş veya Avrupa piyasası ince olabilir.</>
          : <>Şu an <b>Avrupa’dan yüksek iddaa oranı yok</b>. Aşağıdakiler iddaa’nın en az pay kestiği tercihler: {all.length} tercihin ortalaması {pc(avg)}, en iyileri bundan çok daha az kaybettirir. Değer çıkarsa yeşil görünür ("Değere göre" seçilince en üstte).</>}
      </div>
      <div class="chips">
        <button class={by === 'time' ? 'on' : ''} onClick={() => { setBy('time'); setN(10); }}>Saate göre (maç başına en iyi)</button>
        <button class={by === 'ev' ? 'on' : ''} onClick={() => { setBy('ev'); setN(10); }}>Değere göre (tümü)</button>
      </div>
      <div class="tbl-wrap"><table class="tbl best-tbl">
        <thead><tr><th>Maç</th><th>Tercih</th><th>iddaa</th><th>Adil</th><th>Değer</th></tr></thead>
        <tbody>
          {L.slice(0, n).map((r, i, a) => [
            by === 'time' && (i === 0 || trDate(a[i - 1].m.k) !== trDate(r.m.k)) ? <tr class="dayrow"><td colSpan={5}><b>{dayLabel(r.m.k)}</b></td></tr> : null,
            <tr onClick={() => (location.hash = `#/m/${r.m.id}`)}>
              <td><a href={`#/m/${r.m.id}`}>{r.m.h} – {r.m.a}</a><br /><small class="muted">{by === 'time' ? trTime(r.m.k) : trDateTime(r.m.k)}</small></td>
              <td>{selName(r.mk, r.sel, r.line === '' ? null : +r.line)}</td>
              <td><b>{fmtO(r.io)}</b></td>
              <td>{fmtO(r.fair)}</td>
              <td class={r.ev >= 0 ? 'up' : 'dn'}>{pc(r.ev)}</td>
            </tr>,
          ])}
        </tbody>
      </table></div>
      {n < L.length && <button class="more" onClick={() => setN(n + 20)}>Daha fazla göster ({L.length - n} kaldı)</button>}
      <small class="muted">Adil oran: Avrupa borsasının (yoksa Pinnacle) oranlarından bahisçi payı çıkarılarak bulunur. Değer: iddaa oranıyla 100 TL’lik bahsin uzun vadede ortalama kazanç/kaybı. Oranlar genelde 30–60 dakikada bir çekilir; anlık değildir.</small>
    </div>
  );
}
