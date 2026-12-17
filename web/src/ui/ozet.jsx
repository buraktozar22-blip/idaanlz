// Maç sayfasının en üstündeki sade özet: oranlar, geçmiş, değerli mi?
import { fairProbs } from '../../../shared/odds.js';
import { fmtO } from './common.jsx';
import { oneri, SUZGEC_TEST, ADAY_TEST } from '../../../shared/suzgec.js';
import { selName } from '../../../shared/markets.js';
import { EslesBox } from './esles.jsx';

const BLOCKS = [
  { mk: '1x2', line: '', sels: [['1', 'MS 1'], ['X', 'MS X'], ['2', 'MS 2']], hist: (d) => d && { '1': d.r['1'], X: d.r.X, '2': d.r['2'] } },
  { mk: 'ou', line: '2.5', sels: [['O', '2,5 Üst'], ['U', '2,5 Alt']], hist: (d) => d && { O: d.ou.O, U: d.ou.U } },
  { mk: 'btts', line: '', sels: [['Y', 'KG Var'], ['N', 'KG Yok']], hist: (d) => d && { Y: d.kg.Y, N: d.kg.N } },
  { mk: 'htft', line: '', maxSum: 1.2, sels: ['1/1', '1/X', '1/2', 'X/1', 'X/X', 'X/2', '2/1', '2/X', '2/2'].map((s) => [s, `İY/MS ${s}`]), hist: (d) => d?.htft && d.nHt ? { ...Object.fromEntries(Object.entries(d.htft)), _n: d.nHt } : null },
];

const pct = (x) => `%${Math.round(x * 100)}`;

