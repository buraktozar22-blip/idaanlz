import { useMemo, useState } from 'preact/hooks';
import { loadCoverage, loadMarkets, loadStatus } from '../data.js';
import { MARKETS, GROUPS, marketName, marketGroup } from '../../../shared/markets.js';
import { SOURCES, STATE_INFO } from '../sources.js';
import { useAsync, Loading, ErrorBox, Note, Section, Badge, ago, trDateTime } from './common.jsx';

const yes = (b, t) => (b ? <span class="yes">{t || 'Var'}</span> : <span class="no">Yok</span>);

export function Coverage() {
  const cov = useAsync(() => loadCoverage(), []);
  const mk = useAsync(() => loadMarkets(), []);
  const [q, setQ] = useState('');
  const [only, setOnly] = useState('all');
  const rows = useMemo(() => {
    if (!cov.data) return [];
    let L = Object.values(cov.data.leagues);
    if (q) { const s = q.toLocaleLowerCase('tr'); L = L.filter((c) => `${c.country} ${c.league}`.toLocaleLowerCase('tr').includes(s)); }
    if (only === 'odds') L = L.filter((c) => Object.values(c.src).some((x) => x.o > 0));
    if (only === 'hist') L = L.filter((c) => c.hist);
    if (only === 'noodds') L = L.filter((c) => Object.values(c.src).some((x) => x.m > 0) && !Object.values(c.src).some((x) => x.o > 0));
    return L.sort((a, b) => (a.country || '').localeCompare(b.country || '', 'tr') || (a.league || '').localeCompare(b.league || '', 'tr'));
  }, [cov.data, q, only]);
  if (cov.loading) return <Loading />;
  if (cov.error) return <ErrorBox error={cov.error} />;
  const all = Object.values(cov.data.leagues);
  const nCountries = new Set(all.map((c) => c.country)).size;
  return (
    <div>
      <Note>Bu tablo kaynakların <b>gerçekten</b> verdiği verilerden üretilir (son güncelleme {ago(cov.data.t)}). Bir ligde maç olup oran olmayabilir; destek yalnızca veri gelen ligler için gösterilir. Toplam: {all.length} lig/kupa, {nCountries} ülke/bölge.</Note>
      <div class="filters">
        <input type="search" placeholder="Ülke veya lig ara" value={q} onInput={(e) => setQ(e.currentTarget.value)} />
        <select value={only} onChange={(e) => setOnly(e.currentTarget.value)}><option value="all">Tümü</option><option value="odds">Güncel oranı olanlar</option><option value="noodds">Maçı olup oranı olmayanlar</option><option value="hist">Geçmiş verisi olanlar</option></select>
      </div>
      <div class="tbl-wrap"><table class="tbl cov">
        <thead><tr><th>Ülke / Lig</th><th>Kaynak</th><th>Güncel maç</th><th>Güncel oran</th><th>Geçmiş skor</th><th>Geçmiş oran</th><th>Son başarılı</th></tr></thead>
        <tbody>
          {rows.flatMap((c) => {
            const srcs = Object.entries(c.src);
            const lines = srcs.map(([s, x]) => (
              <tr><td>{c.country}<br /><b>{c.league}</b></td><td>{{ sm: 'Smarkets', mb: 'Matchbook', fd: 'football-data' }[s]}</td><td>{x.m ? `${x.m} maç` : <span class="no">Şu an yok</span>}</td><td>{x.o ? `${x.o.toLocaleString('tr')} seri` : <span class="no">Yok</span>}</td><td>—</td><td>—</td><td><small>{ago(x.lastOdds || x.lastSeen)}</small></td></tr>
            ));
            if (c.hist) lines.push(
              <tr class="histrow"><td>{c.country}<br /><b>{c.league}</b></td><td>football-data arşivi ({c.hist.code})</td><td>—</td><td>—</td><td>{c.hist.n.toLocaleString('tr')} maç<br /><small>{c.hist.from} – {c.hist.to}{c.hist.ht ? ', İY skoru var' : ', İY skoru yok'}{c.hist.stats ? ', korner/kart sayısı var' : ''}</small></td><td><small>{[c.hist.odds.pre && 'MS ön-kapanış', c.hist.odds.close && 'MS kapanış', c.hist.odds.ou && '2,5 A/Ü', c.hist.odds.ah && 'Asya hand.', c.hist.odds.exch && 'Betfair borsa'].filter(Boolean).join(', ') || 'yok'}</small></td><td><small>{ago(c.hist.updated)}</small></td></tr>,
            );
            return lines;
          })}
        </tbody>
      </table></div>
      <Section title="Hangi kaynaktan hangi piyasalar geliyor?">
        {mk.loading ? <Loading /> : mk.error ? <ErrorBox error={mk.error} /> : <MarketMatrix m={mk.data} />}
      </Section>
    </div>
  );
}

