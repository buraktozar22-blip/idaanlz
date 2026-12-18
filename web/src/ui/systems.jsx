import { useState } from 'preact/hooks';
import { loadHistMany, loadIndex, loadSignals, userSystems, HIST_MAIN, HIST_ALL } from '../data.js';
import { BUILTIN, ORIGIN_TR, condText, SRC_TR, decisionTime } from '../../../shared/systems.js';
import { makePool, backtest, MULTI_TEST_NOTE } from '../../../shared/analysis.js';
import { marketName, MARKETS, selName } from '../../../shared/markets.js';
import { useAsync, Loading, ErrorBox, Note, Badge, Section, fmtO, fmtP, trDateTime, pickName } from './common.jsx';

export const allSystems = () => [...BUILTIN, ...userSystems.all()];

function SysCard({ s }) {
  return (
    <a class="card sys" href={`#/sistem/${s.id}`}>
      <div><b>{s.name}</b></div>
      <div><Badge kind={s.origin}>{ORIGIN_TR[s.origin]}</Badge> {s.kind === 'blocked' ? <Badge kind="warn">Çalıştırılamıyor</Badge> : null}</div>
      <div class="small muted">Piyasalar: {s.markets.map(marketName).join(', ')}</div>
    </a>
  );
}

export function SystemsList() {
  const idx = useAsync(() => loadIndex(), []);
  const user = userSystems.all();
  return (
    <div>
      <Note>
        <b>Sistem Kütüphanesi.</b> “Doğrulanmış dış kaynak” sistemleri internette bulunup sayfası gerçekten okunan eski iddaa Excel/forum yöntemleridir; kaynak bağlantısı ve alıntısı kartta. Kaynakta yazmayan kısımlar “UYGULAMA YORUMU” olarak ayrıca belirtilir. “ÖRNEK” sistemler bu uygulamada oluşturulmuş matematiksel kurallardır; başarı iddiası yoktur. Excel dosyası yüklemek zorunlu değildir.
      </Note>
      <Section title={`Dış kaynaklı sistemler (${BUILTIN.filter((s) => s.origin === 'dis').length})`}>{BUILTIN.filter((s) => s.origin === 'dis').map((s) => <SysCard s={s} />)}</Section>
      <Section title={`Örnek matematiksel kurallar (${BUILTIN.filter((s) => s.origin === 'ornek').length})`}>{BUILTIN.filter((s) => s.origin === 'ornek').map((s) => <SysCard s={s} />)}</Section>
      <Section title={`Benim sistemlerim (${user.length})`}>
        {user.map((s) => <SysCard s={s} />)}
        <a class="btn" href="#/sistem-yeni">+ Yeni sistem kur</a>
        <p class="small muted">Kendi sistemleriniz bu telefonun tarayıcısında saklanır; maç listesinde sayfa açıkken hesaplanır.</p>
      </Section>
      <Section title="İncelenip eklenemeyen kaynaklar" open={false}>
        <ul class="small">
          <li><a href="https://forum.donanimhaber.com/iy-ms-excel-turk-yapimi--119946474" target="_blank" rel="noopener">DonanımHaber “İY/MS Excel (Türk yapımı)”</a>: dosya bağlantısı ölü, formüller paylaşılmamış; kural uydurulmadı.</li>
          <li><a href="https://iddaaexcelindir.blogspot.com/" target="_blank" rel="noopener">iddaaexcelindir.blogspot.com</a>: indirmeler reklamlı link kısaltıcı arkasında; geçiş sayfaları atlatılmadı, dosyalar incelenemedi.</li>
          <li>excel.web.tr “iddaa oran analizi”: site bot koruması döndürdü; koruma aşılmadı.</li>
          <li>Kaynaklarda “şike/banko” iddiası taşıyan sistemler kullanılmadı.</li>
        </ul>
      </Section>
      <Section title="Karne: hangi sistem gerçekte ne yaptı?">
        {idx.data ? <Karne months={idx.data.signals || []} /> : <Loading />}
      </Section>
      <Section title="Kayıtlı işaretler (canlı takip)" open={false}>
        {idx.data ? <SignalLog months={idx.data.signals || []} /> : <Loading />}
      </Section>
    </div>
  );
}

