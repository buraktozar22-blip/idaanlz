// Araştırılan tüm kaynaklar ve gerçek bağlantı testi sonuçları (13–14.12.2026, bu oturumda istek atılarak).
// Otomatik bağlı kaynakların (sm, mb, fd) güncel durumu status.json'dan gelir; buradaki bilgi kaynağın kendisi hakkındadır.

export const SOURCES = [
  {
    id: 'sm', name: 'Smarkets (bahis borsası, İngiltere)', url: 'https://docs.smarkets.com/', auto: true,
    data: 'Maç listesi, canlı/biten skor (İY dahil), ~110 piyasa/maç: MS, İY, 2Y, İY/MS, çifte şans, beraberlikte iade, tüm alt/üst çizgileri, İY/2Y alt/üst, takım golleri, KG (MS/İY/2Y), tek/çift, gol sayısı/aralığı, doğru skor (MS/İY), Asya ve Avrupa handikapı (MS/İY), kazanma farkı, kombine piyasalar, ilk gol dakikası, oyuncu (gol, şut, kart, faul, kurtarış)',
    leagues: '~80 lig/kupa (Avrupa, Güney/Kuzey Amerika, Asya, Afrika, kadın ligleri, U21, UEFA kupaları)',
    free: 'Ücretsiz, hesapsız okuma', key: 'Gerekmiyor', freq: 'Toplayıcı ~30 dk’da bir; fiyat uç noktası anahtarsız dakikada 20 istekle sınırlı',
    history: 'Geçmiş oran yok; uygulama kurulumdan itibaren kendi kaydını tutar',
    terms: 'Belgelenmiş açık API. Belgede: “kısıtlamasız en güncel fiyat için API kullanıcısı olmak gerekir” — anahtarsız fiyatlar kısıtlı/gecikmeli olabilir.',
    test: 'Başarılı: 414–550 maç, 38.964 piyasa listelendi; fiyat ve canlı skor alındı.',
  },
  {
    id: 'mb', name: 'Matchbook (bahis borsası)', url: 'https://developers.matchbook.com/', auto: true,
    data: 'Maç listesi ve ~19 piyasa: MS, İY sonucu, İY/MS, çifte şans, beraberlikte iade, alt/üst (0,5–9,5), İY alt/üst, takım golleri, KG, tek/çift, doğru skor (MS/İY), Asya handikapı (çeyrek çizgiler dahil), MS+KG, MS+alt/üst, gol yemeden kazanır',
    leagues: '~70 lig/kupa', free: 'Ücretsiz', key: 'Gerekmiyor (OpenAPI’de security: [])', freq: 'Toplayıcı ~30 dk’da bir; sınır dakikada 700 istek',
    history: 'Geçmiş oran yok; uygulama kendi kaydını tutar',
    terms: 'Fair Usage Policy 3.5(c): veriyi üçüncü kişilere satmak/yeniden dağıtmak yasak. Bu araç kişisel kullanım içindir; bağlantıyı başkalarıyla paylaşmayın.',
    test: 'Başarılı: 128–201 maç, 7.427 oran seçimi; skor vermiyor.',
  },
  {
    id: 'fd', name: 'football-data.co.uk', url: 'https://www.football-data.co.uk/data.php', auto: true,
    data: 'Yaklaşan maçlar + Bet365, Betfred, BetVictor, Bwin, Paddy Power, Sky Bet, Pinnacle, piyasa ortalaması/en yüksek, Betfair Exchange (MS, 2,5 alt/üst, tek Asya handikap çizgisi). Geçmiş: skor, İY skoru, şut/korner/kart/faul sayıları, ön-kapanış ve kapanış oranları',
    leagues: '22 ana Avrupa ligi (Türkiye Süper Lig dahil) + 16 ek lig (Arjantin, Avusturya, Brezilya, Çin, Danimarka, Finlandiya, İrlanda, Japonya, Meksika, Norveç, Polonya, Romanya, Rusya, İsveç, İsviçre, ABD)',
    free: 'Ücretsiz', key: 'Gerekmiyor', freq: 'Fikstür 6 saatte bir, güncel sezon günde bir indirilir (site genelde Cuma ve Salı günceller)',
    history: 'Uygulamaya 2019/20’den bugüne yüklendi (site 1993’e kadar gider). Ek liglerde yalnızca MS skoru ve kapanış 1X2.',
    terms: '“Kullanımı yalnızca bireyler içindir; ticari ürünler veya otomatik bot/kazıyıcı/YZ ile veri eğitim ürünleri için değildir.” Kişisel, ticari olmayan, düşük sıklıklı kullanım.',
    test: 'Başarılı: 184 yaklaşan maç (21 lig) + ek liglerde yaklaşan maçlar; geçmiş CSV dosyaları okundu.',
  },
  {
    id: 'nesine', name: 'Nesine.com', url: 'https://www.nesine.com/', auto: false, state: 'user_transfer', note: 'Nesine’deki iddaa oranları, yukarıdaki iddaa.com resmî bülteniyle aynıdır ve otomatik toplanır. Yer imiyle aktarma artık gerekmez (isteğe bağlı).',
    data: 'iddaa programı ve oranları (MS, İY, 2Y, çifte şans, alt/üst 0,5–4,5, İY alt/üst, takım golleri, KG, İY KG, İY/MS, tek/çift)', free: 'Ücretsiz', key: 'Gerekmiyor',
    terms: 'Sunucu (GitHub) Nesine’ye bağlanmaz: www.nesine.com/robots.txt “//bulten.nesine.com*” ve “//api.nesine.com*” için botlara izin vermiyor. Bülten, kullanıcı Nesine sayfası açıkken “Nesine aktar” yer imine dokununca KULLANICININ KENDİ TARAYICISINDA okunur (Nesine sayfasının kendisinin de yüklediği cdnbulten.nesine.com bülteni) ve yalnızca o telefonda saklanır.',
    test: 'Biçim, glorks111/iddaa deposundaki kayıtlı gerçek Nesine bülteni dosyalarıyla test edildi. Canlı aktarım kullanıcının telefonunda yapılır; bu sunucudan Nesine’ye istek atılmadı.',
  },
  {
    id: 'id', name: 'iddaa.com (resmî iddaa bülteni)', url: 'https://www.iddaa.com/', auto: true,
    data: 'Resmî iddaa programı ve oranları: MS, İY, 2Y, çifte şans (MS/İY), alt/üst 0,5–4,5, İY alt/üst, takım golleri, KG, İY KG, İY/MS, tek/çift. Nesine, Bilyoner, Misli vb. tüm bayilerde aynı oranlar.',
    free: 'Ücretsiz', key: 'Gerekmiyor',
    terms: 'www.iddaa.com/robots.txt claude-code dahil yapay zekâ ajanlarına “Allow: /” diyor; oranları veren sportsbookv2.iddaa.com’da robots.txt yok. Not: iddaa.com Üyelik Sözleşmesi md. 3.26 üyeler için robotla içerik toplamayı yasaklıyor; toplayıcı üye hesabı kullanmaz. Tur başına tek istek (~30 dk’da bir).',
    test: '14.12.2026: istek başarılı (HTTP 200), 214 futbol maçı, 5.633 oran. Nesine’de görünen oran = bültendeki “wodd” alanı (kayıtlı Nesine bülteniyle 8/8 piyasa birebir aynı). 17.12.2026: iddaa.com sitesinin kendi programında görünen oran = “odd” alanı (FC Andorra–Tenerife MS 1,65 / 3,05 / 3,51; Nesine 1,61 / 2,98 / 3,42). Uygulama ikisini ayrı kaydeder.',
    markets: 'MS, İY, 2Y, ÇŞ, İY ÇŞ, A/Ü, İY A/Ü, ev/dep gol A/Ü, KG, İY KG, İY/MS, tek/çift',
  },
  {
    id: 'idr', name: 'iddaa.com Canlı Sonuçlar (maç sonuçları ve lig adları)', url: 'https://www.iddaa.com/', auto: true,
    data: 'Biten maçların maç sonu ve ilk yarı skoru, korner ve kart sayıları; oynanan maçlarda dakika ve skor; iddaa bültenindeki liglerin Türkçe adları. Sinyallerin sonuçlandırılması ve İY/MS kontrolü için kullanılır.',
    free: 'Ücretsiz', key: 'Gerekmiyor',
    terms: 'iddaa.com “Canlı Sonuçlar” sayfasının kullandığı statisticsv2.iddaa.com/live-results ve sportsbookv2.iddaa.com/sportsbook/competitions. Üye hesabı kullanılmaz; tur başına gün başına tek istek (en çok 6 gün) + lig listesi.',
    test: '16.12.2026: istek başarılı (HTTP 200); maç kimlikleri bülten kimlikleriyle aynı, 277 lig adı.',
    markets: 'Sonuç (MS, İY), korner, kart',
  },
  {
    id: 'oddspapi', name: 'OddsPapi', url: 'https://oddspapi.io/', auto: false, state: 'paid',
    data: 'Avrupa şirketleri; iddaa beslemesi “restricted feed”', free: 'Ücretsiz 250 istek/ay; iddaa için ücretli/talep üzerine', key: 'API anahtarı + hesap gerekir',
    terms: 'iddaa beslemesi ücretsiz planda yok; fiyat sitede yazmıyor.', test: 'Anahtar olmadığından veri alınamadı (önceki projede 401 yanıtı doğrulanmıştı).',
  },
  {
    id: 'theoddsapi', name: 'The Odds API', url: 'https://the-odds-api.com/', auto: false, state: 'needs_key',
    data: 'Avrupa bahis şirketleri (MS, alt/üst, ek piyasalar kredili), son 3 gün skor; geçmiş oran ücretli planda', free: 'Ücretsiz 500 kredi/ay', key: 'API anahtarı (hesap) gerekir',
    terms: '—', test: 'Anahtarsız istek 401 döndü (14.12.2026). Anahtarsız çalışan kaynaklar yeterli olduğu için istenmedi.',
  },
  {
    id: 'flashscore', name: 'Flashscore', url: 'https://www.flashscore.com/', auto: false, state: 'not_permitted',
    data: 'Avrupa oranları ve hareketleri', free: '—', key: '—',
    terms: 'Kullanım şartları (Livesport s.r.o., flashscore.com/terms-of-use, 14.12.2026 okundu): md. 2.10 izinsiz otomatik istek ve “scraping”i, md. 2.9 veritabanı içeriğinin çıkarılmasını yasaklıyor; md. 2.2 ticari kullanımı yasaklıyor. Herkese açık API yok.',
    test: 'Bağlanılmadı. Uygulamadaki Avrupa oranları Smarkets/Matchbook/football-data’dan gelir ve “Flashscore” etiketi taşımaz.',
  },
  {
    id: 'sofascore', name: 'Sofascore', url: 'https://www.sofascore.com/', auto: false, state: 'blocked',
    data: 'Fikstür, skor, oran', free: '—', key: '—', terms: 'Resmî açık API yok.', test: 'API isteği 403 ile engellendi; koruma aşılmaya çalışılmadı.',
  },
  {
    id: 'thesportsdb', name: 'TheSportsDB', url: 'https://www.thesportsdb.com/', auto: false, state: 'blocked',
    data: 'Fikstür, skor (oran yok)', free: 'Ücretsiz test anahtarı', key: 'Test anahtarı “3”', terms: '—', test: 'İstek 403 döndü (bu ortamdan).',
  },
  {
    id: 'footballdataorg', name: 'football-data.org', url: 'https://www.football-data.org/', auto: false, state: 'needs_key',
    data: 'Fikstür, skor (12 lig ücretsiz; Süper Lig ücretli katmanda)', free: 'Ücretsiz katman', key: 'Ücretsiz hesap + anahtar', terms: '—', test: 'Bağlanmadı: Smarkets skorları ve football-data.co.uk sonuçları yeterli.',
  },
  {
    id: 'openligadb', name: 'OpenLigaDB', url: 'https://www.openligadb.de/', auto: false, state: 'available',
    data: 'Almanya ligleri fikstür/skor (oran yok)', free: 'Ücretsiz, ODbL lisansı', key: 'Gerekmiyor', terms: 'Açık lisans, atıf gerekli.', test: 'Yanıt alındı; bu sürümde bağlanmadı (Smarkets skorları Almanya liglerini de kapsıyor).',
  },
  {
    id: 'espn', name: 'ESPN / Kambi / Pinnacle site uç noktaları', url: '', auto: false, state: 'not_permitted',
    data: 'Fikstür/oran', free: '—', key: '—', terms: 'Belgelenmemiş iç uç noktalar; resmî kullanım izni yok.', test: 'Bazıları yanıt veriyor ama izinsiz iç uç nokta oldukları için kullanılmadı.',
  },
];

export const STATE_INFO = {
  ok: ['Bağlı ve veri alındı', 'ok'],
  stale: ['Bağlı ama veri eski', 'warn'],
  needs_key: ['Hesap veya anahtar gerekiyor', 'warn'],
  paid: ['Ücretli plan gerekiyor', 'warn'],
  unreachable: ['Erişilemiyor', 'err'],
  blocked: ['Kaynak tarafından engellendi', 'err'],
  temp_error: ['Geçici hata', 'err'],
  no_data: ['Bu özellik için veri mevcut değil', 'warn'],
  not_permitted: ['Kullanım şartları/robots izin vermiyor', 'err'],
  available: ['Erişilebilir, bağlanmadı', 'muted'],
  user_transfer: ['Senin tarayıcından aktarılıyor', 'ok'],
  never: ['Toplayıcı henüz hiç çalışmadı', 'err'],
};
