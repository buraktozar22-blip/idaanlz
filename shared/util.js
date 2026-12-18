// Ortak yardımcılar (tarayıcı ve Node). Bağımlılık yok.

export const TR_TZ = 'Europe/Istanbul';

/** Bir saat dilimindeki yerel tarih+saati UTC ISO'ya çevirir. date: 'YYYY-MM-DD', time: 'HH:MM' */
export function zonedToUtc(date, time, tz) {
  const [y, mo, d] = date.split('-').map(Number);
  const [h, mi] = (time || '00:00').split(':').map(Number);
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  // tz'nin bu andaki ofsetini bul (iki tur yeterli)
  let ts = guess;
  for (let i = 0; i < 2; i++) {
    const off = tzOffsetMinutes(ts, tz);
    ts = guess - off * 60000;
  }
  return new Date(ts).toISOString();
}

export function tzOffsetMinutes(ts, tz) {
  const f = new Intl.DateTimeFormat('en-US', {
    timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
  });
  const p = Object.fromEntries(f.formatToParts(new Date(ts)).map((x) => [x.type, x.value]));
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  return Math.round((asUtc - Math.floor(ts / 1000) * 1000) / 60000);
}

/** UTC ISO -> Türkiye saatiyle 'YYYY-MM-DD' */
// Biçimlendiriciler bir kez kurulur (her çağrıda yeni Intl nesnesi kurmak telefonda listeyi yavaşlatıyordu)
const F_DATE = new Intl.DateTimeFormat('en-CA', { timeZone: TR_TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
const F_TIME = new Intl.DateTimeFormat('tr-TR', { timeZone: TR_TZ, hour: '2-digit', minute: '2-digit' });
const F_DT = new Intl.DateTimeFormat('tr-TR', { timeZone: TR_TZ, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const memo = new Map();
export function trDate(iso) {
  let v = memo.get(iso);
  if (v === undefined) { v = F_DATE.format(new Date(iso)); if (memo.size > 20000) memo.clear(); memo.set(iso, v); }
  return v;
}
export function trTime(iso) {
  return F_TIME.format(new Date(iso));
}
export function trDateTime(iso) {
  if (!iso) return '—';
  return F_DT.format(new Date(iso));
}

/** 'DD/MM/YYYY' veya 'DD/MM/YY' -> 'YYYY-MM-DD' */
export function dmyToIso(s) {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/.exec((s || '').trim());
  if (!m) return null;
  let y = +m[3];
  if (y < 100) y += y > 70 ? 1900 : 2000;
  return `${y}-${String(m[2]).padStart(2, '0')}-${String(m[1]).padStart(2, '0')}`;
}

export function num(v) {
  if (v === undefined || v === null || v === '') return null;
  const n = typeof v === 'number' ? v : parseFloat(String(v).replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

export const round = (x, d = 2) => (x == null ? null : Math.round(x * 10 ** d) / 10 ** d);

/** Basit CSV ayrıştırıcı (tırnaklı alanları destekler). İlk satır başlık. */
export function parseCsv(text) {
  text = text.replace(/^﻿/, '');
  const rows = [];
  let row = [], field = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else q = false; }
      else field += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.length > 1 || row[0] !== '') rows.push(row);
      row = [];
    } else field += c;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  if (!rows.length) return [];
  const head = rows[0].map((h) => h.trim());
  return rows.slice(1).map((r) => {
    const o = {};
    head.forEach((h, i) => { if (h) o[h] = (r[i] ?? '').trim(); });
    return o;
  });
}

export function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(36);
}

export const pct = (x, d = 1) => (x == null ? '—' : `%${(x * 100).toFixed(d).replace('.', ',')}`);
export const fmtOdd = (o) => (o == null ? '—' : o.toFixed(2).replace('.', ','));
