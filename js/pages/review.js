/* ==========================================
 * GÜNLÜK TEKRAR (aralıklı tekrar)
 *
 * Her kelimenin tekrar bilgisi destedeki kaydın içinde durur:
 *   { gr, tr, box, due }  box: 0-5 (öğrenilme düzeyi), due: sıradaki tekrar zamanı (ms)
 * Böylece destelerle birlikte buluta da gider. Günlük sayaç ve seri bu cihazda tutulur.
 * ========================================== */
const REVIEW_INTERVAL_DAYS = [0, 1, 3, 7, 16, 35];
const REVIEW_SESSION_SIZE = 20;
const REVIEW_DAILY_GOAL = 20;
const REVIEW_DAY_MS = 24 * 60 * 60 * 1000;

let reviewSession = null; // { queue, total, known, again, revealed }
let reviewPending = {}; // henüz kaydedilmemiş notlar: "deste\u0000kelime" -> { box, due }
let reviewSaveTimer = null;

function reviewDayKey(date) {
  const d = date || new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function reviewStartOfDay(offsetDays) {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + offsetDays);
  return d.getTime();
}

/* --- Günlük sayaç ve seri --- */
function reviewStatsKey() {
  return "y_review_days_" + (currentUsername || "misafir");
}

function getReviewDays() {
  try {
    return JSON.parse(localStorage.getItem(reviewStatsKey())) || {};
  } catch (e) {
    return {};
  }
}

function countReviewToday() {
  const days = getReviewDays();
  const key = reviewDayKey();
  days[key] = (days[key] || 0) + 1;
  try {
    localStorage.setItem(reviewStatsKey(), JSON.stringify(days));
  } catch (e) { /* depolama dolu olabilir */ }
}

/** Bugün henüz çalışılmadıysa dünkü seri korunur */
function getReviewStreak() {
  const days = getReviewDays();
  const d = new Date();
  if (!days[reviewDayKey(d)]) d.setDate(d.getDate() - 1);
  let streak = 0;
  while (days[reviewDayKey(d)]) {
    streak++;
    d.setDate(d.getDate() - 1);
  }
  return streak;
}

/* --- Kelimeler --- */
function reviewWordId(deck, gr) {
  return deck + "\u0000" + gr;
}

function getReviewWords() {
  const list = [];
  Object.keys(userDecks || {}).forEach((deck) => {
    (userDecks[deck] || []).forEach((w) => {
      if (!w || !w.gr || !w.tr) return;
      const state = reviewPending[reviewWordId(deck, w.gr)] || w;
      list.push({ deck, gr: w.gr, tr: w.tr, box: Number(state.box) || 0, due: Number(state.due) || 0 });
    });
  });
  return list;
}

function getDueWords() {
  const now = Date.now();
  // Önce günü geçenler, sonra hiç çalışılmamış yeni kelimeler
  return getReviewWords()
    .filter((w) => w.due <= now)
    .sort((a, b) => (a.due ? a.due : Infinity) - (b.due ? b.due : Infinity) || 0);
}

function flushReviewSaves() {
  clearTimeout(reviewSaveTimer);
  const ids = Object.keys(reviewPending);
  if (!ids.length || !currentUser) return;
  Object.keys(userDecks).forEach((deck) => {
    (userDecks[deck] || []).forEach((w) => {
      const p = w && reviewPending[reviewWordId(deck, w.gr)];
      if (p) {
        w.box = p.box;
        w.due = p.due;
      }
    });
  });
  reviewPending = {};
  Promise.resolve(syncCloudData()).catch((e) => {
    console.error("Tekrar kaydı", e);
    showToastMessage("Tekrar sonuçları buluta kaydedilemedi, bu cihazda saklandı.");
  });
}

/* --- Oturum --- */
window.startReview = function () {
  const due = getDueWords().slice(0, REVIEW_SESSION_SIZE);
  if (!due.length) {
    renderReviewHome();
    return;
  }
  reviewSession = { queue: due, total: due.length, known: 0, again: 0, revealed: false };
  if (document.getElementById("section-review").style.display === "none") switchMainTab("review");
  renderReviewCard();
};

window.endReview = function () {
  reviewSession = null;
  stopSpeech();
  flushReviewSaves();
  renderReviewHome();
};

window.revealReviewCard = function () {
  if (!reviewSession || reviewSession.revealed) return;
  reviewSession.revealed = true;
  renderReviewCard();
};