const SZ_NAME = 'Tek öneri: değerli (süzgeç)';
const SZA_NAME = 'Tek öneri: aday (değerli yok, en az kesilen)';

/** Her sistemin canlı kaydı: yalnızca maçtan önce kaydedilmiş ve sonradan değiştirilmemiş işaretler */
function Karne({ months }) {
  const st = useAsync(() => Promise.all(months.map((m) => loadSignals(m).catch(() => ({})))), [months.join()]);
  if (!months.length) return <Note kind="warn">Henüz kayıtlı işaret yok.</Note>;
  if (st.loading) return <Loading />;
  const names = { ...Object.fromEntries(allSystems().map((x) => [x.id, x.name])), suzgec: SZ_NAME, 'suzgec-aday': SZA_NAME, esles: 'Oran eşleştirme — eski kural (Avrupa oranı, MS 1+MS 2; 18.12’de değişti)', 'esles-iddaa': 'Oran eşleştirme (iddaa arşivi, en az 3 oran)', 'dis-dh-iyms': 'Eski İY/MS takım sistemi (16.12’de kaldırıldı)' };
  const by = {};
  for (const L of st.data || []) for (const x of Object.values(L)) {
    const k = (by[x.sys] ||= { id: x.sys, n: 0, done: 0, w: 0, v: 0, pl: 0, so: 0, no: 0, wait: 0, vr: 0 });
    k.n++;
    if (!x.out) { if (x.res === undefined) k.wait++; continue; }
    k.done++; if (x.out.w === 1) k.w++; if (x.out.v === 1) k.v++;
    if (x.o) { k.no++; k.so += x.o; k.vr += x.o - 1; k.pl += x.out.w * (x.o - 1) - (1 - x.out.w - x.out.v); }
  }
  const rows = Object.values(by).sort((a, b) => ((b.id.startsWith('suzgec') ? 1 : 0) - (a.id.startsWith('suzgec') ? 1 : 0) || b.done - a.done));
  const p = (x) => `%${Math.round(x * 100)}`;
  return (
    <div>
      <p class="small">Toplayıcı her işareti maçtan önce, o anki oranla kaydeder; maç bitince sonuç eklenir. Burada geriye dönük test yok, yalnızca gerçekten önceden verilmiş işaretler var. Oran mümkünse iddaa oranıdır.</p>
      <div class="tbl-wrap"><table class="tbl">
        <thead><tr><th>Sistem</th><th>Sonuçlanan</th><th>Tuttu</th><th>Ort. oran</th><th>100 TL’de</th></tr></thead>
        <tbody>{rows.map((k) => (
          <tr class={k.id.startsWith('suzgec') ? 'hl' : ''}>
            <td>{k.id.startsWith('suzgec') ? <b>{names[k.id]}</b> : <small>{names[k.id] || k.id}</small>}<br /><small class="muted">{k.n} işaret, {k.wait} bekliyor</small></td>
            <td>{k.done}</td>
            <td>{k.done ? <b>{p(k.w / k.done)}</b> : '—'}</td>
            <td>{k.no ? fmtO(k.so / k.no) : '—'}</td>
            <td>{k.no ? <><b class={k.pl >= 0 ? 'up' : 'dn'}>{k.pl >= 0 ? '+' : '−'}{Math.abs(Math.round((k.pl / k.no) * 100))} TL</b><br /><small class="muted">şans payı ±{Math.round(2 * Math.sqrt(k.vr / k.no / k.no) * 100)}</small></> : '—'}</td>
          </tr>))}</tbody>
      </table></div>
      <Note kind="info"><b>Şans payı nasıl okunur:</b> “+8 TL, şans payı ±20” demek, sistem aslında hiçbir şey bilmese de sırf şansla −12 ile +28 arası bir sonuç görülebilir demektir. Sonuç bu aralığın içindeyse sistemin gerçekten işe yaradığı (veya yaramadığı) henüz söylenemez. Bir sistem ancak yüzlerce işaretten sonra bu aralığın dışında kalıcı artıda kalırsa ciddiye alınır.</Note>
      <Note kind="warn">50’den az sonuçlanmış işareti olan satırlar şans eseri iyi veya kötü görünebilir; karar için en az birkaç yüz işaret gerekir. Süzgeç ilk kez 16.12.2026’da kaydedilmeye başladı.</Note>
    </div>
  );
}

