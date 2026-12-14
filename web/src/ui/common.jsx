import { useEffect, useState } from 'preact/hooks';
import { trDateTime, trTime } from '../../../shared/util.js';
import { selName } from '../../../shared/markets.js';

export const fmtO = (o) => (o == null ? '—' : o.toFixed(2).replace('.', ','));
export const fmtP = (x, d = 1) => (x == null ? '—' : `%${(x * 100).toFixed(d).replace('.', ',')}`);
export const fmtPts = (x) => (x == null ? '—' : `${x > 0 ? '+' : ''}${(x * 100).toFixed(1).replace('.', ',')} puan`);
export const fmtCh = (x) => (x == null ? '' : `${x > 0 ? '+' : ''}${(x * 100).toFixed(1).replace('.', ',')}%`);
export { trDateTime, trTime };

export function ago(iso) {
  if (!iso) return 'hiç';
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (m < 1) return 'az önce';
  if (m < 60) return `${m} dk önce`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h} saat önce`;
  return `${Math.round(h / 24)} gün önce`;
}

export function useAsync(fn, deps) {
  const [s, set] = useState({ loading: true });
  useEffect(() => {
    let live = true;
    set((p) => ({ ...p, loading: true }));
    Promise.resolve().then(fn).then((data) => live && set({ data }), (error) => live && set({ error }));
    return () => { live = false; };
  }, deps);
  return s;
}

export const Loading = ({ text = 'Yükleniyor…' }) => <div class="loading"><span class="spin" />{text}</div>;

export function ErrorBox({ error, title = 'Veri alınamadı' }) {
  return (
    <div class="box err">
      <b>{title}</b>
      <p>{error?.message || String(error)}</p>
    </div>
  );
}

export const Note = ({ children, kind = 'info' }) => <div class={`box ${kind}`}>{children}</div>;

export const Badge = ({ children, kind = '' }) => <span class={`badge ${kind}`}>{children}</span>;

export const STATE_TR = { upcoming: 'Maç öncesi', live: 'Canlı', ft: 'Bitti', cancelled: 'İptal', abandoned: 'Yarıda kaldı', postponed: 'Ertelendi', nores: 'Sonuç henüz yok' };
export const CAT_TR = { W: 'Kadın', Y: 'Genç (U23 altı)', R: 'Rezerv/B takımı' };
export const SRC_TR = { sm: 'Smarkets', mb: 'Matchbook', fd: 'football-data', id: 'iddaa (resmî)' };
export const FLAG_TR = { sys: 'Sistem uyumu', drop: 'Oran düşüşü', multi: 'Çok sağlayıcıda hareket', srcdiff: 'Kaynak farkı', xmkt: 'Piyasalar arası fark', hist: 'Benzer geçmiş', trdiff: 'iddaa–Avrupa farkı' };

export function pickName(p) {
  if (!p) return '—';
  if (typeof p === 'string') { const [mk, line, sel] = p.split('|'); return selName(mk, sel, line === '' ? null : +line); }
  return selName(p.mk, p.sel, p.line);
}

export function Section({ title, children, open = true, right }) {
  const [o, setO] = useState(open);
  return (
    <section class="sec">
      <h3 onClick={() => setO(!o)}><span>{o ? '▾' : '▸'} {title}</span>{right}</h3>
      {o && <div class="sec-body">{children}</div>}
    </section>
  );
}

/** Basit SVG çizgi grafiği: series = [{ name, color, pts: [[dakika, oran], ...] }] */
export function LineChart({ series, height = 170 }) {
  const all = series.flatMap((s) => s.pts);
  if (all.length < 2) return <p class="muted">Grafik için en az iki zamanlı kayıt gerekir.</p>;
  const W = 340, H = height, pl = 34, pr = 8, pt = 8, pb = 20;
  const t0 = Math.min(...all.map((p) => p[0])), t1 = Math.max(...all.map((p) => p[0]));
  const o0 = Math.min(...all.map((p) => p[1])), o1 = Math.max(...all.map((p) => p[1]));
  const pad = (o1 - o0) * 0.1 || 0.05;
  const x = (t) => pl + ((t - t0) / (t1 - t0 || 1)) * (W - pl - pr);
  const y = (o) => pt + (1 - (o - (o0 - pad)) / (o1 - o0 + 2 * pad)) * (H - pt - pb);
  const ticks = [o0, (o0 + o1) / 2, o1];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} class="chart" role="img">
      {ticks.map((v) => <g><line x1={pl} x2={W - pr} y1={y(v)} y2={y(v)} class="grid" /><text x={pl - 4} y={y(v) + 3} class="tick" text-anchor="end">{v.toFixed(2)}</text></g>)}
      <text x={pl} y={H - 4} class="tick">{trDateTime(new Date(t0 * 60000).toISOString())}</text>
      <text x={W - pr} y={H - 4} class="tick" text-anchor="end">{trDateTime(new Date(t1 * 60000).toISOString())}</text>
      {series.map((s) => (
        <g>
          <polyline fill="none" stroke={s.color} stroke-width="2" points={s.pts.map((p, i) => {
            // basamak çizgisi: oran bir sonraki kayda kadar geçerli
            const nx = s.pts[i + 1];
            return `${x(p[0])},${y(p[1])}${nx ? ` ${x(nx[0])},${y(p[1])}` : ''}`;
          }).join(' ')} />
          {s.pts.map((p) => <circle cx={x(p[0])} cy={y(p[1])} r="2.5" fill={s.color} />)}
        </g>
      ))}
    </svg>
  );
}

export const COLORS = ['#2563eb', '#dc2626', '#16a34a', '#9333ea', '#ea580c', '#0891b2', '#4b5563', '#ca8a04'];
