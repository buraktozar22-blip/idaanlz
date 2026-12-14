// Takım adı normalleştirme, kategori (erkek / kadın / genç / rezerv) tespiti ve eşleştirme puanı.
// Kural: Emin olunmayan eşleşme otomatik doğru kabul edilmez (eşik altında kalan birleştirilmez).

const STOP = new Set(['fc', 'cf', 'afc', 'sc', 'ac', 'ssc', 'sv', 'fk', 'sk', 'nk', 'bk', 'if', 'ik', 'cd', 'ca', 'cd', 'ud', 'sd', 'rcd', 'club', 'de', 'del', 'la', 'the', 'and', 'calcio', 'football', 'futbol', 'futebol', 'kulubu', 'spor', 'as', 'us', 'rc', 'vfl', 'vfb', 'tsg', 'bsc', 'sporting', 'clube', 'cp', 'jk', 'fbc', 'ks', 'cs', 'csd', 'deportivo', 'atletico', 'real', 'olympique', 'stade', 'racing', 'hsv', 'cfc', 'kv', 'krc', 'rsc', 'kaa', 'royal']);
// "real", "atletico" gibi kelimeler ayırt edicidir ama bazı kaynaklar yazmaz; puanlamada zayıf ağırlıkla kullanılır.
const WEAK = new Set(['real', 'atletico', 'olympique', 'stade', 'racing', 'sporting', 'deportivo', 'royal']);

// Kaynaklar arası bilinen yazım farkları (normalize edilmiş biçimde)
const ALIAS = {
  'man city': 'manchester city', 'man utd': 'manchester united', 'man united': 'manchester united',
  'spurs': 'tottenham', 'tottenham hotspur': 'tottenham', 'wolves': 'wolverhampton', 'wolverhampton wanderers': 'wolverhampton',
  'nottm forest': 'nottingham forest', "nott'm forest": 'nottingham forest', 'sheff utd': 'sheffield united', 'sheffield utd': 'sheffield united',
  'sheff wed': 'sheffield wednesday', 'sheffield weds': 'sheffield wednesday', 'west brom': 'west bromwich', 'west bromwich albion': 'west bromwich',
  'qpr': 'queens park rangers', 'brighton hove albion': 'brighton', 'bournemouth': 'bournemouth', 'leicester city': 'leicester',
  'inter': 'internazionale', 'inter milan': 'internazionale', 'milan': 'ac milan', 'ath bilbao': 'athletic bilbao', 'athletic club': 'athletic bilbao',
  'ath madrid': 'atletico madrid', 'atl madrid': 'atletico madrid', 'betis': 'real betis', 'sociedad': 'real sociedad', 'celta': 'celta vigo',
  'espanol': 'espanyol', 'bayern munich': 'bayern munchen', 'fc bayern munchen': 'bayern munchen', 'dortmund': 'borussia dortmund',
  "m'gladbach": 'borussia monchengladbach', 'mgladbach': 'borussia monchengladbach', 'monchengladbach': 'borussia monchengladbach',
  'leverkusen': 'bayer leverkusen', 'ein frankfurt': 'eintracht frankfurt', 'fc koln': 'koln', 'cologne': 'koln', 'hoffenheim': 'hoffenheim',
  'mainz': 'mainz 05', 'psg': 'paris saint germain', 'paris sg': 'paris saint germain', 'st etienne': 'saint etienne',
  'galatasaray': 'galatasaray', 'fenerbahce': 'fenerbahce', 'besiktas': 'besiktas', 'buyuksehyr': 'basaksehir', 'istanbul basaksehir': 'basaksehir',
  'ad demirspor': 'adana demirspor', 'karagumruk': 'fatih karagumruk', 'gaziantep': 'gaziantep fk', 'kasimpasa': 'kasimpasa',
  'sp lisbon': 'sporting lisbon', 'sporting cp': 'sporting lisbon', 'sporting': 'sporting lisbon', 'fc porto': 'porto', 'sp braga': 'braga',
  'psv eindhoven': 'psv', 'az alkmaar': 'az', 'nec nijmegen': 'nec', 'for sittard': 'fortuna sittard', 'g a eagles': 'go ahead eagles',
  'st gilloise': 'union saint gilloise', 'union sg': 'union saint gilloise', 'club brugge': 'brugge', 'club bruges': 'brugge',
  'olympiakos': 'olympiacos', 'paok salonika': 'paok', 'aek': 'aek athens', 'hearts': 'heart of midlothian', 'hibs': 'hibernian',
  'celtic glasgow': 'celtic', 'rangers glasgow': 'rangers',
};

