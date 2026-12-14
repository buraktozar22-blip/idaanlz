// Maç sayfasının en üstündeki sade özet: oranlar, geçmiş, değerli mi?
import { fairProbs } from '../../../shared/odds.js';
import { fmtO } from './common.jsx';

const BLOCKS = [
  { mk: '1x2', line: '', sels: [['1', 'MS 1'], ['X', 'MS X'], ['2', 'MS 2']], hist: (d) => d && { '1': d.r['1'], X: d.r.X, '2': d.r['2'] } },
  { mk: 'ou', line: '2.5', sels: [['O', '2,5 Üst'], ['U', '2,5 Alt']], hist: (d) => d && { O: d.ou.O, U: d.ou.U } },
  { mk: 'btts', line: '', sels: [['Y', 'KG Var'], ['N', 'KG Yok']], hist: (d) => d && { Y: d.kg.Y, N: d.kg.N } },
];

const pct = (x) => `%${Math.round(x * 100)}`;

/** Avrupa referansı: borsa > Pinnacle > piyasa ortalaması (marjı çıkarılmış olasılık) */
function refProbs(q, mk, line, sels) {
  for (const [src, name] of [['exch', 'Avrupa borsası'], ['pin', 'Pinnacle'], ['avg', 'Avrupa ortalaması']]) {
    const os = sels.map(([s]) => q?.[src]?.[`${mk}|${line}|${s}`]?.[1]);
    const p = fairProbs(os);
    if (p) {
      const sum = os.reduce((a, o) => a + 1 / o, 0);
      if (src === 'exch' && (sum > 1.08 || sum < 0.97)) continue; // ince/tutarsız borsa fiyatı
      return { p, src: name };
    }
  }
  return null;
}

export function Ozet({ f }) {
  const q = f.q || {};
  const d = f.simD;
  const rows = [];
  for (const b of BLOCKS) {
    const ref = refProbs(q, b.mk, b.line, b.sels);
    const h = b.hist(d);
    b.sels.forEach(([s, label], i) => {
      const io = q.iddaa?.[`${b.mk}|${b.line}|${s}`]?.[1] ?? null;
      const p = ref ? ref.p[i] : null;
      const fair = p ? 1 / p : null;
      const ev = io && p ? io * p - 1 : null; // iddaa oranıyla 1 birimlik beklenen kazanç
      rows.push({ label, io, fair, p, ev, ref: ref?.src, hp: h && d.n ? h[s] / d.n : null });
    });
  }
  const withEv = rows.filter((r) => r.ev != null);
  const good = withEv.filter((r) => r.ev >= 0.02).sort((a, b) => b.ev - a.ev);
  const avgEv = withEv.length ? withEv.reduce((a, r) => a + r.ev, 0) / withEv.length : null;
  const hasI = rows.some((r) => r.io), hasRef = rows.some((r) => r.p);

  return (
    <div class="ozet">
      <h3>Özet</h3>
      <div class={`box ${good.length ? 'ok' : 'warn'}`}>
        <b>Sonuç: </b>
        {!hasI ? 'Bu maç iddaa bülteninde yok; iddaa oranı karşılaştırılamıyor.'
          : !hasRef ? 'Avrupa oranı yok; iddaa oranının değerli olup olmadığı hesaplanamıyor.'
          : good.length ? <>iddaa’da Avrupa’ya göre <b>daha yüksek oran</b> görünen tercih: {good.map((r) => <b>{r.label} ({fmtO(r.io)}, beklenen {r.ev >= 0 ? '+' : ''}{Math.round(r.ev * 100)}%)</b>).reduce((a, x) => [a, ', ', x])}. Bu bir garanti değildir; oran hareketi veya Avrupa tarafındaki ince piyasa da bu farkı yaratabilir.</>
          : <>Bu maçta iddaa’da <b>değerli oran yok</b>. iddaa oranları Avrupa’nın “adil” oranından düşük; bu maçın tercihleri ortalama <b>%{Math.round(-avgEv * 100)}</b> kaybettirecek şekilde fiyatlanmış (iddaa’nın payı).</>}
      </div>
      <div class="tbl-wrap"><table class="tbl ozet-tbl">
        <thead><tr><th></th><th>iddaa</th><th>Adil</th><th>Değer</th><th>Geçmiş</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr>
              <td>{r.label}</td>
              <td><b>{fmtO(r.io)}</b></td>
              <td>{r.fair ? <>{fmtO(r.fair)}<br /><small class="muted">{pct(r.p)}</small></> : '—'}</td>
              <td>{r.ev == null ? '—' : r.ev >= 0.02 ? <b class="up">+{Math.round(r.ev * 100)}% ✓</b> : r.ev > -0.02 ? <span>≈0</span> : <span class="dn">{Math.round(r.ev * 100)}%</span>}</td>
              <td>{r.hp == null ? '—' : pct(r.hp)}</td>
            </tr>
          ))}
        </tbody>
      </table></div>
      <p class="small muted">
        <b>Nasıl okunur:</b> <b>iddaa</b> = Nesine/Bilyoner/Misli’deki oran. <b>Adil</b> = Avrupa’nın gerçek ihtimal tahmini (altında yüzde olarak). <b>Değer</b> = 100 TL oynasan uzun vadede ortalama kaç TL kazanır/kaybeder (yeşil ✓ = iddaa oranı adil orandan yüksek, değerli). <b>Geçmiş</b> = oranları buna benzeyen eski maçlarda bu sonucun çıkma oranı. “Adil oran”, Avrupa’nın en keskin piyasasından ({rows.find((r) => r.ref)?.ref || 'yok'}) bahisçi payı çıkarılarak bulunan orandır. 
        {d ? <> “Geçmişte”: oranları bu maça benzeyen <b>{d.n.toLocaleString('tr-TR')}</b> eski maçta ({d.from?.slice(0, 4)}–{d.to?.slice(0, 4)}, football-data.co.uk) bu sonucun çıkma oranı.</> : <> Geçmiş: bu maç için yeterli benzer eski maç bulunamadı.</>}
        {' '}Kesin sonuç değildir.
      </p>
    </div>
  );
}
