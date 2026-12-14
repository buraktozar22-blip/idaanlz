import { useEffect, useMemo, useState } from 'preact/hooks';
import { bookmarklet } from '../../../shared/nesine.js';
import { margin, fairProbs } from '../../../shared/odds.js';
import { importTransfer, nesStore, nesineFor, nesOdds, minIso } from '../nesine.js';
import { loadIndex } from '../data.js';
import { useAsync, Loading, Note, fmtO, trDateTime, ago } from './common.jsx';

const APP = location.origin + location.pathname;

/** #/nesine-al/<veri> : aktarımı al, kaydet, özet sayfasına geç */
export function NesineReceive({ raw }) {
  const [res, setRes] = useState(null);
  useEffect(() => {
    try { setRes({ ok: importTransfer(raw) }); } catch (e) { setRes({ err: e.message }); }
    history.replaceState(null, '', '#/nesine');
  }, []);
  if (!res) return <Loading text="Nesine verisi işleniyor…" />;
  return <Nesine just={res} />;
}

export function NesineWait() {
  return <Note>Nesine bülteni senin tarayıcında okunuyor… Bu sekme birkaç saniye içinde kendiliğinden güncellenir. Uzun sürerse Nesine sekmesine dönüp hata mesajı var mı bak.</Note>;
}