/** Avrupa referansı: borsa > Pinnacle > piyasa ortalaması (marjı çıkarılmış olasılık) */
function refProbs(q, mk, line, sels, maxSum = 1.08) {
  for (const [src, name] of [['exch', 'Avrupa borsası'], ['pin', 'Pinnacle'], ['avg', 'Avrupa ortalaması']]) {
    const os = sels.map(([s]) => q?.[src]?.[`${mk}|${line}|${s}`]?.[1]);
    const p = fairProbs(os);
    if (p) {
      const sum = os.reduce((a, o) => a + 1 / o, 0);
      if (src === 'exch' && (sum > maxSum || sum < 0.97)) continue; // ince/tutarsız borsa fiyatı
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
    const ref = refProbs(q, b.mk, b.line, b.sels, b.maxSum);
    const h = b.hist(d);
    b.sels.forEach(([s, label], i) => {
      const io = q.iddaa?.[`${b.mk}|${b.line}|${s}`]?.[1] ?? null;
      const p = ref ? ref.p[i] : null;
      const fair = p ? 1 / p : null;
      const ev = io && p ? io * p - 1 : null; // iddaa oranıyla 1 birimlik beklenen kazanç
      if (b.mk === 'htft' && !io && !p && !h) return;
      rows.push({ label, io, fair, p, ev, ref: ref?.src, hp: h && (h._n || d.n) ? (h[s] || 0) / (h._n || d.n) : null });
    });
  }
  const alts = d?.htft && d.nHt >= 30 ? Object.entries(d.htft).filter(([k]) => k !== '1/1' && k !== '2/2').map(([k, v]) => ({ k, p: v / d.nHt, io: q.iddaa?.[`htft||${k}`]?.[1] ?? null })).sort((a, b) => b.p - a.p) : [];
  const alt = alts[0];
  const withEv = rows.filter((r) => r.ev != null);
  const good = withEv.filter((r) => r.ev >= 0.02).sort((a, b) => b.ev - a.ev);
  const avgEv = withEv.length ? withEv.reduce((a, r) => a + r.ev, 0) / withEv.length : null;
  const hasI = rows.some((r) => r.io), hasRef = rows.some((r) => r.p);

  const upcoming = f.st === 'upcoming' && Date.parse(f.k) > Date.now();
  const sz = oneri(q);
  const oyna = (x) => (x.ik ? `iddaa.com ${fmtO(x.ik)} · Nesine ${fmtO(x.nes)}` : `iddaa ${fmtO(x.io)}`);
  const nm = (x) => selName(x.mk, x.sel, x.line === '' ? null : +x.line);
  return (
    <div class="ozet">
      <h3>Özet</h3>
      {hasI && hasRef ? <div class={`box ${sz?.kind === 'deger' ? 'ok' : sz ? 'info' : 'warn'} suzgec`}>
        <b>Tek öneri (süzgeç){upcoming ? '' : ' — maç başladı/bitti, son çekilen oranlarla'}: </b>
        {sz?.kind === 'deger' ? <>🎯 <b>{nm(sz)}</b> — <b>{oyna(sz)}</b>, tutma ihtimali <b>%{Math.round(sz.p * 100)}</b>. <b class="up">Değerli</b>: iddaa oranı Avrupa’nın adil oranından ({fmtO(sz.fair)}) yüksek, +%{Math.round(sz.ev * 100)}. Bu maçta oynanacak tek tercih budur.<br /><small class="muted">Bu kural geçmişte {SUZGEC_TEST.n} öneride %{Math.round(SUZGEC_TEST.hit * 100)} tuttu, ortalama oran {fmtO(SUZGEC_TEST.odds)}, uzun vadede küçük artı. Böyle değerli oran iddaa’da nadirdir.</small></>
          : sz ? <>👉 <b>{nm(sz)}</b> — <b>{oyna(sz)}</b>, tutma ihtimali <b>%{Math.round(sz.p * 100)}</b> (adil oran {fmtO(sz.fair)}). Bu maçta tutma ihtimali en az %40 ve oranı en az 1,50 olan tercihler içinde iddaa’nın en az pay kestiği budur. <b>Değerli değil</b>: iddaa adil orandan %{Math.round(-sz.ev * 100)} eksik veriyor.<br /><small class="muted">Bu kural geçmişte {ADAY_TEST.n.toLocaleString('tr-TR')} öneride %{Math.round(ADAY_TEST.hit * 100)} tuttu (ortalama oran {fmtO(ADAY_TEST.odds)}); her 2 öneriden yaklaşık 1’i yatar. iddaa’nın payı yüzünden uzun vadede kayıptır.</small></>
          : <>⛔ <b>Pas.</b> Bu maçta tutma ihtimali %40’ın üstünde ve iddaa oranı 1,50 ve üstü olan tercih yok.</>}
        <br /><small class="muted">Diğer modların sonuçları aşağıda bilgi içindir; hepsini birden oynamak hatayı çoğaltır. Canlı karne Sistemler sayfasında.</small>
      </div> : null}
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
      <EslesBox es={f.es} />
      {alt ? <div class="box info"><b>1/1 ve 2/2 dışında en olası İY/MS: {alt.k}</b> — benzer {d.nHt.toLocaleString('tr-TR')} eski maçta %{Math.round(alt.p * 100)} (adil oran {fmtO(1 / alt.p)}{alt.io ? <>, iddaa {fmtO(alt.io)} → {alt.io * alt.p >= 1 ? <b class="up">değerli (+%{Math.round((alt.io * alt.p - 1) * 100)})</b> : <span class="dn">değersiz ({Math.round((alt.io * alt.p - 1) * 100)}%)</span>}</> : ''}). {alts.length > 1 ? <>Sonraki: {alts.slice(1, 3).map((x) => `${x.k} %${Math.round(x.p * 100)}`).join(', ')}. </> : null}<small class="muted">Not: 56 bin maçlık testte ilk yarı eğilimi, gol beklentisi, lig ve takım geçmişi bu sonuçları MS oranlarından daha iyi tahmin etmedi; bu yüzde yalnızca oranlara dayanır.</small></div> : null}
      {d?.sc?.length ? <div class="box info"><b>Benzer {d.n.toLocaleString('tr-TR')} eski maçta en sık skorlar:</b> {d.sc.map(([k, v]) => `${k} (%${Math.round((v / d.n) * 100)})`).join(' · ')}</div> : null}
      <p class="small muted">
        <b>Nasıl okunur:</b> <b>iddaa</b> = Nesine/Bilyoner/Misli’deki oran. <b>Adil</b> = Avrupa’nın gerçek ihtimal tahmini (altında yüzde olarak). <b>Değer</b> = 100 TL oynasan uzun vadede ortalama kaç TL kazanır/kaybeder (yeşil ✓ = iddaa oranı adil orandan yüksek, değerli). <b>Geçmiş</b> = oranları buna benzeyen eski maçlarda bu sonucun çıkma oranı. “Adil oran”, Avrupa’nın en keskin piyasasından ({rows.find((r) => r.ref)?.ref || 'yok'}) bahisçi payı çıkarılarak bulunan orandır. 
        {d ? <> “Geçmişte”: oranları bu maça benzeyen <b>{d.n.toLocaleString('tr-TR')}</b> eski maçta ({d.from?.slice(0, 4)}–{d.to?.slice(0, 4)}, football-data.co.uk) bu sonucun çıkma oranı.</> : <> Geçmiş: bu maç için yeterli benzer eski maç bulunamadı.</>}
        {' '}Kesin sonuç değildir.
      </p>
    </div>
  );
}
