import { useMemo, useState } from 'preact/hooks';
import { loadIndex } from '../data.js';
import { trDate } from '../../../shared/util.js';
import { useAsync, Loading, ErrorBox, Note, FLAG_TR, ago } from './common.jsx';
import { MatchCard } from './matches.jsx';

export function Research() {
  const idx = useAsync(() => loadIndex(), []);
  const [flags, setFlags] = useState(new Set());
  const [country, setCountry] = useState('');
  const [hours, setHours] = useState(72);
  const [minSrc, setMinSrc] = useState(1);
  const [minDrop, setMinDrop] = useState(8);
  const [mkt, setMkt] = useState('');

  const list = useMemo(() => {
    if (!idx.data) return [];
    const now = Date.now();
    return idx.data.matches.filter((m) => {
      if (m.st !== 'upcoming' && m.st !== 'live') return false;
      if (Date.parse(m.k) > now + hours * 36e5) return false;
      if (country && m.co !== country) return false;
      if (m.srcs.length < minSrc) return false;
      let fl = m.flags || [];
      if (minDrop !== 8) {
        fl = fl.filter((f) => f[0] !== 'drop');
        const d = (m.mv || []).filter((x) => x.ch <= -minDrop / 100 && x.t1 - x.t0 >= 60);
        if (d.length) fl = [...fl, ['drop', `${d[0].bk}: ${d[0].sel} ${d[0].from} → ${d[0].to}`]];
      }
      if (mkt) fl = fl.filter((f) => f[0] !== 'drop' || (m.mv || []).some((x) => x.mk === mkt && x.ch <= -minDrop / 100));
      // 'Benzer geçmiş' yalnızca bilgi; tek başına bir sinyal sayılmaz (kullanıcı özellikle seçmediyse)
      if (!fl.some((f) => f[0] !== 'hist') && !flags.has('hist')) return false;
      if (flags.size && !fl.some((f) => flags.has(f[0]))) return false;
      m._fl = fl;
      return true;
    }).sort((a, b) => b._fl.length - a._fl.length || (a.k < b.k ? -1 : 1));
  }, [idx.data, flags, country, hours, minSrc, minDrop, mkt]);

  if (idx.loading) return <Loading />;
  if (idx.error) return <ErrorBox error={idx.error} />;
  const countries = [...new Set(idx.data.matches.map((m) => m.co))].sort((a, b) => a.localeCompare(b, 'tr'));
  const tog = (k) => { const s = new Set(flags); s.has(k) ? s.delete(k) : s.add(k); setFlags(s); };
  return (
    <div>
      <Note>
        Bu liste kesin sonuç, “banko” veya şike tespiti DEĞİLDİR. Yalnızca araştırmaya değer sinyalleri gösterir: olağan dışı oran hareketi, kaynaklar arası oran uyuşmazlığı, piyasalar arası mantık farkı, sistemlerin aynı yönü işaret etmesi. “Benzer geçmiş” tek başına sinyal sayılmaz, yalnızca bilgi olarak eklenir. Veri: {ago(idx.data.t)}.
      </Note>
      <div class="chips">
        {Object.entries(FLAG_TR).map(([k, l]) => <button class={flags.has(k) ? 'on' : ''} onClick={() => tog(k)}>{l}</button>)}
      </div>
      <div class="filters">
        <select value={hours} onChange={(e) => setHours(+e.currentTarget.value)}>{[[6, '6 saat'], [24, '24 saat'], [72, '3 gün'], [336, '14 gün']].map(([v, l]) => <option value={v}>Başlamasına {l} içinde</option>)}</select>
        <select value={country} onChange={(e) => setCountry(e.currentTarget.value)}><option value="">Tüm ülkeler</option>{countries.map((c) => <option>{c}</option>)}</select>
        <select value={minSrc} onChange={(e) => setMinSrc(+e.currentTarget.value)}><option value="1">En az 1 kaynak</option><option value="2">En az 2 kaynak (veri kalitesi)</option><option value="3">3 kaynak</option></select>
        <select value={minDrop} onChange={(e) => setMinDrop(+e.currentTarget.value)}>{[5, 8, 10, 15, 20].map((v) => <option value={v}>Düşüş eşiği %{v}</option>)}</select>
        <select value={mkt} onChange={(e) => setMkt(e.currentTarget.value)}><option value="">Hareket: tüm özet piyasalar</option><option value="1x2">Yalnızca MS</option><option value="ou">Yalnızca 2,5 Alt/Üst</option><option value="btts">Yalnızca KG</option></select>
      </div>
      <p class="muted small">{list.length} maç. Eşikler: oran düşüşü = aynı kaynak/şirket/seçimde ilk kayıttan son kayda, en az 1 saat arayla; kaynak farkı = borsa ile piyasa ortalamasının marjsız olasılık farkı ≥ 4 puan.</p>
      {!list.length && <Note kind="warn">Şu anda bu filtrelere uyan maç yok. Yeni kurulan sistemde oran hareketleri birkaç toplama turundan sonra oluşur; liste sahte maçlarla doldurulmaz.</Note>}
      {list.map((m) => <MatchCard m={m} showDate extra={<div class="why">{m._fl.map((f) => <div>• <b>{FLAG_TR[f[0]]}:</b> {f[1]}</div>)}<div class="muted small">Eksik: {[!m.q?.avg && 'piyasa ortalaması', !m.q?.exch && 'borsa oranı', 'Nesine'].filter(Boolean).join(', ')}{m.simN != null ? ` · benzer geçmiş: ${m.simN}` : ''}</div></div>} />)}
    </div>
  );
}
