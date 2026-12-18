// Nesine bülteni: KULLANICININ KENDİ TARAYICISINDAN aktarım.
// Sunucu (GitHub Actions) Nesine'ye bağlanmaz. Kullanıcı www.nesine.com açıkken yer imine dokunur;
// kod, Nesine sayfasının kendisinin de yüklediği bülteni o tarayıcıda okur, sıkıştırır ve uygulamaya adres (#) ile geçirir.
// Veri yalnızca kullanıcının telefonunda (localStorage) saklanır, herkese açık veri dalına yazılmaz.

// Nesine pazar kodu (MST) -> uygulama piyasası ve seçim sırası (OCA "N" sırasına göre).
// Kod tablosu glorks111/iddaa deposundaki iddaa_bot/pazarlar.py ile aynı.
export const NES_MST = {
  1: ['1x2', ['1', 'X', '2']],
  88: ['ht1x2', ['1', 'X', '2']],
  36: ['2h1x2', ['1', 'X', '2']],
  92: ['dc', ['1X', '12', 'X2']],
  77: ['htdc', ['1X', '12', 'X2']],
  101: ['ou', ['U', 'O'], true],
  60: ['htou', ['U', 'O'], true],
  603: ['hou', ['U', 'O'], true],
  604: ['aou', ['U', 'O'], true],
  89: ['btts', ['Y', 'N']],
  720: ['htbtts', ['Y', 'N']],
  90: ['htft', ['1/1', '1/X', '1/2', 'X/1', 'X/X', 'X/2', '2/1', '2/X', '2/2']],
  91: ['oe', ['odd', 'even']],
  100: ['eh', ['1', 'X', '2'], true], // handikaplı MS; çizgi ev sahibinin golüne eklenir (sov 1 = ev +1)
};

export const NESINE_FEED = 'https://cdnbulten.nesine.com/api/bulten/getprebultenfull';

/** Yer imi (bookmarklet) kodu. app: uygulamanın tam adresi (ör. https://buraktozar22-blip.github.io/idaanlz/) */
export function bookmarklet(app, everyMin = 5) {
  const codes = Object.keys(NES_MST).join(',');
  // İlk dokunuşta uygulama yeni sekmede açılır; Nesine sekmesi açık kaldıkça her ${everyMin} dakikada bir aynı bülten
  // senin tarayıcında yeniden okunur ve uygulama sekmesine gönderilir. Nesine sekmesi kapanınca durur.
  const src = `(function(){if(window.__nesAktar){alert('Nesine aktar zaten çalışıyor.');return}var A=${JSON.stringify(app)};var w=null;try{w=window.open(A+'#/nesine-bekle','_blank')}catch(e){}
var K={};[${codes}].forEach(function(c){K[c]=1});var bar=document.createElement('div');bar.style.cssText='position:fixed;left:0;right:0;bottom:0;z-index:2147483647;background:#0f172a;color:#fff;font:13px sans-serif;padding:6px 10px;text-align:center';document.body.appendChild(bar);
function say(t){bar.textContent='Nesine aktar: '+t}
function run(){if(w&&w.closed){clearInterval(window.__nesAktar);window.__nesAktar=0;say('uygulama sekmesi kapandı, durdu.');return}
fetch(${JSON.stringify(NESINE_FEED)},{cache:'no-store'}).then(function(r){if(!r.ok)throw new Error('HTTP '+r.status);return r.json()}).then(function(d){
var now=Date.now(),out=[];((d.sg&&d.sg.EA)||[]).forEach(function(e){if(e.TYPE!==1||!(e.ESD>now-6e5)||e.ESD>now+8*864e5)return;var ms=[];
(e.MA||[]).forEach(function(m){if(!K[m.MST]||!m.OCA)return;var s=+(m.SOV||0);if((m.MST==101||m.MST==60)&&[0.5,1.5,2.5,3.5,4.5].indexOf(s)<0)return;
ms.push(m.MST+':'+s+':'+m.OCA.slice().sort(function(a,b){return a.N-b.N}).map(function(o){return o.O}).join(':'))});
if(ms.length)out.push([e.C,Math.round(e.ESD/6e4),encodeURIComponent(e.HN),encodeURIComponent(e.AN),e.LC||0,ms.join(',')].join(';'))});
if(!out.length)throw new Error('bültende futbol maçı bulunamadı');
var u=A+'#/nesine-al/'+Math.round(now/6e4)+'|'+out.join('|');var t=new Date().toLocaleTimeString('tr-TR',{hour:'2-digit',minute:'2-digit'});
if(w&&!w.closed){w.location.href=u;say(out.length+' maç aktarıldı ('+t+'). Bu sekme açık kaldıkça ${everyMin} dakikada bir yenilenir.')}else{clearInterval(window.__nesAktar);location.href=u}})
.catch(function(x){say('hata: '+x.message);if(!window.__nesAktar||window.__nesFirst){alert('Nesine aktarma olmadı: '+x.message+'\\nBu yer imine www.nesine.com sayfası açıkken dokunun.');clearInterval(window.__nesAktar);window.__nesAktar=0}}).then(function(){window.__nesFirst=0})}
window.__nesFirst=1;window.__nesAktar=setInterval(run,${everyMin}*6e4);say('bülten okunuyor…');run()})();`;
  return 'javascript:' + src.replace(/\n/g, '');
}

/** "#/nesine-al/<...>" içeriğini çözer */
export function parseTransfer(raw) {
  const parts = raw.split(/\||%7C/i);
  const t = +parts[0];
  if (!(t > 0)) throw new Error('Aktarım verisi okunamadı');
  const events = [];
  for (const p of parts.slice(1)) {
    const f = p.split(';');
    if (f.length < 6) continue;
    const odds = {};
    for (const m of f[5].split(',')) {
      const [mst, sov, ...os] = m.split(':');
      const def = NES_MST[mst];
      if (!def) continue;
      const [mk, sels, hasLine] = def;
      if (os.length !== sels.length) continue;
      const line = hasLine ? +sov : null;
      os.forEach((o, i) => { const v = +o; if (v > 1.01) odds[`${mk}|${line ?? ''}|${sels[i]}`] = v; });
    }
    events.push({ c: +f[0], k: new Date(+f[1] * 60000).toISOString(), h: decodeURIComponent(f[2]), a: decodeURIComponent(f[3]), lc: +f[4], odds });
  }
  return { t, events };
}
