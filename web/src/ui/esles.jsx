// Oran eşleştirme (kullanıcının sistemi): ana sayfa listesi ve maç sayfası kutusu
import { useState } from 'preact/hooks';
import { agLabel } from '../../../shared/esles.js';
import { trDate, trTime } from '../../../shared/util.js';
import { fmtO } from './common.jsx';
import { dayLabel } from './value.jsx';

const odd = (x) => (x.io ? <b>{fmtO(Math.max(x.io, x.ik || 0))}</b> : <small class="muted">iddaa’da yok</small>);
const curTxt = (es) => Object.entries(es.cur || {}).map(([k, v]) => `${k} ${fmtO(v)}`).join(' · ');

function TestNote({ pool }) {
  return (
    <details class="small"><summary>Bu sistem nasıl çalışıyor?</summary>
      <p>iddaa oranı, iddaa’nın kendi eski oranlarıyla karşılaştırılır (Nesine/bayi oranı). Karşılaştırılan oranlar: MS 1-0-2, handikaplı MS 1-0-2, 2,5 Alt/Üst, KG Var/Yok, İY/MS (9 seçenek), İY 1-0-2, 1,5 Alt/Üst, İY 1,5 Alt/Üst. Sabit bir üçlü yoktur: hangileri olursa olsun <b>en az 3 oranı</b> tutan bitmiş maçlar alınır. 2’den fazla maç çıkarsa en az 4, 5… oran tutması istenir (2 maçın altına inmeden). Önce birebir aynı oran aranır, en az 2 maç çıkmazsa ±0,01 pay verilir.</p>
      <p>Arşiv: uygulamanın 14 Aralık 2026’dan beri kaydettiği, sonucu belli iddaa maçları{pool ? <> (şu an <b>{pool.toLocaleString('tr-TR')}</b> maç)</> : null}. Her gün yüzlerce maç eklenir; arşiv büyüdükçe eşleşme artar. Arşiv yeni olduğu için bu sistemin geçmiş testi yok; gerçek sonuçları Sistemler → Karne’de “Oran eşleştirme” satırında.</p>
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
      <div class="box info">iddaa oranları, iddaa’nın eski maçlarının oranlarıyla karşılaştırılır (MS, handikap, 2,5 Alt/Üst, KG, İY/MS, İY, 1,5 ve İY 1,5 Alt/Üst). Hangileri olursa olsun <b>en az 3 oranı</b> tutan maçlar alınır; 2’den fazla maç varsa 4, 5… oran istenir. Önce <b>birebir aynı</b>, yoksa <b>±0,01</b>. Eşleşen eski maçların <b>hepsinde</b> aynı çıkan sonuçlar gösterilir. {L.length} maçta ortak sonuç var.</div>
      <div class="tbl-wrap"><table class="tbl best-tbl">
        <thead><tr><th>Maç</th><th>Eşleşen eski maçların hepsinde</th></tr></thead>
        <tbody>{L.slice(0, n).map((m, i, a) => [
          i === 0 || trDate(a[i - 1].k) !== trDate(m.k) ? <tr class="dayrow"><td colSpan={2}><b>{dayLabel(m.k)}</b></td></tr> : null,
          <tr onClick={() => (location.hash = `#/m/${m.id}`)}>
            <td><a href={`#/m/${m.id}`}>{m.h} – {m.a}</a><br /><small class="muted">{trTime(m.k)} · {m.es.n} eşleşen maç ({m.es.lv.join(', ')}; {m.es.tolTxt || '±0,01'})</small></td>
            <td>{[...m.es.ag].sort((a, b) => !!b.io - !!a.io).map((x) => <span class="agchip">{agLabel(x)} {odd(x)}</span>)}</td>
          </tr>,
        ])}</tbody>
      </table></div>
      {n < L.length && <button class="more" onClick={() => setN(n + 20)}>Daha fazla göster ({L.length - n} kaldı)</button>}
      <TestNote pool={(L[0] || {}).es?.pool} />
    </div>
  );
}

export function EslesBox({ es }) {
  if (!es) return null;
  return (
    <div class="box info esles">
      <b>Oran eşleştirme: </b>
      {es.n < 2 ? <>arşivde ({(es.pool || 0).toLocaleString('tr-TR')} bitmiş iddaa maçı) en az 3 oranı tutan en az 2 maç bulunamadı. Arşiv büyüdükçe eşleşme çıkabilir.</> : <>
        {es.tolTxt === 'birebir aynı' ? <b>birebir aynı</b> : '±0,01 içinde'} <b>{es.lv.join(', ')}</b> tutan <b>{es.n} eski maç</b> bulundu.{' '}
        {es.ag.length ? <>Hepsinde aynı çıkanlar: {es.ag.map((x) => <span class="agchip">{agLabel(x)} {odd(x)}</span>)}</> : 'Bu maçların hepsinde ortak çıkan sonuç yok.'}
        <details class="small" open><summary>Eşleşen maçlar ve tutan oranlar</summary>
          <ul>{es.ms.map((x) => <li>{x.d} · {x.h} – {x.a} <b>{x.sc}</b>{x.ht ? ` (İY ${x.ht})` : ''} <small class="muted">{x.lg}</small>{x.mt ? <><br /><small>tutan oranlar: {x.mt.join(' · ')}</small></> : null}</li>)}</ul>
        </details>
      </>}
      <TestNote pool={es.pool} />
    </div>
  );
}
