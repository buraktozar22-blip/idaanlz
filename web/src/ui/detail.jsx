import { nesineRows } from './nesine.jsx';
import { Ozet } from './ozet.jsx';
import { useMemo, useState } from 'preact/hooks';
import { loadMatch, loadRec, loadCoverage, loadHistMany, HIST_ALL, userSystems } from '../data.js';
import { MARKETS, GROUPS, marketName, selName, marketGroup } from '../../../shared/markets.js';
import { parseKey, fairProbs, margin } from '../../../shared/odds.js';
import { BUILTIN, liveCtx, ORIGIN_TR } from '../../../shared/systems.js';
import { makePool, findSimilar, distribution, runSystem, consensus } from '../../../shared/analysis.js';
import { useAsync, Loading, ErrorBox, Note, Badge, Section, LineChart, COLORS, fmtO, fmtP, fmtCh, fmtPts, ago, trDateTime, STATE_TR, CAT_TR, SRC_TR, FLAG_TR, pickName } from './common.jsx';

const SEL_ORDER = (mk, a, b) => {
  const o = Object.keys(MARKETS[mk]?.sel || {});
  const ia = o.indexOf(a), ib = o.indexOf(b);
  if (ia >= 0 || ib >= 0) return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
  const na = (a.match(/\d+/g) || []).map(Number), nb = (b.match(/\d+/g) || []).map(Number);
  if (na.length && nb.length) return na[0] + (na[1] || 0) / 100 - (nb[0] + (nb[1] || 0) / 100);
  return a.localeCompare(b, 'tr');
};
const BK_SHORT = { 'Piyasa ortalaması': 'Ort.', 'En yüksek (piyasa)': 'En yük.', 'Betfair Exchange': 'Betfair', 'Paddy Power': 'PaddyP' };
const colName = (src, bk) => (src === 'fd' ? BK_SHORT[bk] || bk : src === 'id' ? (bk === 'iddaa.com' ? 'iddaa.com sitesi' : 'iddaa (Nesine/bayi)') : bk);

/** f.odds -> { mk: { line: { sel: { col: {o, first, live, t, n, liq} } } } } */
function structure(f) {
  const S = {}; const cols = new Map();
  for (const [key, ser] of Object.entries(f.odds || {})) {
    const p = parseKey(key);
    const col = `${p.src}|${p.bk}`;
    cols.set(col, colName(p.src, p.bk));
    const pre = ser.filter((x) => !x[2]);
    const liveP = ser.filter((x) => x[2]);
    const last = ser[ser.length - 1];
    const cell = { key, o: last[1], live: !!last[2], t: last[3] || last[0], first: pre[0] || null, lastPre: pre[pre.length - 1] || null, n: pre.length, liq: f.liq?.[key], lastLive: liveP[liveP.length - 1] || null };
    ((S[p.mk] ||= {})[p.line ?? ''] ||= {})[p.sel] ||= {};
    S[p.mk][p.line ?? ''][p.sel][col] = cell;
  }
  const order = ['id|iddaa', 'sm|Smarkets', 'mb|Matchbook'];
  const colList = [...cols.keys()].sort((a, b) => (order.indexOf(a) + 1 || 9) - (order.indexOf(b) + 1 || 9) || a.localeCompare(b));
  return { S, cols: colList, colNames: cols };
}

