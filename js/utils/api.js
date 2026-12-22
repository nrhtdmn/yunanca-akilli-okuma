/* ==========================================
 * VERİ KATMANI
 *
 * 1) Çalışma verisi (desteler, okuma, sınav geçmişi, ders ilerlemesi) yalnız bu tarayıcıda durur.
 * 2) Firebase yalnız çevrim içi işler için yüklenir: üyelik, sınıflar ve yönetimin yayınladığı içerik.
 *    Giriş yapmamış birinin sayfası, içerik önbelleği tazeyken Firebase'e hiç bağlanmaz.
 * ========================================== */

/* --- 1) Tarayıcıdaki çalışma verisi --- */

/** Çalışma verisini bu tarayıcıya yazar. Eski çağrılar beklediği için Promise döner. */
function saveStudyData() {
  const row = dbUserData[STUDY_KEY] || (dbUserData[STUDY_KEY] = {});
  row.decks = userDecks;
  row.customDict = Object.fromEntries(userCustomDict || []);
  row.lastActiveDeck = lastActiveDeck;
  try {
    localStorage.setItem("y_userdata_db", JSON.stringify({ [STUDY_KEY]: row }));
    return Promise.resolve();
  } catch (e) {
    console.error("Çalışma verisi yazılamadı", e);
    showToastMessage("Tarayıcı deposu dolu; değişiklik kaydedilemedi.");
    return Promise.reject(e);
  }
}

/* --- 2) Firebase (yalnız gerektiğinde) --- */

const FIREBASE_CONFIG = {
  apiKey: "AIzaSyBD0BwWNj1ypc2oMk_ZndkwlqUsimC8Y4E",
  authDomain: "yunancaokuyucu.firebaseapp.com",
  projectId: "yunancaokuyucu",
  storageBucket: "yunancaokuyucu.firebasestorage.app",
  messagingSenderId: "434539375134",
  appId: "1:434539375134:web:2538e78f0d15489c26dc0f",
};
const FIREBASE_SDK = "https://www.gstatic.com/firebasejs/8.10.1/";

let cloudPromise = null;

function loadScriptOnce(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = src;
    s.onload = resolve;
    s.onerror = () => { s.remove(); reject(new Error("Yüklenemedi: " + src)); };
    document.head.appendChild(s);
  });
}

/** Firebase'i ilk ihtiyaçta yükler ve Firestore bağlantısını döndürür */
window.ensureCloud = function () {
  if (!cloudPromise) {
    cloudPromise = (async () => {
      if (typeof firebase === "undefined") {
        await loadScriptOnce(FIREBASE_SDK + "firebase-app.js");
        await Promise.all([
          loadScriptOnce(FIREBASE_SDK + "firebase-auth.js"),
          loadScriptOnce(FIREBASE_SDK + "firebase-firestore.js"),
        ]);
      }
      if (!firebase.apps.length) firebase.initializeApp(FIREBASE_CONFIG);
      window.auth = firebase.auth();
      window.db = firebase.firestore();
      return window.db;
    })().catch((e) => {
      cloudPromise = null;
      throw e;
    });
  }
  return cloudPromise;
};

/* --- 3) Yönetimin yayınladığı ortak içerik --- */

const CONTENT_CACHE_KEY = "y_site_content";
const CONTENT_MAX_AGE_MS = 12 * 60 * 60 * 1000;
const CONTENT_DOCS = ["site_announcements", "teacher_public_practices", "practices", "yds_explanations"];
window.TEACHER_PUBLIC_PRACTICES_LIST = [];

/** Buluttan gelen zengin metinde çalıştırılabilir hiçbir şey kalmasın */
window.cleanHtml = function (html) {
  const doc = new DOMParser().parseFromString(String(html == null ? "" : html), "text/html");
  doc.querySelectorAll("script, style, iframe, object, embed, link, meta, base, form, svg, math").forEach((el) => el.remove());
  doc.querySelectorAll("*").forEach((el) => {
    [...el.attributes].forEach((a) => {
      const v = a.value.replace(/[\s\u0000-\u001f]/g, "").toLowerCase();
      if (/^on/i.test(a.name) || a.name === "srcdoc" || v.startsWith("javascript:") || v.startsWith("data:text")) el.removeAttribute(a.name);
    });
  });
  return doc.body.innerHTML;
};