/** Aksan/Türkçe karakterleri sadeleştirip küçük harfe çevirir. */
export function fold(s) {
  return (s || '')
    .toLowerCase()
    .replace(/ı/g, 'i').replace(/İ/g, 'i').replace(/ß/g, 'ss').replace(/ø/g, 'o').replace(/æ/g, 'ae').replace(/ł/g, 'l').replace(/đ/g, 'd')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9' ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Takım kategorisi: 'W' kadın, 'Y' genç (U17–U23), 'R' rezerv/B takımı, 'M' (erkek A takımı varsayılan) */
export function teamCategory(name, competition = '') {
  const raw = name || '';
  const s = ` ${fold(name)} `;
  const c = ` ${fold(competition)} `;
  const WRE = /\b(women|womens|ladies|femenino|femenina|feminine|feminin|frauen|femminile|dames|kadin|vrouwen|damer|kvinner|kvinnor|naiset|wsl|nwsl)\b/;
  if (/\(W\)/i.test(raw) || / w $/.test(s) || WRE.test(s) || WRE.test(c)) return 'W';
  const YRE = /\b(u ?1[5-9]|u ?2[0-3]|sub ?1[5-9]|sub ?2[0-3]|youth|primavera|juvenil|junior|juniors|olympic)\b/;
  if (YRE.test(s) || YRE.test(c)) return 'Y';
  if (/ (ii|iii|b|reserves|reserve|res|amateure) $/.test(s) || /^ jong /.test(s)) return 'R';
  return 'M';
}

/** Eşleştirme için normalize ad (kategori ekleri çıkarılmış) */
export function normTeam(name) {
  let s = fold(name)
    .replace(/\(w\)|\bw\b|\bwomen\b|\bwomens\b|\bladies\b|\bfemenino\b|\bfeminine\b|\bfrauen\b/g, ' ')
    .replace(/\s+/g, ' ').trim();
  if (ALIAS[s]) s = ALIAS[s];
  return s;
}

function tokens(name) {
  const s = normTeam(name);
  const t = s.split(' ').filter((x) => x && !(STOP.has(x) && !WEAK.has(x)) && !/^\d{4}$/.test(x));
  return t.length ? t : s.split(' ');
}

/** İki takım adının benzerliği 0..1 */
export function teamSimilarity(a, b) {
  const na = normTeam(a), nb = normTeam(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  const ta = tokens(a), tb = tokens(b);
  const strong = (arr) => arr.filter((x) => !WEAK.has(x));
  const sa = strong(ta), sb = strong(tb);
  const A = sa.length ? sa : ta, B = sb.length ? sb : tb;
  let hit = 0;
  for (const x of A) {
    if (B.some((y) => y === x || (x.length >= 4 && y.startsWith(x)) || (y.length >= 4 && x.startsWith(y)) || (x.length >= 3 && y.length >= 3 && (x.startsWith(y) || y.startsWith(x)) && Math.min(x.length, y.length) >= 3 && A.length === 1))) hit++;
  }
  const score = hit / Math.max(A.length, B.length);
  // birleşik yazımlar: "hoffenheim" vs "1899 hoffenheim" zaten tokenlarla yakalanır
  const ja = A.join(''), jb = B.join('');
  if (ja === jb) return 0.95;
  if (ja.length >= 5 && jb.length >= 5 && (ja.includes(jb) || jb.includes(ja))) return Math.max(score, 0.8);
  return score;
}

/** İki maçın aynı maç olma puanı. kickoff farkı dakika cinsinden. */
export function matchScore(a, b, maxMinutes = 45) {
  if (a.cat && b.cat && a.cat !== b.cat) return 0;
  const dt = Math.abs(Date.parse(a.kickoff) - Date.parse(b.kickoff)) / 60000;
  if (dt > maxMinutes) return 0;
  const h = teamSimilarity(a.home, b.home), w = teamSimilarity(a.away, b.away);
  if (h < 0.5 || w < 0.5) return 0;
  return ((h + w) / 2) * (dt <= 5 ? 1 : dt <= 20 ? 0.97 : 0.9);
}