function SignalLog({ months, sysId }) {
  const [mon, setMon] = useState(months[months.length - 1]);
  const st = useAsync(() => (mon ? loadSignals(mon) : Promise.resolve({})), [mon]);
  if (!months.length) return <Note kind="warn">Henüz kayıtlı işaret yok. Toplayıcı her çalışmada maç öncesi işaretleri ilk görüldüğü zamanla kaydeder; sonuçlar maç bitince eklenir, işaret sonradan değiştirilmez.</Note>;
  if (st.loading) return <Loading />;
  if (st.error) return <ErrorBox error={st.error} />;
  let L = Object.values(st.data || {});
  if (sysId) L = L.filter((x) => x.sys === sysId);
  L.sort((a, b) => (a.k < b.k ? 1 : -1));
  const done = L.filter((x) => x.out);
  const w = done.filter((x) => x.out.w === 1).length, v = done.filter((x) => x.out.v === 1).length;
  const withO = done.filter((x) => x.o);
  const pl = withO.reduce((a, x) => a + (x.out.w * (x.o - 1) - (1 - x.out.w - x.out.v)), 0);
  const names = { ...Object.fromEntries(allSystems().map((s) => [s.id, s.name])), suzgec: SZ_NAME, 'suzgec-aday': SZA_NAME, esles: 'Oran eşleştirme — eski kural (Avrupa oranı, MS 1+MS 2; 18.12’de değişti)', 'esles-iddaa': 'Oran eşleştirme (iddaa arşivi, en az 3 oran)', 'dis-dh-iyms': 'Eski İY/MS takım sistemi (16.12’de kaldırıldı)' };
  return (
    <div>
      <div class="chips">{months.map((m) => <button class={m === mon ? 'on' : ''} onClick={() => setMon(m)}>{m}</button>)}</div>
      <p class="small">{L.length} işaret, {done.length} sonuçlandı: {w} kazandı, {done.length - w - v} kaybetti/kısmi, {v} iade. {withO.length ? `Kayıtlı oranla birim getiri: ${(pl / withO.length * 100).toFixed(1).replace('.', ',')}% (${withO.length} işaret)` : ''}</p>
      {done.length < 30 && L.length ? <Note kind="warn">Sonuçlanmış işaret sayısı az; yüzdeler anlamlı değildir.</Note> : null}
      <div class="tbl-wrap"><table class="tbl">
        <thead><tr><th>Maç</th>{!sysId && <th>Sistem</th>}<th>İşaret</th><th>Oran</th><th>Kayıt zamanı</th><th>Sonuç</th></tr></thead>
        <tbody>{L.slice(0, 300).map((x) => <tr><td><a href={`#/m/${x.m}~${x.k.slice(0, 7)}`}>{x.h} – {x.a}</a><br /><small>{trDateTime(x.k)}</small></td>{!sysId && <td><small>{names[x.sys] || x.sys}</small></td>}<td>{pickName(x.pick)}</td><td>{fmtO(x.o)}<br /><small>{x.oSrc}</small></td><td><small>{trDateTime(x.t)}</small></td><td>{x.out ? <b class={x.out.w === 1 ? 'up' : x.out.v === 1 ? '' : 'dn'}>{x.out.w === 1 ? 'Kazandı' : x.out.v === 1 ? 'İade' : x.out.w > 0 ? 'Yarım' : 'Kaybetti'}</b> : x.res === undefined ? 'bekliyor' : 'sonuçlanamadı'}<br /><small>{x.res ? `${x.res.fh}-${x.res.fa}` : ''}</small></td></tr>)}</tbody>
      </table></div>
    </div>
  );
}

