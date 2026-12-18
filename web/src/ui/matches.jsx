import { useEffect, useMemo, useState } from 'preact/hooks';
import { loadIndex, loadRec, favs } from '../data.js';
import { trDate, trTime } from '../../../shared/util.js';
import { BestOdds } from './value.jsx';
import { EslesList } from './esles.jsx';
import { useAsync, Loading, ErrorBox, Note, Badge, fmtO, ago, STATE_TR, CAT_TR, FLAG_TR } from './common.jsx';

const today = () => trDate(new Date().toISOString());
const shift = (d, n) => { const x = new Date(`${d}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const DAY_TR = (d) => new Intl.DateTimeFormat('tr-TR', { weekday: 'short', day: '2-digit', month: '2-digit', timeZone: 'UTC' }).format(new Date(`${d}T12:00:00Z`));

export function OddsMini({ m }) {
  const rows = [];
  const add = (label, src) => {
    const q = m.q?.[src];
    const v = ['1', 'X', '2'].map((s) => q?.[`1x2||${s}`]);
    if (v.some(Boolean)) rows.push([label, v]);
  };
  add('iddaa', 'iddaa'); add('Borsa', 'exch'); if (rows.length < 2) add('Ort.', 'avg');
  if (!rows.length) return <div class="odds-mini muted">MS oranı yok</div>;
  return (
    <div class="odds-mini">
      {rows.map(([l, v]) => (
        <div class="om-row"><span class="om-l">{l}</span>{v.map((x) => {
          if (!x) return <span class="om">—</span>;
          const ch = x[0] && x[1] ? (x[1] - x[0]) / x[0] : 0;
          return <span class={`om ${ch <= -0.03 ? 'dn' : ch >= 0.03 ? 'up' : ''}`}>{fmtO(x[1])}{ch <= -0.03 ? '↓' : ch >= 0.03 ? '↑' : ''}</span>;
        })}</div>
      ))}
    </div>
  );
}

export function MatchCard({ m, fav, onFav, showDate, extra }) {
  const sigs = (m.sys || []).filter((s) => s[1] === 'sig').length;
  return (
    <a class="card match" href={`#/m/${m.id}`}>
      <div class="mc-top">
        <span class="mc-time">{showDate ? `${DAY_TR(trDate(m.k))} ` : ''}{trTime(m.k)}</span>
        <span class="mc-lg">{m.co} · {m.lgName}</span>
        {onFav && <button class={`fav ${fav ? 'on' : ''}`} onClick={(e) => { e.preventDefault(); onFav(m.id); }} aria-label="Favori">★</button>}
      </div>
      <div class="mc-mid">
        <div class="mc-teams">
          <div>{m.h}</div><div>{m.a}</div>
        </div>
        <div class="mc-score">
          {m.st === 'live' && m.live ? <><b class="live">{m.live.sc[0]}-{m.live.sc[1]}</b><small>{m.live.clock ? `${m.live.clock.split(':').slice(0, 2).join(':')}` : 'Canlı'}</small></> : null}
          {m.st === 'ft' && m.sc ? <><b>{m.sc.fh}-{m.sc.fa}</b><small>{m.sc.hh != null ? `İY ${m.sc.hh}-${m.sc.ha}` : 'MS'}</small></> : null}
          {m.st !== 'live' && m.st !== 'ft' ? <small class={m.st === 'upcoming' ? 'muted' : 'warn'}>{STATE_TR[m.st] || m.st}</small> : null}
          {m.st === 'ft' && !m.sc ? <small class="muted">Sonuç yok</small> : null}
        </div>
        <OddsMini m={m} />
      </div>
      <div class="mc-bot">
        {m.cat !== 'M' && <Badge kind="cat">{CAT_TR[m.cat]}</Badge>}
        {(m.flags || []).map((f) => <Badge kind="flag">{FLAG_TR[f[0]]}</Badge>)}
        {sigs ? <Badge kind="sys">{sigs} sistem işareti</Badge> : null}
        <span class="muted small">{m.srcs.length} kaynak · {m.nMk} piyasa{m.moved ? ' · saati değişti' : ''}</span>
        {extra}
      </div>
    </a>
  );
}