function MarketTable({ mk, lines, cols, colNames, onPick, picked }) {
  const lineKeys = Object.keys(lines).sort((a, b) => (+a || 0) - (+b || 0));
  const usedCols = cols.filter((c) => lineKeys.some((l) => Object.values(lines[l]).some((cells) => cells[c])));
  return (
    <div class="mkt">
      <div class="mkt-name">{marketName(mk)}</div>
      <div class="tbl-wrap">
        <table class="otbl">
          <thead><tr><th>Seçim</th>{usedCols.map((c) => <th>{colNames.get(c)}</th>)}</tr></thead>
          <tbody>
            {lineKeys.map((l) => Object.keys(lines[l]).sort((a, b) => SEL_ORDER(mk, a, b)).map((sel) => (
              <tr>
                <td class="sel">{selName(mk, sel, l === '' ? null : +l)}</td>
                {usedCols.map((c) => {
                  const x = lines[l][sel][c];
                  if (!x) return <td class="na">veri yok</td>;
                  const pre = x.lastPre; const first = x.first;
                  const ch = first && pre && first[0] !== pre[0] ? (pre[1] - first[1]) / first[1] : null;
                  const on = picked === `${mk}|${l}|${sel}`;
                  return (
                    <td class={`oc ${on ? 'on' : ''} ${x.liq != null && x.liq < 10 ? 'thin' : ''}`} onClick={() => onPick(`${mk}|${l}|${sel}`)}>
                      {pre ? fmtO(pre[1]) : <small>maç önü yok</small>}
                      {ch ? <small class={ch < 0 ? 'dn' : 'up'}>{fmtCh(ch)}</small> : null}
                      {x.lastLive ? <small class="livec">C {fmtO(x.lastLive[1])}</small> : null}
                    </td>
                  );
                })}
              </tr>
            )))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Movement({ S, cols, colNames, picked }) {
  if (!picked) return <p class="muted">Bir oran hücresine dokunun.</p>;
  const [mk, l, sel] = picked.split('|');
  const cells = S[mk]?.[l]?.[sel] || {};
  return <MovementFor f={null} cells={cells} mk={mk} l={l} sel={sel} colNames={colNames} />;
}

function MovementFor({ cells, mk, l, sel, colNames, series }) {
  const rows = Object.entries(cells);
  const chart = rows.map(([c, x], i) => ({ name: colNames.get(c), color: COLORS[i % COLORS.length], pts: (series?.[x.key] || []).filter((p) => !p[2]).map((p) => [p[0], p[1]]) }));
  return (
    <div>
      <div class="muted small">{selName(mk, sel, l === '' ? null : +l)} — maç önü kayıtlar. Her kaynağın kendi zaman serisi ayrı çizilir; iki farklı sitenin aynı andaki fiyat farkı “düşüş” sayılmaz.</div>
      <LineChart series={chart.filter((s) => s.pts.length)} />
      <div class="legend">{chart.map((s) => <span><i style={{ background: s.color }} />{s.name}</span>)}</div>
      <div class="tbl-wrap">
        <table class="tbl">
          <thead><tr><th>Kaynak</th><th>İlk kayıt</th><th>Son kayıt</th><th>Değişim</th><th>Olasılık (1/oran)</th><th>Kayıt</th></tr></thead>
          <tbody>
            {rows.map(([c, x]) => {
              if (!x.first) return <tr><td>{colNames.get(c)}</td><td colSpan="5" class="na">Maç önü kaydı yok (yalnızca canlı)</td></tr>;
              const two = x.n >= 2 && x.first[0] !== x.lastPre[0];
              const ch = two ? (x.lastPre[1] - x.first[1]) / x.first[1] : null;
              return (
                <tr>
                  <td>{colNames.get(c)}{x.liq != null ? <small class="muted"> likidite ~{Math.round(x.liq)}</small> : null}</td>
                  <td>{fmtO(x.first[1])}<br /><small>{trDateTime(new Date(x.first[0] * 60000).toISOString())}</small></td>
                  <td>{fmtO(x.lastPre[1])}<br /><small>{trDateTime(new Date((x.lastPre[3] || x.lastPre[0]) * 60000).toISOString())}</small></td>
                  <td>{two ? <b class={ch < 0 ? 'dn' : ch > 0 ? 'up' : ''}>{ch === 0 ? 'değişmedi' : fmtCh(ch)}</b> : <small>Tek zamanlı kayıt — hareket hesaplanamaz</small>}</td>
                  <td>{fmtP(1 / x.first[1])} → {fmtP(1 / x.lastPre[1])}</td>
                  <td>{x.n}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p class="muted small">“İlk kayıt”, sistemin bu maçı ilk gördüğü andaki orandır; gerçek açılış oranı değildir (kaynaklar açılış oranı yayınlamıyor). Oran düşüşü olasılıkta aynı oranda artış demek değildir: olasılık değişimi sağdaki sütunda ayrıca gösterilir ve borsa oranlarında komisyon (Smarkets %2, Matchbook ~%1–2) hesaba katılmamıştır.</p>
    </div>
  );
}

function Compare({ S, colNames, f }) {
  const blocks = [['1x2', '', ['1', 'X', '2']], ['ht1x2', '', ['1', 'X', '2']], ['ou', '2.5', ['O', 'U']], ['btts', '', ['Y', 'N']], ['dc', '', ['1X', '12', 'X2']]];
  const nes = nesineRows(f);
  const hasIddaa = Object.keys(f.odds || {}).some((k) => k.startsWith('id|'));
  return (
    <div>
      {hasIddaa ? <Note kind="ok"><b>iddaa (resmî):</b> iddaa.com resmî bülteninden otomatik çekilir (~30 dk’da bir). iddaa oranları merkezden belirlenir; <b>Nesine, Bilyoner, Misli’de görünen oranla aynıdır</b> (kayıtlı Nesine bülteniyle 8/8 piyasa birebir doğrulandı). Küçük sayılar Avrupa borsasına göre farktır.</Note> : null}
      {nes?.x ? <Note kind="ok"><b>Nesine:</b> senin tarayıcından aktardığın bülten (Nesine maçı: {nes.x.h} – {nes.x.a}). Son aktarım {trDateTime(new Date(nes.x.seen * 60000).toISOString())}. Oranlar aktarma anına aittir.</Note>
        : nes?.uncertain ? <Note kind="warn"><b>Nesine:</b> aktarılan bültende benzer bir maç var ({nes.uncertain.h} – {nes.uncertain.a}) ama eşleşmeden emin olunamadığı için gösterilmiyor.</Note>
        : hasIddaa ? null : <Note kind="warn"><b>iddaa/Nesine:</b> bu maç iddaa bülteninde bulunamadı (iddaa bu maçı açmamış olabilir) ve aktarılmış Nesine oranı yok — karşılaştırma yapılamıyor. Nesine oranını görmek için <a href="#/nesine">Nesine aktar</a> sayfasındaki adımları izle (veriyi senin tarayıcın alır, sunucumuz Nesine’ye bağlanmaz).</Note>}
      {blocks.map(([mk, l, sels]) => {
        const lines = S[mk]?.[l];
        const nk = (s) => nes?.o?.[`${mk}|${l}|${s}`];
        const nRow = sels.map((s) => nk(s)?.last[1] ?? null);
        if (!lines && !nRow.some(Boolean)) return mk === 'ht1x2' || mk === 'dc' ? null : <p class="muted">{marketName(mk)}{l ? ` ${l}` : ''}: veri yok.</p>;
        const cols = lines ? [...new Set(sels.flatMap((s) => Object.keys(lines[s] || {})))] : [];
        const rows = cols.map((c) => {
          const os = sels.map((s) => lines[s]?.[c]?.lastPre?.[1] ?? null);
          return { c, os, m: margin(os), t: Math.max(...sels.map((s) => lines[s]?.[c]?.lastPre?.[3] || lines[s]?.[c]?.lastPre?.[0] || 0)) };
        });
        const ex = rows.filter((r) => /^(sm|mb)\|/.test(r.c) && r.os.every(Boolean));
        const ref = ex.length ? sels.map((_, i) => ex.reduce((a, r) => a + r.os[i], 0) / ex.length) : null;
        return (
          <div class="mkt">
            <div class="mkt-name">{marketName(mk)}{l ? ` ${l.replace('.', ',')}` : ''}</div>
            <div class="tbl-wrap"><table class="tbl">
              <thead><tr><th>Kaynak</th>{sels.map((s) => <th>{selName(mk, s, l === '' ? null : +l)}</th>)}<th>Marj</th><th>Zaman</th></tr></thead>
              <tbody>
                {rows.map((r) => <tr><td>{colNames.get(r.c)}</td>{r.os.map((o, i) => <td>{fmtO(o)}{ref && o && !/^(sm|mb)\|/.test(r.c) ? <small class={o > ref[i] ? 'up' : 'dn'}> {o > ref[i] ? '+' : ''}{(o - ref[i]).toFixed(2).replace('.', ',')}</small> : null}</td>)}<td>{r.m == null ? 'hesaplanamaz' : fmtP(r.m)}</td><td><small>{r.t ? trDateTime(new Date(r.t * 60000).toISOString()) : '—'}</small></td></tr>)}
                {nRow.some(Boolean)
                  ? <tr class="nes"><td><b>Nesine</b></td>{nRow.map((o, i) => { const s = nk(sels[i]); const ch = s && s.n > 1 ? s.last[1] - s.first[1] : 0; return <td><b>{fmtO(o)}</b>{ref && o ? <small class={o > ref[i] ? 'up' : 'dn'}> {o > ref[i] ? '+' : ''}{(o - ref[i]).toFixed(2).replace('.', ',')}</small> : null}{ch ? <small class={ch < 0 ? 'dn' : 'up'}><br />ilk {fmtO(s.first[1])}</small> : null}</td>; })}<td>{margin(nRow) == null ? '—' : fmtP(margin(nRow))}</td><td><small>{trDateTime(new Date(Math.max(...sels.map((s) => nk(s)?.last[0] || 0)) * 60000).toISOString())}</small></td></tr>
                  : hasIddaa ? null : <tr class="nes"><td>iddaa/Nesine</td><td colSpan={sels.length + 2}>veri yok — karşılaştırma yapılamıyor</td></tr>}
              </tbody>
            </table></div>
            {ref ? <p class="muted small">Küçük sayılar: bahis şirketinin oranı ile borsa ortalaması ({ref.map(fmtO).join(' / ')}) arasındaki fark. Borsa oranları komisyon öncesidir; bahisçi oranları marj içerir, bu yüzden genelde daha düşüktür. Fark tek başına “değerli bahis” veya kesin kazanç anlamına gelmez.</p> : <p class="muted small">Borsa tarafında tam set olmadığı için fark hesaplanmadı.</p>}
          </div>
        );
      })}
    </div>
  );
}

function SystemsPanel({ f, idxEntry, pool }) {
  const ctx = liveCtx({ ...idxEntry, q: f.q || idxEntry?.q || {} });
  const user = userSystems.all();
  const res = [
    ...BUILTIN.map((sys) => {
      const r = (f.sys || []).find((x) => x[0] === sys.id);
      const res = r ? { status: r[1], pick: r[2] ? { mk: r[2].split('|')[0], line: r[2].split('|')[1] === '' ? null : +r[2].split('|')[1], sel: r[2].split('|')[2] } : null, n: r[3], reason: r[4] } : { status: 'na', reason: 'Toplayıcı bu sistemi bu maçta çalıştırmadı' };
      return { sys, res };
    }),
    ...user.map((sys) => ({ sys, res: runSystem(sys, ctx, pool, {}) })),
  ];
  const c = consensus(res);
  return (
    <div>
      {res.map(({ sys, res: r }) => (
        <div class="sysrow">
          <div><a href={`#/sistem/${sys.id}`}>{sys.name}</a> <Badge kind={sys.origin}>{ORIGIN_TR[sys.origin]}</Badge></div>
          <div class={`sysres ${r.status}`}>{r.status === 'sig' ? `İşaret: ${pickName(r.pick)}` : r.status === 'none' ? 'Sinyal yok' : 'Veri eksik / çalıştırılamadı'}{r.n != null ? ` · ${r.n} benzer maç` : ''}{r.reason ? <small> — {r.reason}</small> : null}</div>
        </div>
      ))}
      <div class="box info">
        <b>Ortak görünüm</b>
        <ul>
          {c.groups.map((g) => <li><b>{pickName(g.pick)}</b>: {g.systems.length} sistem ({g.systems.map((s) => s.name).join(', ')}){g.correlated.length ? <small class="warn"> — benzer veriye dayanan sistemler: {g.correlated.map((x) => x.join(' + ')).join('; ')}</small> : null}</li>)}
          <li>Sinyal vermeyen: {c.none.length} sistem</li>
          <li>Çalıştırılamayan (veri eksik): {c.na.length} sistem</li>
          <li>Çalışan toplam: {c.ran}</li>
        </ul>
        <p class="small">Aynı yöndeki sistem sayısı kazanma olasılığı değildir. Bu sistemlerin çoğu aynı MS oranlarından türediği için birbirinden bağımsız değildir. Kullanılan kaynaklar: football-data piyasa ortalaması, Matchbook/Smarkets borsa oranları ve football-data.co.uk geçmiş arşivi.</p>
        {user.length ? <p class="small">Sizin sistemleriniz yalnızca bu telefonda, sayfa açıkken hesaplanır; toplayıcı bunları kaydetmez.</p> : null}
      </div>
    </div>
  );
}

function Similar({ f, idxEntry }) {
  const [opt, setOpt] = useState({ src: f.q?.exch ? 'exch' : 'avg', tol: 0.03, sameLeague: false });
  const [run, setRun] = useState(0);
  const cov = useAsync(() => loadCoverage().catch(() => null), []);
  const histCode = cov.data?.leagues?.[f.lg]?.hist?.code || null;
  const st = useAsync(async () => {
    if (!run) return null;
    const codes = opt.sameLeague && histCode ? [histCode] : HIST_ALL;
    const { files, failed } = await loadHistMany(codes);
    const pool = makePool(files.map((x) => ({ ...x, code: x.code })));
    const q = f.q?.[opt.src] || {};
    const o = ['1', 'X', '2'].map((s) => q[`1x2||${s}`]?.[1]);
    if (o.some((x) => !x)) return { err: 'Bu maçta seçilen kaynakta tam MS oranı yok.' };
    const vec = fairProbs(o);
    const ids = findSimilar(pool, vec, { mode: 'prob', tol: opt.tol, histSrc: 'avg', histWhen: 'close' }, { before: f.k.slice(0, 10) });
    return { o, vec, d: distribution(pool, ids), failed, nPool: pool.rows.length, codes };
  }, [run]);
  const D = st.data?.d;
  return (
    <div>
      <p class="small">Kural: geçmiş maçın <b>piyasa ortalaması kapanış</b> oranlarından marjı çıkarılmış 1/X/2 olasılıklarının her biri, bu maçın seçilen kaynaktaki son maç önü olasılıklarından en fazla ±{(opt.tol * 100).toFixed(0)} puan farklıysa maç benzer sayılır. Yalnızca bu maçtan önceki tarihler kullanılır.</p>
      <div class="filters">
        <select value={opt.src} onChange={(e) => setOpt({ ...opt, src: e.currentTarget.value })}><option value="exch">Bu maçın borsa oranları</option><option value="avg">Bu maçın piyasa ortalaması (football-data)</option></select>
        <select value={opt.tol} onChange={(e) => setOpt({ ...opt, tol: +e.currentTarget.value })}>{[0.01, 0.02, 0.03, 0.05].map((t) => <option value={t}>±{t * 100} puan</option>)}</select>
        <label class="chk"><input type="checkbox" checked={opt.sameLeague} disabled={!histCode} onChange={(e) => setOpt({ ...opt, sameLeague: e.currentTarget.checked })} /> Yalnızca aynı lig {histCode ? `(${histCode})` : '(bu ligin geçmiş verisi yok)'}</label>
        <button class="btn" onClick={() => setRun(run + 1)}>Benzer maçları bul</button>
      </div>
      {st.loading && run ? <Loading text="Geçmiş veriler yükleniyor (ilk seferde birkaç MB)…" /> : null}
      {st.error && <ErrorBox error={st.error} />}
      {st.data?.err && <Note kind="warn">{st.data.err}</Note>}
      {D && (
        <div>
          <p><b>{D.n}</b> benzer maç bulundu ({st.data.nPool.toLocaleString('tr')} geçmiş maç arasında; {D.from || '—'} – {D.to || '—'}). Hedef olasılıklar: {st.data.vec.map((x) => fmtP(x)).join(' / ')}.</p>
          {D.n < 30 && <Note kind="warn">Örneklem küçük ({D.n}). Yüzdeler güvenilir değildir.</Note>}
          {D.n > 0 && (
            <div class="tbl-wrap"><table class="tbl">
              <thead><tr><th>Piyasa</th><th>Dağılım</th><th>Bu maçın adil olasılığı</th></tr></thead>
              <tbody>
                <tr><td>MS</td><td>1: {fmtP(D.r[1] / D.n)} · X: {fmtP(D.r.X / D.n)} · 2: {fmtP(D.r[2] / D.n)}</td><td>{st.data.vec.map((x) => fmtP(x)).join(' / ')}</td></tr>
                <tr><td>2,5 Alt/Üst</td><td>Üst {fmtP(D.ou.O / D.n)} · Alt {fmtP(D.ou.U / D.n)}</td><td>{(() => { const p = fairProbs([f.q?.[opt.src]?.['ou|2.5|O']?.[1], f.q?.[opt.src]?.['ou|2.5|U']?.[1]]); return p ? `Üst ${fmtP(p[0])}` : 'veri yok'; })()}</td></tr>
                <tr><td>Karşılıklı gol</td><td>Var {fmtP(D.kg.Y / D.n)} · Yok {fmtP(D.kg.N / D.n)}</td><td>{(() => { const p = fairProbs([f.q?.[opt.src]?.['btts||Y']?.[1], f.q?.[opt.src]?.['btts||N']?.[1]]); return p ? `Var ${fmtP(p[0])}` : 'veri yok'; })()}</td></tr>
                <tr><td>İY/MS ({D.nHt} maçta İY skoru var)</td><td>{Object.entries(D.htft).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}: ${fmtP(v / D.nHt, 0)}`).join(' · ') || 'veri yok'}</td><td>—</td></tr>
                <tr><td>En sık skorlar</td><td>{D.topScores.map(([s, n]) => `${s} (${n})`).join(', ')}</td><td>—</td></tr>
                <tr><td>Korner ortalaması</td><td>{D.cornersAvg != null ? `${D.cornersAvg.toFixed(1)} (${D.nCorner} maçta veri)` : 'veri yok'}</td><td>—</td></tr>
                <tr><td>Ligler</td><td colSpan="2"><small>{Object.entries(D.leagues).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, v]) => `${k}: ${v}`).join(', ')}</small></td></tr>
              </tbody>
            </table></div>
          )}
          <p class="muted small">Geçmiş yüzdeler gelecekteki maç için olasılık değildir. Geçmiş veri football-data.co.uk arşivindendir (Avrupa bahisçi ortalaması); Nesine geçmişi değildir. Eksik: geçmiş İY/MS, KG, korner ve kart ORANLARI arşivde yok (yalnızca sonuçları var).</p>
          {st.data.failed.length ? <Note kind="warn">Yüklenemeyen geçmiş dosyaları: {st.data.failed.map((x) => x[0]).join(', ')}</Note> : null}
        </div>
      )}
    </div>
  );
}

export function Detail({ id, idx }) {
  const [mid, month] = id.split('~');
  const st = useAsync(async () => {
    try { return { f: await loadMatch(mid) }; } catch (e) {
      if (month) { const rec = await loadRec(month); const r = rec.find((x) => x.id === mid); if (r) return { rec: r }; }
      throw e;
    }
  }, [id]);
  const [picked, setPicked] = useState(null);
  const S = useMemo(() => (st.data?.f ? structure(st.data.f) : null), [st.data]);
  if (st.loading) return <Loading />;
  if (st.error) return <ErrorBox error={st.error} title="Maç verisi alınamadı" />;
  if (st.data.rec) return <RecDetail r={st.data.rec} />;
  const f = st.data.f;
  const entry = idx?.matches?.find((m) => m.id === f.id) || {};
  const pk = picked || (S.S['1x2'] ? `1x2||${(() => { const e = f.q?.exch || f.q?.avg || {}; const a = e['1x2||1']?.[1], b = e['1x2||2']?.[1]; return a && b && b < a ? '2' : '1'; })()}` : null);
  const groups = GROUPS.map(([g, name]) => [g, name, Object.keys(S.S).filter((mk) => marketGroup(mk) === g)]).filter((x) => x[2].length);
  const missing = ['ht1x2', 'htft', 'dc', 'ou', 'btts', 'ah', 'cs', 'corners_ou', 'cards_ou', 'p_anytime'].filter((mk) => !S.S[mk]);
  return (
    <div class="detail">
      <a href="#/maclar" class="back">← Maçlar</a>
      <div class="dh">
        <div class="muted">{f.co} · {f.lgName} {f.cat !== 'M' ? <Badge kind="cat">{CAT_TR[f.cat]}</Badge> : null}</div>
        <h2>{f.h} – {f.a}</h2>
        <div>{trDateTime(f.k)} (Türkiye saati) · <b>{STATE_TR[f.st] || f.st}</b>
          {f.st === 'live' && f.live ? <> · <b class="live">{f.live.sc[0]}-{f.live.sc[1]}</b> ({f.live.clock || ''}, {ago(f.live.t)})</> : null}
          {f.sc ? <> · Sonuç <b>{f.sc.fh}-{f.sc.fa}</b>{f.sc.hh != null ? ` (İY ${f.sc.hh}-${f.sc.ha})` : ''} <small>kaynak: {f.sc.src}</small></> : null}
        </div>
        {f.moved ? <Note kind="warn">Başlama saati değişti: {trDateTime(f.moved.from)} → {trDateTime(f.moved.to)}</Note> : null}
        <div class="small muted">Kaynaklar: {Object.keys(f.ids).map((s) => `${SRC_TR[s]} (son görülme ${ago(f.seen?.[s])})`).join(' · ')}{f.url ? <> · <a href={f.url} target="_blank" rel="noopener">Smarkets’te aç</a></> : null}</div>
        <div class="small muted">Analiz zamanı: {trDateTime(f.upd)} · {Object.keys(f.odds).length} oran serisi</div>
        {(f.flags || []).length ? <div class="flags">{f.flags.map(([k, t]) => <div class="flag"><Badge kind="flag">{FLAG_TR[k]}</Badge> {t}</div>)}</div> : null}
      </div>

      <Ozet f={f} />

      <Section title="Ayrıntı: Avrupa – iddaa (Nesine) karşılaştırması" open={false}>
        <Compare S={S.S} colNames={S.colNames} f={f} />
      </Section>

      <Section title="Ayrıntı: oran hareketi" open={false}>
        {pk ? <MovementFor cells={S.S[pk.split('|')[0]]?.[pk.split('|')[1]]?.[pk.split('|')[2]] || {}} mk={pk.split('|')[0]} l={pk.split('|')[1]} sel={pk.split('|')[2]} colNames={S.colNames} series={f.odds} /> : <p class="muted">Oran kaydı yok.</p>}
        <p class="small muted">Başka bir seçimin hareketini görmek için aşağıdaki tabloda bir orana dokunun.</p>
      </Section>

      <Section title={`Ayrıntı: tüm piyasalar (${Object.keys(S.S).length})`} open={false}>
        <p class="small muted">Hücrelerde son maç önü oran ve ilk kayda göre değişim; “C” canlı oran. Soluk hücre: düşük likidite (borsada 10 birimden az) — fiyat güvenilmez olabilir. Oranlar geri (back) fiyatıdır.</p>
        {groups.map(([g, name, mks]) => (
          <Section title={`${name} (${mks.length})`} open={g === 'ms' || g === 'gol'}>
            {mks.map((mk) => <MarketTable mk={mk} lines={S.S[mk]} cols={S.cols} colNames={S.colNames} onPick={(p) => { setPicked(p); window.scrollTo({ top: 0, behavior: 'smooth' }); }} picked={pk} />)}
          </Section>
        ))}
      </Section>

      <Section title="Ayrıntı: oran sistemleri" open={false}>
        <SystemsPanel f={f} idxEntry={entry} pool={null} />
      </Section>

      <Section title="Benzer geçmiş maçlar" open={false}>
        <Similar f={f} idxEntry={entry} />
      </Section>

      <Section title="Kaynaklar ve eksik veriler" open={false}>
        <ul class="small">
          <li>Smarkets ve Matchbook: İngiltere merkezli bahis borsaları; oranlar borsadaki en iyi geri (back) fiyatıdır, komisyon dahil değildir.</li>
          <li>football-data.co.uk: Bet365, Pinnacle, piyasa ortalaması vb.; yalnızca MS, 2,5 alt/üst ve tek çizgi Asya handikapı; dosya genelde Cuma ve Salı güncellenir.</li>
          <li>Bu maçta bulunmayan piyasalar: {missing.map((m) => marketName(m)).join(', ') || 'yok'}.</li>
          <li>Nesine: sunucu otomatik çekmez; senin tarayıcından “Nesine aktar” ile alınır (bkz. Nesine sayfası).</li>
          <li>Flashscore: kullanım şartları otomatik veri toplamayı yasaklıyor; bağlanılmadı.</li>
          <li>Korner ve kart oranı: ücretsiz kaynaklarda bulunamadı (geçmişte yalnızca korner/kart SAYILARI var).</li>
        </ul>
      </Section>
    </div>
  );
}

function RecDetail({ r }) {
  const keys = Object.entries(r.o || {});
  return (
    <div class="detail">
      <a href="#/maclar" class="back">← Maçlar</a>
      <div class="dh"><div class="muted">{r.co} · {r.lgName}</div><h2>{r.h} – {r.a}</h2>
        <div>{trDateTime(r.k)} · {r.sc ? <b>{r.sc.fh}-{r.sc.fa}{r.sc.hh != null ? ` (İY ${r.sc.hh}-${r.sc.ha})` : ''}</b> : 'Sonuç alınamadı'}</div></div>
      <Note>Arşivlenmiş maç: yalnızca seçili piyasaların ilk ve son maç önü kayıtları saklanır.</Note>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Kaynak</th><th>Seçim</th><th>İlk</th><th>Son</th><th>Değişim</th></tr></thead><tbody>
        {keys.map(([k, v]) => { const p = parseKey(k); return <tr><td>{colName(p.src, p.bk)}</td><td>{selName(p.mk, p.sel, p.line)}</td><td>{fmtO(v[0])}</td><td>{fmtO(v[1])}</td><td>{v[2] !== v[3] ? fmtCh((v[1] - v[0]) / v[0]) : 'tek kayıt'}</td></tr>; })}
      </tbody></table></div>
    </div>
  );
}