function MarketMatrix({ m }) {
  const keys = Object.keys(MARKETS);
  const seen = m.mk || {};
  return (
    <div>
      <p class="small">Toplayıcının son çalışmalarında gerçekten gözlenen piyasalar (seçim sayısı; parantezde örnek çizgiler). “Yok” = bu kaynakta bu piyasa için oran gelmedi. Flashscore sütunu yoktur (şartları izin vermiyor). Nesine oranları sunucuda toplanmaz; senin tarayıcından aktarılır ve maç sayfasında gösterilir. Son güncelleme: {ago(m.t)}.</p>
      {GROUPS.map(([g, name]) => {
        const ks = keys.filter((k) => marketGroup(k) === g);
        return (
          <div class="mkt">
            <div class="mkt-name">{name}</div>
            <div class="tbl-wrap"><table class="tbl">
              <thead><tr><th>Piyasa</th><th>Smarkets</th><th>Matchbook</th><th>football-data</th><th>Geçmiş testte</th></tr></thead>
              <tbody>{ks.map((k) => (
                <tr><td>{marketName(k)}</td>{['sm', 'mb', 'fd'].map((s) => { const x = seen[k]?.[s]; return <td>{x ? <span class="yes">{x.n.toLocaleString('tr')}{x.lines?.length ? <small> ({x.lines.slice(0, 6).join('; ')}{x.lines.length > 6 ? '…' : ''})</small> : ''}<br /><small>{ago(x.last)}{x.live ? `, canlı ${x.live}` : ''}</small></span> : <span class="no">Yok</span>}</td>; })}
                  <td><small>{k === '1x2' ? 'Oran + sonuç' : k === 'ou' ? '2,5 oranı + tüm çizgilerde sonuç' : k === 'ah' ? 'Tek çizgi oranı + sonuç' : k.startsWith('p_') || ['fg_time', 'first_team', 'last_team', 'qualify'].includes(k) ? 'Sonuçlandırılamaz (dakika/oyuncu verisi yok)' : ['corners_ou', 'cards_ou'].includes(k) ? 'Yalnızca sonuç (sayılar var, oran yok)' : 'Yalnızca sonuç (oran yok)'}</small></td></tr>
              ))}</tbody>
            </table></div>
          </div>
        );
      })}
      {seen['x:'] ? <p class="small">Standart listeye eşlenemeyen kaynak piyasaları da kaynak adıyla saklanıyor ({Object.entries(seen['x:']).map(([s, x]) => `${s}: ${x.n}`).join(', ')}).</p> : null}
      <Note>Korner ve kart ORANLARI hiçbir anahtarsız kaynakta bulunamadı. İlk/son golü atan takım, gol dakikası, penaltı ve oyuncu piyasalarının bir kısmı Smarkets’te var; ancak gol dakikası ve oyuncu istatistiği verisi olmadığı için sonuçlandırılamaz ve geçmiş testte kullanılamaz.</Note>
    </div>
  );
}