function groupByLeague(list) {
  const g = new Map();
  for (const m of list) { const k = `${m.co} · ${m.lgName}`; if (!g.has(k)) g.set(k, []); g.get(k).push(m); }
  return [...g.entries()];
}

export function Matches() {
  const idx = useAsync(() => loadIndex(), []);
  const [day, setDay] = useState(today());
  const [st, setSt] = useState('all');
  const [q, setQ] = useState('');
  const [qIn, setQIn] = useState(''); // yazılan metin; arama 250 ms sonra uygulanır (her harfte tüm liste yeniden çizilmesin)
  useEffect(() => { const t = setTimeout(() => setQ(qIn), 250); return () => clearTimeout(t); }, [qIn]);
  const [limit, setLimit] = useState(60);
  const [country, setCountry] = useState('');
  const [cat, setCat] = useState('all');
  const [onlyFav, setOnlyFav] = useState(false);
  const [onlyOdds, setOnlyOdds] = useState(false);
  const [fv, setFv] = useState(favs.all());
  useEffect(() => setLimit(60), [day, st, q, country, cat, onlyFav, onlyOdds]);
  const isArchive = day !== 'all' && day < shift(today(), -2);
  const rec = useAsync(() => (isArchive ? loadRec(day.slice(0, 7)).catch(() => []) : Promise.resolve(null)), [isArchive, day.slice(0, 7)]);

  const list = useMemo(() => {
    let L = isArchive ? (rec.data || []).map((r) => ({ ...r, srcs: Object.keys(r.o || {}).map((k) => k.split('|')[0]).filter((v, i, a) => a.indexOf(v) === i), nMk: new Set(Object.keys(r.o || {}).map((k) => k.split('|')[2])).size, q: {}, flags: [], sys: [] })) : idx.data?.matches || [];
    if (day !== 'all') L = L.filter((m) => trDate(m.k) === day);
    if (st !== 'all') L = L.filter((m) => (st === 'ft' ? (m.st === 'ft' || m.st === 'nores') : m.st === st));
    if (country) L = L.filter((m) => m.co === country);
    if (cat !== 'all') L = L.filter((m) => (cat === 'M' ? m.cat === 'M' : m.cat === cat));
    if (onlyFav) L = L.filter((m) => fv.has(m.id));
    if (onlyOdds) L = L.filter((m) => m.q?.exch || m.q?.avg);
    if (q.trim()) { const s = q.trim().toLocaleLowerCase('tr'); L = L.filter((m) => `${m.h} ${m.a} ${m.lgName} ${m.co}`.toLocaleLowerCase('tr').includes(s)); }
    return L;
  }, [idx.data, rec.data, day, st, q, country, cat, onlyFav, onlyOdds, fv, isArchive]);

  // ana sayfadaki ağır listeler yalnız veri değişince hesaplanır (filtre/arama değişince yeniden hesaplanmaz)
  const top = useMemo(() => (idx.data ? <><BestOdds matches={idx.data.matches} /><EslesList matches={idx.data.matches} /></> : null), [idx.data]);
  const dayCounts = useMemo(() => { const c = {}; for (const m of idx.data?.matches || []) { const d = trDate(m.k); c[d] = (c[d] || 0) + 1; } return c; }, [idx.data]);
  const countries = useMemo(() => [...new Set((idx.data?.matches || []).map((m) => m.co))].sort((a, b) => a.localeCompare(b, 'tr')), [idx.data]);

  if (idx.loading && !idx.data) return <Loading text="Maçlar yükleniyor…" />;
  if (idx.error) return <><ErrorBox error={idx.error} title="Maç listesi alınamadı" /><Note>Kaynakların ve toplayıcının durumunu görmek için <a href="#/durum">Veri Durumu</a> ekranına bakın.</Note></>;
  const all = idx.data.matches;
  const stale = Date.now() - Date.parse(idx.data.t) > 3 * 36e5;
  const days = [-1, 0, 1, 2].map((n) => shift(today(), n));
  const dayCount = (d) => dayCounts[d] || 0;

  return (
    <div>
      <div class={`fresh ${stale ? 'warn' : ''}`}>
        Son veri: <b>{ago(idx.data.t)}</b> ({new Intl.DateTimeFormat('tr-TR', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', timeZone: 'Europe/Istanbul' }).format(new Date(idx.data.t))}). Oranlar genelde 30 dakikada bir toplanır; anlık değildir. <a href="#/nesine">Nesine oranlarını aktar →</a>
        {stale && <div><b>Uyarı:</b> veri 3 saatten eski. Toplayıcı gecikmiş olabilir — <a href="#/durum">Veri Durumu</a>.</div>}
      </div>
      {top}
      <div class="chips">
        {days.map((d) => <button class={day === d ? 'on' : ''} onClick={() => setDay(d)}>{d === today() ? 'Bugün' : d === shift(today(), 1) ? 'Yarın' : d === shift(today(), -1) ? 'Dün' : DAY_TR(d)} <small>{dayCount(d)}</small></button>)}
        <button class={day === 'all' ? 'on' : ''} onClick={() => setDay('all')}>Tümü <small>{all.length}</small></button>
        <input type="date" value={day === 'all' ? '' : day} onInput={(e) => e.currentTarget.value && setDay(e.currentTarget.value)} aria-label="Tarih seç" />
      </div>
      <div class="chips">
        {[['all', 'Tümü'], ['upcoming', 'Maç öncesi'], ['live', 'Canlı'], ['ft', 'Biten']].map(([k, l]) => <button class={st === k ? 'on' : ''} onClick={() => setSt(k)}>{l}</button>)}
      </div>
      <div class="filters">
        <input type="search" placeholder="Takım, lig veya ülke ara" value={qIn} onInput={(e) => setQIn(e.currentTarget.value)} />
        <select value={country} onChange={(e) => setCountry(e.currentTarget.value)}><option value="">Tüm ülkeler ({countries.length})</option>{countries.map((c) => <option>{c}</option>)}</select>
        <select value={cat} onChange={(e) => setCat(e.currentTarget.value)}><option value="all">Tüm kategoriler</option><option value="M">Erkek A takımları</option><option value="W">Kadın</option><option value="Y">Genç</option><option value="R">Rezerv/B</option></select>
        <label class="chk"><input type="checkbox" checked={onlyFav} onChange={(e) => setOnlyFav(e.currentTarget.checked)} /> Favoriler</label>
        <label class="chk"><input type="checkbox" checked={onlyOdds} onChange={(e) => setOnlyOdds(e.currentTarget.checked)} /> Yalnızca MS oranı olanlar</label>
      </div>
      {isArchive && <Note>Bu tarih arşivde: uygulamanın kendi kaydettiği maçlar (ilk/son oran ve sonuç). Arşiv, toplayıcının çalışmaya başladığı tarihten itibaren oluşur; daha eski maçlar için <a href="#/sistemler">geçmiş test</a> ve benzer maç ekranları football-data.co.uk arşivini kullanır.</Note>}
      {isArchive && rec.loading && <Loading />}
      {!list.length && !(isArchive && rec.loading) && (
        <Note kind="warn">
          Bu filtrede maç yok. {day !== 'all' && !isArchive && dayCount(day) === 0 ? 'Bu gün için kaynaklarda henüz maç listelenmemiş olabilir (borsalar maçları genelde 1–2 hafta önceden açar).' : 'Filtreleri değiştirmeyi deneyin.'}
          {isArchive && !rec.data?.length ? ' Bu ay için arşiv kaydı yok (toplayıcı o tarihte çalışmıyordu).' : ''}
        </Note>
      )}
      <div class="muted small">{list.length} maç gösteriliyor</div>
      {groupByLeague(list.slice(0, limit)).map(([lg, ms]) => (
        <div class="lg-group">
          <div class="lg-head">{lg} <small>({ms.length})</small></div>
          {ms.map((m) => <MatchCard m={m} fav={fv.has(m.id)} onFav={(id) => setFv(new Set(favs.toggle(id)))} showDate={day === 'all'} />)}
        </div>
      ))}
      {list.length > limit && <button class="more" onClick={() => setLimit(limit + 60)}>Daha fazla maç göster ({list.length - limit} kaldı)</button>}
    </div>
  );
}