function Stats({ s, label }) {
  if (!s) return null;
  return (
    <tr><td>{label}</td><td>{s.n}</td><td>{s.w}</td><td>{s.l}</td><td>{s.v + s.hw}</td><td>{fmtP(s.hit)}</td><td>{fmtO(s.avgOdds)}<br /><small>ima {fmtP(s.impliedHit)}</small></td><td>{s.roi == null ? <small>hesaplanmadı</small> : <b class={s.roi >= 0 ? 'up' : 'dn'}>{(s.roi * 100).toFixed(1).replace('.', ',')}%</b>}</td></tr>
  );
}

export function Backtest({ sys }) {
  const [leagues, setLeagues] = useState('main');
  const [from, setFrom] = useState('2019-07-01');
  const [run, setRun] = useState(0);
  const [prog, setProg] = useState('');
  const st = useAsync(async () => {
    if (!run) return null;
    const codes = leagues === 'main' ? HIST_MAIN : leagues === 'all' ? HIST_ALL : [leagues];
    const { files, failed } = await loadHistMany(codes, (d, n) => setProg(`${d}/${n} dosya`));
    setProg('hesaplanıyor…');
    await new Promise((r) => setTimeout(r, 30));
    const pool = makePool(files);
    const bt = backtest(sys, pool, { from, maxTargets: sys.kind === 'similar' ? 4000 : null });
    return { bt, failed, n: pool.rows.length };
  }, [run]);
  if (sys.kind === 'blocked') return <Note kind="warn">{sys.blocked}</Note>;
  const bt = st.data?.bt;
  return (
    <div>
      <div class="filters">
        <select value={leagues} onChange={(e) => setLeagues(e.currentTarget.value)}>
          <option value="main">22 ana Avrupa ligi (İY skoru, 2,5 A/Ü ve AH oranı var)</option>
          <option value="all">Tüm 38 lig (ek liglerde yalnızca MS kapanış oranı)</option>
          {HIST_ALL.map((c) => <option value={c}>{c}</option>)}
        </select>
        <select value={from} onChange={(e) => setFrom(e.currentTarget.value)}>{['2019-07-01', '2021-07-01', '2023-07-01', '2024-07-01', '2025-07-01'].map((d) => <option value={d}>{d.slice(0, 4)}’ten itibaren</option>)}</select>
        <button class="btn" onClick={() => setRun(run + 1)}>Geçmişte test et</button>
      </div>
      {st.loading && run ? <Loading text={`Geçmiş veri yükleniyor ${prog}`} /> : null}
      {st.error && <ErrorBox error={st.error} />}
      {bt && (
        <div>
          <p class="small">Kaynak: football-data.co.uk ({st.data.n.toLocaleString('tr')} maç yüklendi). Taranan: {bt.scanned.toLocaleString('tr')} maç, {bt.from} – {bt.to}. Karar anı: <b>{bt.when === 'close' ? 'kapanış (son kayıt)' : 'ön-kapanış oranı (football-data’nın Cuma/Salı topladığı oran; gerçek açılış değil)'}</b>. Getiri, işaretlenen seçimin aynı andaki gerçek oranıyla (piyasa ortalaması; oynanabilir tek bir fiyat değildir) birim bahis üzerinden hesaplanır.{sys.kind === 'similar' ? ' Benzerlik sistemlerinde hesaplama süresi için en son 4.000 maç test edilir; her maç için yalnızca daha önceki tarihli maçlar kullanılır.' : ''}</p>
          <div class="tbl-wrap"><table class="tbl">
            <thead><tr><th>Dönem</th><th>İşaret</th><th>Kazanan</th><th>Kaybeden</th><th>İade/yarım</th><th>İsabet</th><th>Ort. oran</th><th>Getiri</th></tr></thead>
            <tbody>
              <Stats s={bt.dev} label={`Geliştirme (< ${bt.splitDate})`} />
              <Stats s={bt.test} label={`Ayrılmış test (≥ ${bt.splitDate})`} />
              <Stats s={bt.all} label="Tümü" />
            </tbody>
          </table></div>
          <p class="small">Veri eksikliği nedeniyle çalıştırılamayan maç: {bt.na.toLocaleString('tr')}. {bt.all.n && bt.all.roi == null ? 'Bazı işaretlerde gerçek oran olmadığı için getiri hesaplanmadı.' : ''}</p>
          {bt.all.n < 100 && <Note kind="warn">Örneklem küçük ({bt.all.n} işaret).</Note>}
          <Note kind="warn">{MULTI_TEST_NOTE} Geçmiş başarı gelecekte de çalışacağının kanıtı değildir.</Note>
          <Section title={`Tüm işaretler (${bt.signals.length}, kaybedenler dahil)`} open={false}>
            <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Tarih</th><th>Maç</th><th>İşaret</th><th>Oran</th><th>Skor</th><th>Sonuç</th></tr></thead><tbody>
              {bt.signals.slice(-400).reverse().map((x) => <tr><td><small>{x.d}</small></td><td><small>{x.lg}</small> {x.h} – {x.a}</td><td>{pickName(x.pick)}</td><td>{fmtO(x.o)}</td><td>{x.sc}</td><td>{x.out == null ? 'sonuçlanamadı' : x.out.w === 1 ? <b class="up">K</b> : x.out.v === 1 ? 'İ' : x.out.w > 0 ? 'Y' : <b class="dn">X</b>}</td></tr>)}
            </tbody></table></div>
            {bt.signals.length > 400 ? <p class="small muted">Son 400 işaret gösteriliyor.</p> : null}
          </Section>
          {st.data.failed.length ? <Note kind="warn">Yüklenemeyen: {st.data.failed.map((x) => x[0]).join(', ')}</Note> : null}
        </div>
      )}
    </div>
  );
}

