// HTTP katmanı: tanımlı User-Agent, zaman aşımı, otomatik yeniden deneme (üstel bekleme), 429'da bekleme.
export const UA = 'oran-arastirma/1.0 (kisisel, ticari olmayan arastirma araci; github.com/buraktozar22-blip/idaanlz)';

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export class HttpError extends Error {
  constructor(status, url, body) {
    super(`HTTP ${status} ${url}`);
    this.status = status; this.url = url; this.body = body;
  }
}

export async function get(url, { as = 'json', tries = 4, timeout = 45000, headers = {} } = {}) {
  let last;
  for (let i = 0; i < tries; i++) {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), timeout);
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: as === 'json' ? 'application/json' : '*/*', ...headers }, signal: ctl.signal, redirect: 'follow' });
      if (r.status === 429) {
        const wait = (+r.headers.get('retry-after') || +r.headers.get('x-ratelimit-reset') || 30) * 1000;
        last = new HttpError(429, url, '');
        await sleep(Math.min(wait, 70000));
        continue;
      }
      if (!r.ok) {
        const body = (await r.text()).slice(0, 300);
        last = new HttpError(r.status, url, body);
        if (r.status >= 500) { await sleep(2000 * 2 ** i); continue; }
        throw last; // 4xx: yeniden deneme anlamsız
      }
      if (as === 'json') {
        const txt = await r.text();
        try { return JSON.parse(txt); } catch { throw new HttpError(r.status, url, `JSON değil: ${txt.slice(0, 120)}`); }
      }
      return as === 'text' ? await r.text() : Buffer.from(await r.arrayBuffer());
    } catch (e) {
      last = e;
      if (e instanceof HttpError && e.status < 500 && e.status !== 429) throw e;
      await sleep(1500 * 2 ** i);
    } finally {
      clearTimeout(t);
    }
  }
  throw last;
}

/** Bir hata nesnesini kullanıcıya gösterilecek kısa Türkçe açıklamaya çevirir */
export function explain(e) {
  if (!e) return '';
  if (e instanceof HttpError) {
    if (e.status === 403) return /cloudflare|blocked/i.test(e.body) ? 'Kaynak isteği engelledi (403, bot koruması). Koruma aşılmaya çalışılmadı.' : 'Erişim reddedildi (403).';
    if (e.status === 401) return 'Kimlik doğrulama/anahtar gerekiyor (401).';
    if (e.status === 404) return 'Adres bulunamadı (404).';
    if (e.status === 429) return 'İstek sınırı aşıldı (429); bir sonraki çalışmada tekrar denenecek.';
    return `Sunucu hatası (HTTP ${e.status}).`;
  }
  if (e.name === 'AbortError') return 'Zaman aşımı.';
  return `Bağlantı hatası: ${e.message}`;
}