export function Nesine({ just }) {
  const idx = useAsync(() => loadIndex(), []);
  const [copied, setCopied] = useState(false);
  const store = nesStore();
  const code = useMemo(() => bookmarklet(APP), []);
  const last = store.imports[store.imports.length - 1];
  const nEv = Object.keys(store.ev).length;

  const matched = useMemo(() => {
    if (!idx.data) return null;
    const out = [], unsure = [];
    for (const m of idx.data.matches) {
      if (m.st !== 'upcoming' && m.st !== 'live') continue;
      const r = nesineFor(m, store);
      if (!r) continue;
      if (r.uncertain) { unsure.push([m, r.x]); continue; }
      out.push([m, r.x]);
    }
    out.sort((a, b) => (a[0].k < b[0].k ? -1 : 1));
    return { out, unsure };
  }, [idx.data, last?.t]);

  const copy = async () => { try { await navigator.clipboard.writeText(code); setCopied(true); } catch { setCopied('el'); } };

  return (
    <div>
      <h2>Nesine oranları (senin tarayıcından)</h2>
      {just?.ok && (just.ok.dup
        ? <Note kind="warn">Bu aktarım daha önce alınmış ({trDateTime(minIso(just.ok.t))}).</Note>
        : <Note kind="ok">Aktarım alındı: {just.ok.n} maç, {just.ok.nOdds.toLocaleString('tr-TR')} oran ({trDateTime(minIso(just.ok.t))}). Önceki aktarıma göre değişen oran: {just.ok.changed}.</Note>)}
      {just?.err && <Note kind="err">Aktarım okunamadı: {just.err}</Note>}

      <Note>
        Sunucumuz Nesine’ye bağlanmaz. Sen <b>www.nesine.com</b> sayfası açıkken “Nesine aktar” yer imine dokunduğunda, Nesine sayfasının zaten yüklediği bülten <b>senin tarayıcında</b> okunur ve buraya aktarılır.
        Veriler yalnızca bu telefonda saklanır, kimseyle paylaşılmaz. Oranlar <b>aktarma anındaki</b> oranlardır; anlık değildir. Ne kadar sık aktarırsan oran hareketi o kadar ayrıntılı görünür.
      </Note>

      <h3>Durum</h3>
      <p>{last ? <>Son aktarım: <b>{trDateTime(minIso(last.t))}</b> ({ago(minIso(last.t))}) · toplam {store.imports.length} aktarım · bu telefonda {nEv} Nesine maçı</> : <b>Henüz aktarım yapılmadı.</b>}</p>

      <h3>Kurulum (bir kere)</h3>
      <ol class="small">
        <li>Aşağıdaki <b>Kodu kopyala</b> düğmesine bas.</li>
        <li>Chrome’da bu sayfayı yer imlerine ekle (⋮ menü → ☆). Sonra ⋮ → Yer işaretleri → az önce eklenen yer imine uzun bas → <b>Düzenle</b>.</li>
        <li>Adını <b>Nesine aktar</b> yap; <b>URL</b> kutusundakini tamamen sil, kopyaladığın kodu yapıştır, kaydet.</li>
      </ol>
      <h3>Her kullanımda</h3>
      <ol class="small">
        <li>Chrome’da <b>www.nesine.com</b> sayfasını aç (iddaa/futbol bülteni).</li>
        <li>Adres çubuğuna dokun, <b>Nesine aktar</b> yaz; listede yer imi (yıldızlı) çıkınca ona dokun.</li>
        <li>Bu uygulama yeni sekmede açılır ve “Aktarım alındı” yazar.</li>
        <li><b>Otomatik yenileme:</b> İki sekme de açık kaldığı sürece Nesine sekmesi bülteni <b>5 dakikada bir</b> kendiliğinden yeniden okur ve buraya gönderir (Nesine sayfasının altında “Nesine aktar: … maç aktarıldı” yazar). Nesine sekmesini kapatınca durur. Android, uzun süre arka planda kalan sekmeleri duraklatabilir; o zaman Nesine sekmesine dönmen yeterli.</li>
      </ol>
      <p class="small muted">Samsung İnternet ve diğer tarayıcılarda da yer imi URL’sine kod yapıştırarak aynı şekilde çalışır. Nesine sayfa yapısını değiştirirse aktarım hata verebilir; hata mesajını bana ilet.</p>
      <button class="btn" onClick={copy}>{copied === true ? 'Kopyalandı ✓' : 'Kodu kopyala'}</button>
      {copied === 'el' && <textarea readOnly class="code" rows={4} onFocus={(e) => e.currentTarget.select()}>{code}</textarea>}

      <h3>Eşleşen maçlar</h3>
      {!nEv ? <p class="muted">Aktarım yapılınca Nesine maçları buradaki maçlarla eşleştirilir.</p>
        : idx.loading ? <Loading /> : !matched ? <p class="muted">Maç listesi yüklenemedi.</p> : (
          <div>
            <p class="small muted">{matched.out.length} maç eşleşti{matched.unsure.length ? `, ${matched.unsure.length} maç emin olunamadığı için eşleştirilmedi` : ''}. Eşleşme takım adı + başlama saati (±20 dk) ile yapılır; kadın/genç/rezerv takımlar ayrı tutulur.</p>
            <div class="tbl-wrap"><table class="tbl">
              <thead><tr><th>Maç</th><th>Nesine MS 1/X/2</th><th>Borsa</th><th>Nesine marjı</th></tr></thead>
              <tbody>
                {matched.out.map(([m, x]) => {
                  const o = nesOdds(x);
                  const n = ['1', 'X', '2'].map((s) => o[`1x2||${s}`]?.last[1] ?? null);
                  const e = ['1', 'X', '2'].map((s) => m.q?.exch?.[`1x2||${s}`]?.[1] ?? null);
                  return <tr><td><a href={`#/m/${m.id}`}>{m.h} – {m.a}</a><br /><small class="muted">{trDateTime(m.k)}</small></td>
                    <td>{n.map(fmtO).join(' / ')}</td><td>{e.every(Boolean) ? e.map(fmtO).join(' / ') : 'yok'}</td><td>{margin(n) == null ? '—' : `%${(margin(n) * 100).toFixed(1).replace('.', ',')}`}</td></tr>;
                })}
              </tbody>
            </table></div>
            {matched.unsure.length ? <details><summary class="small">Eşleştirilmeyen (belirsiz) maçlar</summary><ul class="small">{matched.unsure.map(([m, x]) => <li>{m.h} – {m.a} ↔ Nesine: {x.h} – {x.a}</li>)}</ul></details> : null}
          </div>
        )}
    </div>
  );
}

/** Maç detayındaki Nesine satırları için: key -> {o, t, first} */
export function nesineRows(f) {
  const r = nesineFor(f);
  if (!r) return null;
  if (r.uncertain) return { uncertain: r.x };
  return { x: r.x, o: nesOdds(r.x) };
}
export { fairProbs };