export function SystemDetail({ id }) {
  const s = allSystems().find((x) => x.id === id);
  const idx = useAsync(() => loadIndex(), []);
  if (!s) return <ErrorBox error={new Error('Sistem bulunamadı')} />;
  return (
    <div class="detail">
      <a href="#/sistemler" class="back">← Sistemler</a>
      <h2>{s.name}</h2>
      <div><Badge kind={s.origin}>{ORIGIN_TR[s.origin]}</Badge></div>
      {s.source && (
        <div class="box info small">
          <b>Kaynak:</b> <a href={s.source.url} target="_blank" rel="noopener">{s.source.site}</a> — {s.source.page}<br />
          {s.source.author ? <><b>Yazan:</b> {s.source.author}{s.source.date ? `, ${s.source.date}` : ''}<br /></> : null}
          <b>Kaynaktan alıntı:</b> {s.source.quote}<br />
          {(s.source.quotes || []).map((q) => <>{q}<br /></>)}
          {s.source.says ? <><b>Kaynak ne diyor:</b> {s.source.says}<br /></> : null}
          {s.source.missing ? <><b>Kaynakta olmayan:</b> {s.source.missing}<br /></> : null}
          {s.origin === 'ornek' ? <><b>Not:</b> Bu sistem kaynaktan esinlenen bir UYGULAMA UYARLAMASIDIR; kaynakta yazmayan kısımlar aşağıda “Koşullar”da belirtilmiştir.<br /></> : null}
          <b>Kontrol tarihi:</b> {s.source.checked} (sayfa bu tarihte gerçekten açılıp okundu)
        </div>
      )}
      <table class="kv">
        <tr><th>Kullanılan piyasalar</th><td>{s.markets.map(marketName).join(', ')}</td></tr>
        <tr><th>Girdiler</th><td>{s.inputs}</td></tr>
        <tr><th>Hesaplama yöntemi</th><td>{s.method}</td></tr>
        <tr><th>Koşullar</th><td><ul>{(s.conditionsText || (s.conditions || []).map(condText)).map((c) => <li>{c}</li>)}</ul>{s.logic === 'OR' ? 'Koşullardan biri yeterli (VEYA)' : (s.conditions?.length > 1 ? 'Tüm koşullar sağlanmalı (VE)' : '')}</td></tr>
        <tr><th>İşaret ettiği</th><td>{s.pickText || (s.pick ? `${pickName({ ...s.pick, sel: s.pick.sel === 'FAV' ? 'favori' : s.pick.sel === 'DOG' ? 'sürpriz taraf' : s.pick.sel })}` : '—')}</td></tr>
        {s.rationale && <tr><th>Eşiklerin gerekçesi</th><td>{s.rationale}</td></tr>}
        <tr><th>Çalışmayacağı durumlar</th><td>{s.needs || (s.conditions ? `Koşullardaki oranlardan biri yoksa (${[...new Set((s.conditions || []).map((c) => SRC_TR[c.a.src || c.a.x?.src] || ''))].filter(Boolean).join(', ')})` : '—')}{s.blocked ? <div class="warn">{s.blocked}</div> : null}</td></tr>
        {s.kind === 'rule' && <tr><th>Karar anı</th><td>{decisionTime(s) === 'close' ? 'Son kayıt / kapanış (hareket veya son oran kullanıldığı için)' : 'İlk kayıt (geçmişte ön-kapanış oranı)'}</td></tr>}
        {s.notes?.length ? <tr><th>Notlar</th><td><ul>{s.notes.map((n) => <li>{n}</li>)}</ul></td></tr> : null}
        <tr><th>Son güncelleme</th><td>{s.updated || s.source?.checked || '2026-12-14'}</td></tr>
      </table>
      {s.origin === 'kullanici' && <button class="btn danger" onClick={() => { if (confirm('Bu sistem silinsin mi?')) { userSystems.remove(s.id); location.hash = '#/sistemler'; } }}>Sistemi sil</button>}
      <Section title="Geçmişe dönük test"><Backtest sys={s} /></Section>
      {s.origin !== 'kullanici' && <Section title="Kayıtlı işaretler (canlı takip)">{idx.data ? <SignalLog months={idx.data.signals || []} sysId={s.id} /> : <Loading />}</Section>}
    </div>
  );
}

