// --- KÜRESEL (GLOBAL) DEĞİŞKENLER ---
/** Derslerdeki kişilerin görünen adları (kurs.js doldurur): uid -> { displayName, role } */
const dbUsers = {};

/** Bu tarayıcıdaki çalışma verisinin anahtarı. Giriş yapılsa da yapılmasa da aynı veri kullanılır. */
const STUDY_KEY = "ben";

const dbUserData = (function openStudyData() {
  const read = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
  const all = read("y_userdata_db") || {};
  let row = all[STUDY_KEY];
  if (!row) {
    // Eski sürüm tüm üyelerin verisini ve şifrelerini bu tarayıcıya indiriyordu.
    // Yalnız burada oturum açmış kişinin çalışmaları alınır, gerisi silinir.
    const old = localStorage.getItem("y_currentUser");
    row = (old && all[old]) || {};
    if (!row.readingHighlights) row.readingHighlights = read("y_reading_highlights") || {};
    const days = localStorage.getItem("y_review_days_" + (old || "misafir"));
    if (days && !localStorage.getItem("y_review_days")) localStorage.setItem("y_review_days", days);
  }
  const data = { [STUDY_KEY]: row };
  try {
    localStorage.setItem("y_userdata_db", JSON.stringify(data));
    ["y_users_db", "y_currentUser", "y_announcements_db", "y_kurs_classes", "y_kurs_assignments", "y_kurs_submissions",
      "y_kurs_threads", "y_reading_highlights", "y_practices_db", "y_yds_explanations", "y_visitor_id", "y_traffic_unique_day",
    ].forEach((k) => localStorage.removeItem(k));
    Object.keys(localStorage).filter((k) => k.startsWith("y_review_days_")).forEach((k) => localStorage.removeItem(k));
  } catch (e) { console.error("Eski veriler temizlenemedi", e); }
  return data;
})();

const dbAnnouncements = [];

let currentUser = null;      // giriş yapan üye; yoksa null
let currentUsername = null;  // üyenin Firebase kimliği (uid)

let userDecks = { "Genel Kelimeler": [] };
let userCustomDict = new Map();
let lastActiveDeck = "Genel Kelimeler";

// TTS / Medya Oynatıcı Değişkenleri
let ttsSupported = false, ttsVoice = null, isPaused = false, globalTextForTTS = "", allWordSpans = []; 
let currentSpeakingToken = null, isSpeakingManually = false, currentManualIndex = 0, manualTimer = null;
let ytPlayer = null, ytSubtitles = [], videoSyncInterval = null, currentActiveSubIndex = -1, hlsInstance = null;

// Sözlük ve Test Değişkenleri
let activeWordString = "", activeContextSentence = "", activeTokenElement = null;
let currentQuizPool = [], currentQuizIndex = 0, currentQuizQuestion = null, quizMistakes = [], correctCount = 0, totalInitialWords = 0, isQuestionActive = false;
let currentDictMode = 'gr-tr';

// Sınav (e-YDS) Değişkenleri
let GLOBAL_SORU_BANKASI = [], examSession = [], currentQIndex = 0, examState = {}, examTimerInterval = null, examToolMode = 'dict', clockInterval = null, examStartTime = null;

// --- KATALOGLAR VE VERİLER ---
const LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2","YDS"];
let currentTextCategory = "Tümü";
let currentVideoCategory = "Tümü";

/** Seviye -> kaç okuma parçası var (ornek-metinler klasörüyle birebir aynı olmalı) */
const METIN_ADETLERI = { A2: 33, B1: 15, B2: 33, C1: 33, C2: 33 };

const METIN_KATALOGU = (function () {
  const titles = typeof METIN_BASLIKLARI !== "undefined" ? METIN_BASLIKLARI : {};
  const make = (id, level, no) => {
    const info = titles[id] || [];
    return {
      id: id,
      no: no,
      title: info[0] || `${level} Okuma Parçası (${no})`,
      words: info[1] || 0,
      level: level,
      category: "📖 Hikaye",
    };
  };
  const list = [];
  for (let n = 2; n <= 34; n++) list.push(make("hikaye-" + n, "A1", n - 1));
  Object.keys(METIN_ADETLERI).forEach((level) => {
    for (let n = 1; n <= METIN_ADETLERI[level]; n++) {
      list.push(make(`${level}-okuma-parcasi-${n}`, level, n));
    }
  });
  return list;
})();