/** Alıştırmanın ekrana basılan alanlarını temizler; kimlikler düğme koduna girdiği için dar tutulur */
window.cleanPractice = function (p) {
  if (!p || typeof p !== "object" || !p.id) return null;
  const txt = (v) => (v == null ? v : cleanHtml(v));
  return {
    ...p,
    id: String(p.id).replace(/["'<>&\\`]/g, ""),
    title: txt(p.title),
    level: txt(p.level),
    category: txt(p.category),
    text: txt(p.text),
    questions: (Array.isArray(p.questions) ? p.questions : []).map((q) => ({
      ...q,
      id: String(q.id).replace(/[^\w-]/g, ""),
      question: txt(q.question),
      before: txt(q.before),
      after: txt(q.after),
      explanation: txt(q.explanation),
      options: Array.isArray(q.options) ? q.options.map(txt) : q.options,
    })),
  };
};

function applySiteContent(c) {
  const list = (d) => (d && Array.isArray(d.list) ? d.list : []);
  dbAnnouncements.length = 0;
  list(c.site_announcements).forEach((a) => {
    if (a && a.id) dbAnnouncements.push({ ...a, id: Number(a.id) });
  });
  window.TEACHER_PUBLIC_PRACTICES_LIST = list(c.teacher_public_practices).map(cleanPractice).filter(Boolean);
  const catalog = list(c.practices).map(cleanPractice).filter(Boolean);
  if (catalog.length) PRACTICE_CATALOG = catalog;
  const yds = c.yds_explanations || {};
  window.YDS_EXPLANATIONS = {};
  Object.keys(yds).forEach((k) => { window.YDS_EXPLANATIONS[k] = cleanHtml(yds[k]); });
  if (typeof applyYdsExplanations === "function") applyYdsExplanations();
  if (typeof updateBellIcon === "function") updateBellIcon();
  if (typeof renderPracticeLibrary === "function") renderPracticeLibrary();
}

function readContentCache() {
  try {
    return JSON.parse(localStorage.getItem(CONTENT_CACHE_KEY)) || null;
  } catch (e) {
    return null;
  }
}

function writeContentCache(data, at) {
  try {
    localStorage.setItem(CONTENT_CACHE_KEY, JSON.stringify({ at: at, data: data }));
  } catch (e) { /* önbellek olmadan da çalışır */ }
}

/** Ortak içeriği önbellekten gösterir; 12 saatten eskiyse bir kez yeniler (canlı dinleme yok) */
async function loadSiteContent() {
  const cache = readContentCache();
  if (cache && cache.data) applySiteContent(cache.data);
  if (cache && Date.now() - cache.at < CONTENT_MAX_AGE_MS) return;
  try {
    const db = await ensureCloud();
    const data = {};
    await Promise.all(CONTENT_DOCS.map(async (name) => {
      const snap = await db.collection("global").doc(name).get();
      data[name] = snap.exists ? snap.data() : {};
    }));
    writeContentCache(data, Date.now());
    applySiteContent(data);
  } catch (e) {
    console.warn("Ortak içerik alınamadı; eldeki içerikle devam ediliyor.", e);
  }
}

function cacheContentDoc(name, data) {
  const cache = readContentCache() || { at: 0, data: {} };
  cache.data[name] = data;
  writeContentCache(cache.data, cache.at);
}

/** Yönetici/öğretmen: ortak bir belgeyi yayınlar. Yetkiyi sunucudaki kurallar denetler. */
window.publishContent = async function (name, data) {
  try {
    const clean = JSON.parse(JSON.stringify(data));
    const db = await ensureCloud();
    await db.collection("global").doc(name).set(clean);
    cacheContentDoc(name, clean);
    return true;
  } catch (e) {
    console.error("Yayınlanamadı: " + name, e);
    showToastMessage("Yayınlanamadı. Yetkinizi ve internet bağlantınızı kontrol edin.");
    return false;
  }
};

/** Öğretmenin genel alıştırmaları: başkasının o sırada eklediği kayıt silinmesin diye güncel liste üstünde çalışır */
window.publishMyPractices = async function (mine) {
  try {
    const db = await ensureCloud();
    const ref = db.collection("global").doc("teacher_public_practices");
    const clean = JSON.parse(JSON.stringify(mine));
    const list = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const others = ((snap.exists && snap.data().list) || []).filter((p) => p && p.authorUsername !== currentUsername);
      const next = [...others, ...clean];
      tx.set(ref, { list: next });
      return next;
    });
    cacheContentDoc("teacher_public_practices", { list });
    window.TEACHER_PUBLIC_PRACTICES_LIST = list.map(cleanPractice).filter(Boolean);
    return true;
  } catch (e) {
    console.error("Genel alıştırma yayınlanamadı", e);
    showToastMessage("Yayınlanamadı. Yetkinizi ve internet bağlantınızı kontrol edin.");
    return false;
  }
};

/* --- 4) Konu anlatımı (site dosyasından) --- */
async function loadLessons() {
  try {
    const res = await fetch("assets/lessons/lessons.json?v=20260423a");
    if (!res.ok) return;
    const data = await res.json();
    if (!Array.isArray(data)) return;
    const byId = new Map();
    data
      .slice()
      .sort((a, b) => Number(a?.__order || 0) - Number(b?.__order || 0))
      .forEach((lesson) => {
        const id = String((lesson && lesson.id) || "").trim();
        if (!id) return;
        const { __order, ...rest } = lesson;
        const prev = byId.get(id);
        if (!prev || Number(rest.updatedAt || 0) >= Number(prev.updatedAt || 0)) byId.set(id, { ...prev, ...rest });
      });
    window.GLOBAL_LESSONS = [...byId.values()];
    try { localStorage.setItem("y_lessons_db", JSON.stringify(window.GLOBAL_LESSONS)); } catch (e) {}
    if (typeof window.renderLessonLibrary === "function") window.renderLessonLibrary();
    if (typeof window.populateAdminLessons === "function") window.populateAdminLessons();
  } catch (e) {
    console.error("Konu listesi yüklenemedi:", e);
  }
}

/** Sayfa açılışı: önce tarayıcıdaki veriyle ekran çizilir, ağ işleri sonra gelir */
function startApp() {
  finishInit();
  loadLessons();
  loadSiteContent();
  if (typeof window.resumeSession === "function") window.resumeSession();
}