// ---------------- Kural kurucu ----------------
const MK_OPTS = [
  ['1x2', ['1', 'X', '2'], null, 'Geçmiş: var (ort., B365, Pinnacle, Betfair)'],
  ['ou', ['O', 'U'], 2.5, 'Geçmiş: yalnızca piyasa ortalaması 2,5'],
  ['btts', ['Y', 'N'], null, 'Geçmiş: oran yok (yalnızca güncel borsa)'],
  ['ht1x2', ['1', 'X', '2'], null, 'Geçmiş: oran yok'],
  ['dc', ['1X', '12', 'X2'], null, 'Geçmiş: oran yok'],
  ['htft', ['1/1', '1/X', '1/2', 'X/1', 'X/X', 'X/2', '2/1', '2/X', '2/2'], null, 'Geçmiş: oran yok'],
];

function OddPicker({ e, set, allowProb = true }) {
  const mo = MK_OPTS.find((x) => x[0] === e.mk) || MK_OPTS[0];
  return (
    <span class="oddp">
      <select value={e.t} onChange={(x) => set({ ...e, t: x.currentTarget.value })}><option value="odd">Oran</option>{allowProb && <option value="prob">Adil olasılık</option>}</select>
      <select value={e.src} onChange={(x) => set({ ...e, src: x.currentTarget.value })}>{Object.entries({ avg: 'Ortalama', exch: 'Borsa', b365: 'Bet365', pin: 'Pinnacle' }).map(([k, v]) => <option value={k}>{v}</option>)}</select>
      <select value={e.mk} onChange={(x) => { const m = MK_OPTS.find((y) => y[0] === x.currentTarget.value); set({ ...e, mk: m[0], sel: m[1][0], line: m[2] }); }}>{MK_OPTS.map(([k]) => <option value={k}>{marketName(k)}</option>)}</select>
      <select value={e.sel} onChange={(x) => set({ ...e, sel: x.currentTarget.value })}>{mo[1].map((s) => <option value={s}>{selName(e.mk, s, e.line)}</option>)}</select>
      <select value={e.when} onChange={(x) => set({ ...e, when: x.currentTarget.value })}><option value="pre">ilk kayıt</option><option value="close">son kayıt</option></select>
      <small class="muted">{mo[3]}</small>
    </span>
  );
}