/** grade: 0 bilemedim, 1 zorlandım, 2 bildim */
window.gradeReviewCard = function (grade) {
  const s = reviewSession;
  if (!s || !s.revealed) return;
  const card = s.queue.shift();

  let box = card.box;
  let due;
  if (grade === 0) {
    box = 0;
    due = Date.now();
  } else if (grade === 1) {
    box = Math.max(1, box);
    due = reviewStartOfDay(1);
  } else {
    box = Math.min(REVIEW_INTERVAL_DAYS.length - 1, box + 1);
    // Bu oturumda bir kez bilinemeyen kelime yarın yeniden sorulsun
    if (card.missed) box = 1;
    due = reviewStartOfDay(REVIEW_INTERVAL_DAYS[box]);
  }
  reviewPending[reviewWordId(card.deck, card.gr)] = { box, due };

  if (grade === 0) {
    if (!card.missed) s.again++;
    s.queue.push({ ...card, box, due, missed: true });
  } else {
    s.known++;
    countReviewToday();
  }

  clearTimeout(reviewSaveTimer);
  reviewSaveTimer = setTimeout(flushReviewSaves, 5000);

  s.revealed = false;
  stopSpeech();
  if (s.queue.length) renderReviewCard();
  else renderReviewDone();
};

function reviewIntervalLabel(card) {
  const box = card.missed ? 1 : Math.min(REVIEW_INTERVAL_DAYS.length - 1, card.box + 1);
  const days = REVIEW_INTERVAL_DAYS[box];
  return days === 1 ? "yarın" : `${days} gün sonra`;
}

function renderReviewCard() {
  const box = document.getElementById("review-content");
  const s = reviewSession;
  if (!box || !s) return;
  const card = s.queue[0];
  const pct = Math.round((s.known / s.total) * 100);
  box.innerHTML = `
    <div class="review-bar">
      <div class="progress-container" role="progressbar" aria-valuenow="${s.known}" aria-valuemin="0" aria-valuemax="${s.total}" aria-label="Oturum ilerlemesi"><div class="progress-fill" style="width:${pct}%"></div></div>
      <span>${s.known} / ${s.total}</span>
      <button type="button" class="secondary-btn" onclick="endReview()">Bitir</button>
    </div>
    <div class="review-card">
      <p class="review-deck">${escHtml(card.deck)}</p>
      <p class="review-word" lang="el">${escHtml(card.gr)}</p>
      <button type="button" class="toolbar-btn" onclick="speakGreek('${jsAttr(card.gr)}', this)">${icon("volume")} Dinle</button>
      ${s.revealed ? `<p class="review-meaning">${escHtml(card.tr)}</p>` : ""}
    </div>
    <div class="review-actions">
      ${
        s.revealed
          ? `<button type="button" class="grade grade--no" onclick="gradeReviewCard(0)">Bilemedim<small>birazdan yine</small></button>
             <button type="button" class="grade" onclick="gradeReviewCard(1)">Zorlandım<small>yarın</small></button>
             <button type="button" class="grade grade--yes" onclick="gradeReviewCard(2)">Bildim<small>${reviewIntervalLabel(card)}</small></button>`
          : `<button type="button" class="main-btn" onclick="revealReviewCard()">Anlamını göster</button>`
      }
    </div>
    <p class="review-keys">Klavye: boşluk anlamı gösterir, 1 / 2 / 3 yanıtlar.</p>`;
}

function renderReviewDone() {
  const s = reviewSession;
  reviewSession = null;
  flushReviewSaves();
  const box = document.getElementById("review-content");
  if (!box) return;
  const left = getDueWords().length;
  box.innerHTML = `
    <div class="review-card">
      <h3>Bu tur bitti</h3>
      <p>${s.total} kelime çalıştınız${s.again ? `, ${s.again} tanesini yarın yeniden göreceksiniz` : ""}.</p>
      <div class="review-actions">
        ${left ? `<button type="button" class="main-btn" onclick="startReview()">Kalan ${left} kelimeyle devam et</button>` : ""}
        <button type="button" class="secondary-btn" onclick="renderReviewHome()">Özete dön</button>
      </div>
    </div>`;
  renderTodayStrip();
}