/**
 * Metin kimliği -> dosya yolu. B1 ve üstü dosyalar "Okuma-Parcasi" (büyük harfli) adlandırılmış;
 * GitHub Pages büyük/küçük harfe duyarlı olduğu için ad birebir tutmalı. Kimlikler değişmez,
 * çünkü tamamlanan okumalar bu kimlikle kaydediliyor.
 */
function sampleTextPath(id) {
  const file = String(id).replace(/^(B1|B2|C1|C2)-okuma-parcasi-/, "$1-Okuma-Parcasi-");
  return `ornek-metinler/${file}.txt`;
}

const VIDEO_KATALOGU = [
  { id: "0HbdNP29F-o", title: " İşte kolay hamurla mükemmel morina balığı nasıl yapılır – Patatesli veya ekmekli kolay Skordalia", level: "A2 - B1", category: "🎬 Yemek Tarifleri" },
  { id: "FY-oS0pGm1s", title: "Dil - Tekrar: Yazma ve Okuma - 1. Sınıf Seviye 16", level: "A1", category: "📚 Yunanca" },
  { id: "Ydbk96cqtvQ", title: "Matematik - 50'ye Kadar Sayılar, Onlar ve Birler Basamağı, Toplama - 1. Sınıf Seviye 22", level: "A1", category: "📚 Yunanca" }
];

const HUGE_RAW_DICTIONARY = [
  ["ανθρώπων", "insanların"], ["αβαείο", "manastır"], ["αβαείου", "manastırın"], ["αβαία", "manastırlar"],
  ["αβαίων", "manastırların"], ["άβαχας", "abaküs"], ["άβαχα", "abaküsü"], ["άβαχες", "abaküsler"],
  ["άβαχών", "abaküslerin"], ['φιλος', 'arkadaş'], ['φιλο', 'arkadaşı'], ['φιλου', 'arkadaşın'],
  ['φιλε', 'arkadaş!'], ['φιλοι', 'arkadaşlar'], ['φιλους', 'arkadaşları'], ['φιλων', 'arkadaşların']
];
const MASTER_DICT_MAP = new Map(HUGE_RAW_DICTIONARY);

const GREEK_TV_CHANNELS = [
  { name: "Alpha TV", url: "https://alphatvlive2.siliconweb.com/alphatvlive/live_abr/playlist.m3u8" },
  { name: "SKAİ TV", url: "https://skai-live.siliconweb.com/media/cambria4/index.m3u8" },
  { name: "Action24", url: "https://actionlive.siliconweb.com/actionabr/actiontv/actionlive/actiontv_720p/chunks.m3u8" },
  { name: "BOYAH TV", url: "https://diavlos-cache.cnt.grnet.gr/parltv/webtv-1b.sdp/chunklist.m3u8" },
  { name: "Blue Sky TV", url: "https://cdn5.smart-tv-data.com/bluesky/bluesky-live/playlist.m3u8" },
  { name: "Star Int TV", url: "https://livestar.siliconweb.com/starvod/star_int/star_int.m3u8" },
  { name: "TV 100", url: "https://gwebstream.net/hls/stream_0.m3u8" },
  { name: "KRHTH TV", url: "https://cretetvlive.siliconweb.com/cretetv/liveabr/cretetv/live_source/chunks.m3u8" },
  { name: "One TV", url: "https://onechannel.siliconweb.com/one/live_abr/one/stream_720p/chunks_dvr.m3u8" },
  { name: "Epirus 1 TV", url: "https://rtmp.win:3929/live/epiruslive.m3u8" },
  { name: "Creta TV", url: "https://live.streams.ovh/tvcreta/tvcreta/chunklist_w894751242.m3u8" },
  { name: "TRT TV", url: "https://av.hellasnet.tv/rst/trt/index.m3u8" }
];

const GREEK_NEWSPAPERS = [
  { name: "Kathimerini (Καθημερινή)", desc: "Saygın günlük gazete", url: "https://www.kathimerini.gr/" },
  { name: "To Vima (Το Βήμα)", desc: "Köklü haber ve analiz", url: "https://www.tovima.gr/" },
  { name: "Ta Nea (Τα Νέα)", desc: "Popüler günlük gazete", url: "https://www.tanea.gr/" },
  { name: "Proto Thema (Πρώτο Θέμα)", desc: "Güncel ve son dakika", url: "https://www.protothema.gr/" },
  { name: "EfSyn (Εφ.Συν.)", desc: "Bağımsız gazetecilik", url: "https://www.efsyn.gr/" },
  { name: "Naftemporiki (Ναυτεμπορική)", desc: "Ekonomi ve finans", url: "https://www.naftemporiki.gr/" }
];