const newOdd = () => ({ t: 'odd', src: 'avg', mk: '1x2', sel: '1', line: null, when: 'pre' });

function CondEditor({ c, set, del }) {
  const kind = ['ratio', 'diff', 'absdiff'].includes(c.a.t) ? c.a.t : c.a.t === 'move' ? 'move' : 'single';
  const setKind = (k) => {
    if (k === 'single') set({ ...c, a: newOdd() });
    else if (k === 'move') set({ ...c, a: { t: 'move', src: 'avg', mk: '1x2', sel: 'FAV', line: null } });
    else set({ ...c, a: { t: k, x: newOdd(), y: { ...newOdd(), sel: '2' } } });
  };
  return (
    <div class="cond">
      <select value={kind} onChange={(e) => setKind(e.currentTarget.value)}>
        <option value="single">Tek oran / olasılık</option><option value="ratio">İki oranın oranı (A / B)</option><option value="diff">İki değerin farkı (A − B)</option><option value="absdiff">Mutlak fark |A − B|</option><option value="move">Oran değişimi (ilk → son)</option>
      </select>
      {kind === 'single' && <OddPicker e={c.a} set={(a) => set({ ...c, a })} />}
      {['ratio', 'diff', 'absdiff'].includes(kind) && <div>A: <OddPicker e={c.a.x} set={(x) => set({ ...c, a: { ...c.a, x } })} /><br />B: <OddPicker e={c.a.y} set={(y) => set({ ...c, a: { ...c.a, y } })} /></div>}
      {kind === 'move' && (
        <span>
          <select value={c.a.src} onChange={(e) => set({ ...c, a: { ...c.a, src: e.currentTarget.value } })}><option value="avg">Ortalama</option><option value="exch">Borsa</option><option value="b365">Bet365</option></select>
          <select value={c.a.sel} onChange={(e) => set({ ...c, a: { ...c.a, sel: e.currentTarget.value } })}><option value="FAV">Favori</option><option value="1">MS 1</option><option value="X">MS X</option><option value="2">MS 2</option></select>
          <small class="muted"> değer oransal: −0,08 = %8 düşüş</small>
        </span>
      )}
      <div>
        <select value={c.op} onChange={(e) => set({ ...c, op: e.currentTarget.value })}><option value=">=">≥</option><option value="<=">≤</option><option value="between">arasında</option></select>
        <input type="number" step="0.01" value={c.v} onInput={(e) => set({ ...c, v: +e.currentTarget.value })} />
        {c.op === 'between' && <input type="number" step="0.01" value={c.v2} onInput={(e) => set({ ...c, v2: +e.currentTarget.value })} />}
        <button class="btn small danger" onClick={del}>Koşulu sil</button>
      </div>
    </div>
  );
}