/* --- Tekrar sekmesinin özeti --- */
window.renderReviewHome = function () {
  const box = document.getElementById("review-content");
  if (!box) return;
  if (reviewSession) {
    renderReviewCard();
    return;
  }
  if (!currentUser) {
    box.innerHTML = `
      <div class="empty-state">
        <h3>Tekrar için kelime destesi gerekiyor</h3>
        <p>Giriş yapın, okurken dokunduğunuz kelimeleri destenize ekleyin. Tekrar zamanı gelenler burada sıralanır.</p>
        <button type="button" class="main-btn" onclick="showAuthModal(true)">Giriş yap</button>
      </div>`;
    return;
  }

  const words = getReviewWords();
  if (!words.length) {
    box.innerHTML = `
      <div class="empty-state">
        <h3>Desteniz henüz boş</h3>
        <p>Bir metin açın, bilmediğiniz kelimeye dokunun ve desteye ekleyin.</p>
        <button type="button" class="main-btn" onclick="switchMainTab('read')">Metin seç</button>
      </div>`;
    return;
  }

  const due = getDueWords().length;
  const days = getReviewDays();
  const learned = words.filter((w) => w.box >= 4).length;
  const learning = words.filter((w) => w.box > 0 && w.box < 4).length;
  const fresh = words.length - learned - learning;
  const next = words.filter((w) => w.due > Date.now()).sort((a, b) => a.due - b.due)[0];

  const week = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    week.push({ label: d.toLocaleDateString("tr-TR", { weekday: "short" }), n: days[reviewDayKey(d)] || 0 });
  }
  const max = Math.max(REVIEW_DAILY_GOAL, ...week.map((d) => d.n));

  box.innerHTML = `
    <div class="review-start">
      <div>
        <p class="review-count">${due}</p>
        <p>${due ? "kelime tekrar bekliyor" : "Bugünlük tekrar kalmadı." + (next ? ` Sıradaki: ${new Date(next.due).toLocaleDateString("tr-TR", { day: "numeric", month: "long" })}.` : "")}</p>
      </div>
      ${due ? `<button type="button" class="main-btn" onclick="startReview()">Tekrara başla</button>` : ""}
    </div>
    <div class="review-grid">
      <section>
        <h3>Son 7 gün</h3>
        <div class="week-bars">
          ${week.map((d) => `<div><b>${d.n || ""}</b><i style="height:${Math.round((d.n / max) * 72) + 3}px" class="${d.n >= REVIEW_DAILY_GOAL ? "goal" : ""}"></i><span>${d.label}</span></div>`).join("")}
        </div>
        <p class="note">Günlük hedef ${REVIEW_DAILY_GOAL} kelime. Seri: ${getReviewStreak()} gün.</p>
      </section>
      <section>
        <h3>Kelimeleriniz</h3>
        <dl class="word-levels">
          <div><dt>Yeni</dt><dd>${fresh}</dd></div>
          <div><dt>Öğreniliyor</dt><dd>${learning}</dd></div>
          <div><dt>Yerleşti</dt><dd>${learned}</dd></div>
        </dl>
        <p class="note">Bildikçe aralık açılır: 1, 3, 7, 16, 35 gün.</p>
      </section>
    </div>`;
};

/* --- Okuma sayfasının üstündeki özet şerit --- */
window.renderTodayStrip = function () {
  const strip = document.getElementById("today-strip");
  const badge = document.getElementById("review-nav-badge");
  const due = currentUser ? getDueWords().length : 0;
  if (badge) {
    badge.textContent = due > 99 ? "99+" : due;
    badge.hidden = !due;
  }
  if (!strip) return;
  // Kelimesi olmayan veya giriş yapmamış kişiye boş sayaç gösterme
  if (!currentUser || !getReviewWords().length) {
    strip.hidden = true;
    return;
  }
  const today = getReviewDays()[reviewDayKey()] || 0;
  const streak = getReviewStreak();
  strip.hidden = false;
  strip.innerHTML = `
    <p><b>${due ? `${due} kelime tekrar bekliyor` : "Bugünün tekrarı tamam"}</b>
      <span>Bugün ${today} / ${REVIEW_DAILY_GOAL}${streak ? ` · ${streak} günlük seri` : ""}</span></p>
    <button type="button" class="${due ? "main-btn" : "secondary-btn"}" onclick="${due ? "startReview()" : "switchMainTab('review')"}">${due ? "Tekrara başla" : "Özeti gör"}</button>`;
};

document.addEventListener("keydown", function (e) {
  if (!reviewSession || document.getElementById("section-review").style.display === "none") return;
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.target.closest && e.target.closest("input, textarea, select, [contenteditable='true']")) return;
  if (e.key === " " || e.key === "Enter") {
    // Odaktaki düğmenin kendi tıklaması çalışsın
    if (e.target.closest && e.target.closest("button, a")) return;
    e.preventDefault();
    revealReviewCard();
  } else if (["1", "2", "3"].includes(e.key)) {
    gradeReviewCard(Number(e.key) - 1);
  }
});

// Sekme kapanır veya arka plana geçerse bekleyen notları kaydet
document.addEventListener("visibilitychange", function () {
  if (document.visibilityState === "hidden") flushReviewSaves();
});
