// Ana sayfa: iddaa'nın Avrupa adil oranına en yakın (veya üstünde) olduğu tercihler
import { useState } from 'preact/hooks';
import { candidates, oneri, SUZGEC_TEST, ADAY_TEST } from '../../../shared/suzgec.js';
import { selName } from '../../../shared/markets.js';
import { trDateTime, trDate, trTime } from '../../../shared/util.js';
import { fmtO } from './common.jsx';

/** Tüm maç öncesi maçlarda iddaa tercihlerini Avrupa adil olasılığıyla karşılaştırır */
export function valueList(matches, now = Date.now()) {
  const out = [];
  for (const m of matches) {
    if (m.st !== 'upcoming' || Date.parse(m.k) < now || !m.q?.iddaa) continue;
    for (const c of candidates(m.q)) out.push({ m, ...c });
  }
  return out.sort((a, b) => b.ev - a.ev);
}

export function dayLabel(k) {
  const d = trDate(k), t = trDate(new Date().toISOString()), y = trDate(new Date(Date.now() + 864e5).toISOString());
  const w = new Intl.DateTimeFormat('tr-TR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Istanbul' }).format(new Date(k));
  return d === t ? `Bugün · ${w}` : d === y ? `Yarın · ${w}` : w;
}

const pc = (x) => `${x >= 0 ? '+' : '−'}%${Math.abs(x * 100).toFixed(1).replace('.', ',')}`;

export function BestOdds({ matches }) {
  const [n, setN] = useState(10);
  const all = valueList(matches);
  const sz = matches.filter((m) => m.st === 'upcoming' && Date.parse(m.k) > Date.now() && m.q?.iddaa).map((m) => { const x = oneri(m.q); return x && { m, ...x }; }).filter(Boolean).sort((a, b) => Date.parse(a.m.k) - Date.parse(b.m.k));
  const [by, setBy] = useState(sz.length ? 'sz' : 'time');
  if (!all.length) return null;
    // Saate göre: her maçın en iyi tercihi, başlama saatine göre
  const L = by === 'sz' ? sz : by === 'time'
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
      {by === 'sz' ? <div class="box info"><b>Tek öneri</b>: her maç için en fazla 1 tercih (tutma ihtimali en az %40, iddaa oranı en az 1,50). ✓ = değerli (iddaa adil orandan yüksek; geçmişte %{Math.round(SUZGEC_TEST.hit * 100)} tuttu, ort. oran {fmtO(SUZGEC_TEST.odds)}). Diğerleri “aday”: geçmişte %{Math.round(ADAY_TEST.hit * 100)} tuttu, ort. oran {fmtO(ADAY_TEST.odds)}; iddaa payı yüzünden uzun vadede kayıp. Her 2 öneriden yaklaşık 1’i yatar; bu normaldir.</div> : null}
      <div class="chips">
        <button class={by === 'sz' ? 'on' : ''} onClick={() => { setBy('sz'); setN(10); }}>Tek öneri ({sz.length})</button>
        <button class={by === 'time' ? 'on' : ''} onClick={() => { setBy('time'); setN(10); }}>Saate göre (maç başına en iyi)</button>
        <button class={by === 'ev' ? 'on' : ''} onClick={() => { setBy('ev'); setN(10); }}>Değere göre (tümü)</button>
      </div>
      <div class="tbl-wrap"><table class="tbl best-tbl">
        <thead><tr><th>Maç</th><th>Tercih</th><th>iddaa</th><th>Adil</th><th>{by === 'sz' ? 'Tutma' : 'Değer'}</th></tr></thead>
        <tbody>
          {L.slice(0, n).map((r, i, a) => [
            by !== 'ev' && (i === 0 || trDate(a[i - 1].m.k) !== trDate(r.m.k)) ? <tr class="dayrow"><td colSpan={5}><b>{dayLabel(r.m.k)}</b></td></tr> : null,
            <tr onClick={() => (location.hash = `#/m/${r.m.id}`)}>
              <td><a href={`#/m/${r.m.id}`}>{r.m.h} – {r.m.a}</a><br /><small class="muted">{by !== 'ev' ? trTime(r.m.k) : trDateTime(r.m.k)}</small></td>
              <td>{selName(r.mk, r.sel, r.line === '' ? null : +r.line)}</td>
              <td><b>{fmtO(r.io)}</b>{r.ik && r.nes ? <><br /><small class="muted">{r.where === 'iddaa.com' ? `Nesine ${fmtO(r.nes)}` : 'Nesine'}</small></> : null}</td>
              <td>{fmtO(r.fair)}</td>
              {by === 'sz' ? <td>%{Math.round(r.p * 100)}<br /><small class={r.kind === 'deger' ? 'up' : 'dn'}>{r.kind === 'deger' ? '✓ ' : ''}{pc(r.ev)}</small></td> : <td class={r.ev >= 0 ? 'up' : 'dn'}>{pc(r.ev)}</td>}
            </tr>,
          ])}
        </tbody>
      </table></div>
      {n < L.length && <button class="more" onClick={() => setN(n + 20)}>Daha fazla göster ({L.length - n} kaldı)</button>}
      <small class="muted">Adil oran: Avrupa borsasının (yoksa Pinnacle) oranlarından bahisçi payı çıkarılarak bulunur. Değer: iddaa oranıyla 100 TL’lik bahsin uzun vadede ortalama kazanç/kaybı. Oranlar genelde 15–30 dakikada bir çekilir; anlık değildir.</small>
    </div>
  );
}