export function Builder() {
  const [s, set] = useState({ id: `u${Date.now().toString(36)}`, name: 'Benim sistemim', origin: 'kullanici', kind: 'rule', logic: 'AND', conditions: [{ a: newOdd(), op: 'between', v: 1.5, v2: 1.8 }], pick: { mk: '1x2', sel: '1', line: null }, pickSrc: 'avg', markets: ['1x2'], inputs: 'Kullanıcı tanımlı', method: 'Kullanıcı tanımlı kural', updated: new Date().toISOString().slice(0, 10) });
  const [tested, setTested] = useState(0);
  const pm = MK_OPTS.find((x) => x[0] === s.pick.mk) || MK_OPTS[0];
  const full = { ...s, markets: [...new Set([...s.conditions.flatMap((c) => [c.a.mk, c.a.x?.mk, c.a.y?.mk]), s.pick.mk].filter(Boolean))], conditionsText: null };
  return (
    <div class="detail">
      <a href="#/sistemler" class="back">← Sistemler</a>
      <h2>Yeni sistem kur</h2>
      <label>Ad <input value={s.name} onInput={(e) => set({ ...s, name: e.currentTarget.value })} /></label>
      <div>Koşul birleşimi: <select value={s.logic} onChange={(e) => set({ ...s, logic: e.currentTarget.value })}><option value="AND">Hepsi (VE)</option><option value="OR">Herhangi biri (VEYA)</option></select></div>
      {s.conditions.map((c, i) => <CondEditor c={c} set={(n) => set({ ...s, conditions: s.conditions.map((x, j) => (j === i ? n : x)) })} del={() => set({ ...s, conditions: s.conditions.filter((_, j) => j !== i) })} />)}
      <button class="btn small" onClick={() => set({ ...s, conditions: [...s.conditions, { a: newOdd(), op: '>=', v: 2 }] })}>+ Koşul ekle</button>
      <div class="cond">
        <b>İşaretlenecek seçim:</b>{' '}
        <select value={s.pick.mk} onChange={(e) => { const m = MK_OPTS.find((y) => y[0] === e.currentTarget.value); set({ ...s, pick: { mk: m[0], sel: m[1][0], line: m[2] } }); }}>{MK_OPTS.map(([k]) => <option value={k}>{marketName(k)}</option>)}</select>
        <select value={s.pick.sel} onChange={(e) => set({ ...s, pick: { ...s.pick, sel: e.currentTarget.value } })}>{s.pick.mk === '1x2' && <><option value="FAV">Favori</option><option value="DOG">Sürpriz taraf</option></>}{pm[1].map((x) => <option value={x}>{selName(s.pick.mk, x, s.pick.line)}</option>)}</select>
        Getiri oranı kaynağı: <select value={s.pickSrc} onChange={(e) => set({ ...s, pickSrc: e.currentTarget.value })}><option value="avg">Ortalama</option><option value="b365">Bet365</option><option value="pin">Pinnacle</option><option value="exch">Borsa</option></select>
      </div>
      <p class="small">Kural: {full.conditions.map(condText).join(s.logic === 'AND' ? ' VE ' : ' VEYA ')} → {pickName(s.pick.sel === 'FAV' || s.pick.sel === 'DOG' ? { ...s.pick, sel: s.pick.sel === 'FAV' ? 'favori' : 'sürpriz' } : s.pick)}</p>
      <div class="row">
        <button class="btn" onClick={() => setTested(tested + 1)}>Geçmişte test et</button>
        <button class="btn" onClick={() => { userSystems.save(full); location.hash = `#/sistem/${s.id}`; }}>Sistemi kaydet</button>
      </div>
      {tested ? <Section title="Geçmiş test"><Backtest key={tested} sys={full} /></Section> : null}
      <Note>Geçmişte yalnızca football-data.co.uk arşivinde bulunan oranlar test edilebilir (MS; ortalama için 2,5 alt/üst). KG, İY, çifte şans ve İY/MS oranları yalnızca güncel borsa verisinde vardır: bu koşulları içeren sistemler bugünkü maçlarda çalışır ama geçmiş testte “veri eksik” sayılır.</Note>
    </div>
  );
}