export function Status() {
  const st = useAsync(() => loadStatus(true), []);
  const s = st.data;
  const ago_h = s?.lastRun ? (Date.now() - Date.parse(s.lastRun)) / 36e5 : null;
  return (
    <div>
      {st.loading && <Loading />}
      {st.error && (
        <div>
          <ErrorBox error={st.error} title="Toplayıcı durumu okunamadı" />
          <Note kind="warn">Bu genelde toplayıcının henüz hiç çalışmadığı veya veri dalının oluşmadığı anlamına gelir. Aşağıdaki kaynak araştırması yine de geçerlidir.</Note>
        </div>
      )}
      {s && (
        <div class={`box ${ago_h > 3 ? 'warn' : 'info'}`}>
          <b>Toplayıcı:</b> son çalışma {ago(s.lastRun)} ({trDateTime(s.lastRun)}). GitHub Actions ile çalışır; yaklaşık 30 dakikada bir oran toplar (saatte bir başlayan çalışma 2 tur yapar); GitHub çalışmaları geciktirdiğinde aralık bazen 1 saati geçebilir. Gerçek zamanlı değildir.
          {ago_h > 3 && <div><b>Uyarı:</b> son çalışmanın üzerinden 3 saatten fazla geçti.</div>}
          <div class="small">Bu turda: {s.counts?.matches} maç ({s.counts?.upcoming} maç öncesi, {s.counts?.live} canlı, {s.counts?.ft} biten), {s.counts?.leagues} lig, {s.counts?.countries} ülke/bölge, {s.counts?.series?.toLocaleString('tr')} oran serisi. Geçmiş arşiv: {s.history?.files} lig dosyası, {s.history?.matches?.toLocaleString('tr')} maç.</div>
        </div>
      )}
      <a class="btn" href="#/nesine">Nesine aktar (senin tarayıcından)</a>
      <h3>Kaynaklar</h3>
      {SOURCES.map((x) => {
        const live = x.auto ? s?.sources?.[x.id] : null;
        let state = x.auto ? (live ? live.state : 'never') : x.state;
        if (x.auto && live?.lastOk && Date.now() - Date.parse(live.lastOk) > 6 * 36e5 && state === 'ok') state = 'stale';
        const [label, kind] = STATE_INFO[state] || [state, ''];
        return (
          <div class="card src">
            <div class="src-h"><b>{x.name}</b> <Badge kind={kind}>{label}</Badge></div>
            {live && (
              <div class="small">
                Son deneme: {trDateTime(live.lastTry)} · Son başarılı: {live.lastOk ? trDateTime(live.lastOk) : 'hiç'}<br />
                Son alınan: {live.matches ?? '—'} maç, {live.odds?.toLocaleString('tr') ?? '—'} oran seçimi{live.marketsListed ? ` · ${live.marketsListed.toLocaleString('tr')} piyasa listelendi, ${live.marketsQuoted?.toLocaleString('tr')} piyasanın fiyatı alındı` : ''}
                {live.message ? <div class={state === 'ok' ? 'muted' : 'warn'}>{live.message}</div> : null}
                {live.histErrors ? <div class="warn">Geçmiş dosya hataları: {live.histErrors.join('; ')}</div> : null}
              </div>
            )}
            <table class="kv small">
              <tr><th>Veri</th><td>{x.data}</td></tr>
              {x.leagues && <tr><th>Kapsam</th><td>{x.leagues}</td></tr>}
              <tr><th>Ücret / hesap</th><td>{x.free} · {x.key}</td></tr>
              {x.freq && <tr><th>Güncelleme</th><td>{x.freq}</td></tr>}
              {x.history && <tr><th>Geçmiş</th><td>{x.history}</td></tr>}
              <tr><th>Şartlar</th><td>{x.terms}</td></tr>
              <tr><th>Bağlantı testi</th><td>{x.test}</td></tr>
              {x.url && <tr><th>Adres</th><td><a href={x.url} target="_blank" rel="noopener">{x.url.replace(/^https?:\/\//, '')}</a></td></tr>}
            </table>
          </div>
        );
      })}
      {s?.uncertain?.length ? (
        <Section title={`Emin olunamayan eşleştirmeler (${s.uncertain.length})`} open={false}>
          <p class="small">Farklı kaynaklardaki bu maçlar aynı olabilir ama puan eşiğin altında kaldığı için birleştirilmedi (ayrı maç olarak görünürler).</p>
          <ul class="small">{s.uncertain.map((u) => <li>{u.a} ↔ {u.b} (puan {u.score})</li>)}</ul>
        </Section>
      ) : null}
      {s?.runs?.length ? (
        <Section title="Son çalışmalar" open={false}>
          <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Zaman</th><th>Süre</th><th>Smarkets</th><th>Matchbook</th><th>football-data</th><th>Maç</th></tr></thead>
            <tbody>{s.runs.map((r) => <tr><td><small>{trDateTime(r.t)}</small></td><td>{r.dur} sn</td><td>{STATE_INFO[r.sm]?.[0] || r.sm}</td><td>{STATE_INFO[r.mb]?.[0] || r.mb}</td><td>{STATE_INFO[r.fd]?.[0] || r.fd}</td><td>{r.matches}</td></tr>)}</tbody></table></div>
        </Section>
      ) : null}
    </div>
  );
}
