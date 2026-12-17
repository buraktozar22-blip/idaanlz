// Oran eşleştirme (kullanıcının sistemi): ana sayfa listesi ve maç sayfası kutusu
import { useState } from 'preact/hooks';
import { agLabel, ESLES_TEST } from '../../../shared/esles.js';
import { trDate, trTime } from '../../../shared/util.js';
import { fmtO } from './common.jsx';
import { dayLabel } from './value.jsx';

const odd = (x) => (x.io ? <b>{fmtO(Math.max(x.io, x.ik || 0))}</b> : <small class="muted">iddaa’da yok</small>);
const curTxt = (es) => Object.entries(es.cur || {}).map(([k, v]) => `${k} ${fmtO(v)}`).join(' · ');

function TestNote() {
  return (
    <details class="small"><summary>Bu kural geçmişte ne yaptı?</summary>
      <p>Aynı kural (en az 2 oran, hangileri olursa olsun) 2023 ortasından sonraki 26.392 maçta, her maç yalnızca kendinden önceki maçlarla eşleştirilerek denendi (37 lig, Avrupa ortalama oranı):</p>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Sonuç</th><th>İşaret</th><th>Tuttu</th><th>100 TL’de</th></tr></thead>
        <tbody>{ESLES_TEST.map(([n, c, h, roi]) => <tr><td>{n}</td><td>{c.toLocaleString('tr-TR')}</td><td>%{Math.round(h * 100)}</td><td>{roi == null ? <small class="muted">oran yok</small> : <b class={roi >= 0 ? 'up' : 'dn'}>{Math.round(roi * 100)} TL</b>}</td></tr>)}</tbody></table></div>
      <p>Avrupa oranlarıyla bile MS’de, 2,5’te ve handikapta zarar etti; iddaa oranıyla zarar daha büyük olur. Canlı sonuçları Sistemler → Karne’de “Oran eşleştirme” satırında.</p>
    </details>
  );
}

export function EslesList({ matches }) {
  const [n, setN] = useState(10);
  const L = matches.filter((m) => m.st === 'upcoming' && Date.parse(m.k) > Date.now() && m.es?.ag?.length).sort((a, b) => Date.parse(a.k) - Date.parse(b.k));
  if (!L.length) return null;
  return (
    <div class="best esles">
      <h3>Oran eşleştirme</h3>
      <div class="box info">Oranları ±0,01 içinde aynı olan eski maçlar bulunur. Sabit bir sıra yok: MS 1, MS 0, MS 2, 2,5 Üst, 2,5 Alt ve handikap oranlarından <b>hangileri olursa olsun en az 2’si</b> tutan maçlar alınır. Eşleşen maç 4’ten fazlaysa en az 3, sonra 4… oran tutması istenir (2 maçın altına düşmeden). Eşleşen eski maçların <b>hepsinde</b> aynı çıkan sonuçlar gösterilir. {L.length} maçta ortak sonuç var.</div>
      <div class="tbl-wrap"><table class="tbl best-tbl">
        <thead><tr><th>Maç</th><th>Eşleşen eski maçların hepsinde</th></tr></thead>
        <tbody>{L.slice(0, n).map((m, i, a) => [
          i === 0 || trDate(a[i - 1].k) !== trDate(m.k) ? <tr class="dayrow"><td colSpan={2}><b>{dayLabel(m.k)}</b></td></tr> : null,
          <tr onClick={() => (location.hash = `#/m/${m.id}`)}>
            <td><a href={`#/m/${m.id}`}>{m.h} – {m.a}</a><br /><small class="muted">{trTime(m.k)} · {m.es.n} eşleşen maç ({m.es.lv.join(', ')} tuttu)</small></td>
            <td>{[...m.es.ag].sort((a, b) => !!b.io - !!a.io).map((x) => <span class="agchip">{agLabel(x)} {odd(x)}</span>)}</td>
          </tr>,
        ])}</tbody>
      </table></div>
      {n < L.length && <button class="more" onClick={() => setN(n + 20)}>Daha fazla göster ({L.length - n} kaldı)</button>}
      <TestNote />
    </div>
  );
}

export function EslesBox({ es }) {
  if (!es) return null;
  return (
    <div class="box info esles">
      <b>Oran eşleştirme: </b>
      {es.n < 2 ? <>bu oranlarla (±0,01) en az 2 eski maç bulunamadı.</> : <>
        Bu maçın oranları: {curTxt(es)} (kaynak: {es.src}). Bunlardan <b>{es.lv.join(', ')}</b> ±0,01 içinde tutan <b>{es.n} eski maç</b> bulundu.{' '}
        {es.ag.length ? <>Hepsinde aynı çıkanlar: {es.ag.map((x) => <span class="agchip">{agLabel(x)} {odd(x)}</span>)}</> : 'Bu maçların hepsinde ortak çıkan sonuç yok.'}
        <details class="small"><summary>Eşleşen maçlar</summary>
          <ul>{es.ms.map((x) => <li>{x.d} · {x.h} – {x.a} <b>{x.sc}</b>{x.ht ? ` (İY ${x.ht})` : ''} <small class="muted">{x.lg}{x.mt ? ` · tutan: ${x.mt.join(', ')}` : ''}</small></li>)}</ul>
        </details>
      </>}
      <TestNote />
    </div>
  );
}
