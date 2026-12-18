// Veri katmanı: toplayıcının "data" dalına yazdığı JSON dosyaları okunur.
// Varsayılan adres raw.githubusercontent.com (CORS açık, ~5 dk önbellek). ?data=<adres> ile değiştirilebilir (yerel test).

const qs = new URLSearchParams(location.search);
export const DATA_BASE = (qs.get('data') || localStorage.getItem('dataBase') || 'https://raw.githubusercontent.com/buraktozar22-blip/idaanlz/data/').replace(/\/?$/, '/');

const cache = new Map();

export class DataError extends Error {}

async function fetchJson(file, { fresh = false } = {}) {
  const url = DATA_BASE + file + (fresh ? `?t=${Date.now()}` : '');
  let r;
  try {
    r = await fetch(url, { cache: fresh ? 'no-store' : 'default' });
  } catch (e) {
    throw new DataError(`Veri dosyasına ulaşılamadı (${file}). İnternet bağlantısını kontrol edin. Ayrıntı: ${e.message}`);
  }
  if (r.status === 404) throw new DataError(`Veri dosyası henüz yok (${file}). Toplayıcı bu dosyayı hiç üretmemiş olabilir.`);
  if (!r.ok) throw new DataError(`Veri dosyası okunamadı (${file}): HTTP ${r.status}`);
  return r.json();
}

export function load(file, opt) {
  if (!opt?.fresh && cache.has(file)) return cache.get(file);
  const p = fetchJson(file, opt).catch((e) => { cache.delete(file); throw e; });
  cache.set(file, p);
  return p;
}

export const loadIndex = (fresh) => load('index.json', { fresh });
export const loadStatus = (fresh) => load('status.json', { fresh });
export const loadCoverage = () => load('coverage.json');
export const loadMarkets = () => load('markets.json');
export const loadMatch = (id) => load(`m/${id}.json`);
export const loadHist = (code) => load(`hist/${code}.json`);
export const loadSignals = (mon) => load(`signals/${mon}.json`);
export const loadRec = (mon) => load(`rec/${mon}.json`);

export const HIST_MAIN = ['E0', 'E1', 'E2', 'E3', 'EC', 'SC0', 'SC1', 'SC2', 'SC3', 'D1', 'D2', 'I1', 'I2', 'SP1', 'SP2', 'F1', 'F2', 'N1', 'B1', 'P1', 'T1', 'G1'];
export const HIST_EXTRA = ['ARG', 'AUT', 'BRA', 'CHN', 'DNK', 'FIN', 'IRL', 'JPN', 'MEX', 'NOR', 'POL', 'ROU', 'RUS', 'SWE', 'SWZ', 'USA'];
export const HIST_ALL = [...HIST_MAIN, ...HIST_EXTRA];

/** Birden fazla geçmiş dosyasını yükler; yüklenemeyenleri ayrıca döndürür */
export async function loadHistMany(codes, onProgress) {
  const files = [], failed = [];
  let done = 0;
  await Promise.all(codes.map(async (c) => {
    try { files.push(await loadHist(c)); } catch (e) { failed.push([c, e.message]); }
    done++; onProgress?.(done, codes.length);
  }));
  files.sort((a, b) => codes.indexOf(a.code) - codes.indexOf(b.code));
  return { files, failed };
}

// ---- Yerel (telefonda) saklanan kullanıcı verisi ----
const LS = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { localStorage.setItem(k, JSON.stringify(v)); },
};
export const favs = { all: () => new Set(LS.get('favs', [])), toggle(id) { const s = favs.all(); s.has(id) ? s.delete(id) : s.add(id); LS.set('favs', [...s]); return s; } };
export const userSystems = {
  all: () => LS.get('userSystems', []),
  save(sys) { const a = userSystems.all().filter((x) => x.id !== sys.id); a.push(sys); LS.set('userSystems', a); },
  remove(id) { LS.set('userSystems', userSystems.all().filter((x) => x.id !== id)); },
};