const GREEK_RADIO_CHANNELS = [
  { name: "Sfera 102.2", url: "https://sfera.live24.gr/sfera4132" },
  { name: "Dalkas 88.2", url: "https://n0e.radiojar.com/pr9r38w802hvv?rj-ttl=5&rj-tok=AAABnS7ljXoATDqvhxMvAiA75A" },
  { name: "Derti 98.6", url: "https://n02.radiojar.com/pr9r38w802hvv?rj-ttl=5&rj-tok=AAABnS7leDYAvFErD84b3zkuqg" }
];



let activePracticeSession = null; // Aktif alıştırma oturumunu tutar


// --- ORTAK FONKSİYONLAR ---
function showToastMessage(msg) {
  const toast = document.getElementById('toast');
  toast.textContent = msg; toast.style.display = "block";
  // Önceki bildirimin zamanlayıcısı yenisini erken kapatmasın
  clearTimeout(showToastMessage._timer);
  showToastMessage._timer = setTimeout(() => toast.style.display="none", 3500);
}

function getGreekPhonetics(word) {
  const rules = [
    ['αι', 'e'], ['ει', 'i'], ['οι', 'i'], ['υι', 'i'], ['αυ', 'av/af'], ['ευ', 'ev/ef'],
    ['μπ', 'b'], ['ντ', 'd'], ['γκ', 'g'], ['γγ', 'ng'], ['τσ', 'ts'], ['τζ', 'dz'], ['ου', 'u'], ['γχ', 'nH'],
    ['α', 'a'], ['β', 'v'], ['γ', 'ğ/y'], ['δ', 'ð'], ['ε', 'e'], ['ζ', 'z'], ['η', 'i'], ['θ', 'th'], ['ι', 'i'], ['κ', 'k'],
    ['λ', 'l'], ['μ', 'm'], ['ν', 'n'], ['ξ', 'ks'], ['ο', 'o'], ['π', 'p'], ['ρ', 'r'], ['σ', 's'], ['ς', 's'], ['τ', 't'],
    ['υ', 'i'], ['φ', 'f'], ['χ', 'h/χ'], ['ψ', 'ps'], ['ω', 'o'],
    ['Α', 'a'], ['Β', 'v'], ['Γ', 'ğ/y'], ['Δ', 'ð'], ['Ε', 'e'], ['Ζ', 'z'], ['Η', 'i'], ['Θ', 'th'], ['Ι', 'i'], ['Κ', 'k'],
    ['Λ', 'l'], ['Μ', 'm'], ['Ν', 'n'], ['Ξ', 'ks'], ['Ο', 'o'], ['Π', 'p'], ['Ρ', 'r'], ['Σ', 's'], ['Τ', 't'], ['Υ', 'i'],
    ['Φ', 'f'], ['Χ', 'h/χ'], ['Ψ', 'ps'], ['Ω', 'o'],
  ];
  let cleanWord = word.replace(/[.,!?;():"""]/g, '');
  let result = ''; let i = 0; const lower = cleanWord.toLowerCase();
  while (i < lower.length) {
    let matched = false;
    for (const [gr, tr] of rules) {
      if (gr.length === 2 && lower.substring(i, i + 2) === gr) { result += tr; i += 2; matched = true; break; }
    }
    if (!matched) {
      for (const [gr, tr] of rules) {
        if (gr.length === 1 && lower[i] === gr) { result += tr; i++; matched = true; break; }
      }
    }
    if (!matched) { result += lower[i]; i++; }
  }
  return result;
}

function formatExamTime(seconds) {
  const m = Math.floor(seconds / 60).toString().padStart(2, '0');
  const s = (seconds % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

function startRealClock() {
  clearInterval(clockInterval);
  clockInterval = setInterval(() => {
    const now = new Date();
    const clockEl = document.getElementById('e-clock');
    if(clockEl) clockEl.textContent = now.toLocaleTimeString('tr-TR');
  }, 1000);
}

/** Metni HTML içinde güvenle göstermek için */
function escHtml(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** onclick="fn('...')" içine konacak metni kaçışlar (tırnak, ters bölü, satır sonu) */
function jsAttr(s) {
  return escHtml(
    String(s == null ? "" : s)
      .replace(/\\/g, "\\\\")
      .replace(/'/g, "\\'")
      .replace(/\r?\n/g, " "),
  );
}

/** index.html içindeki SVG ikon setinden ikon döndürür */
function icon(name) {
  return `<svg class="ic" aria-hidden="true"><use href="#i-${name}"></use></svg>`;
}
