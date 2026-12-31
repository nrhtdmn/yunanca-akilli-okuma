/* ==========================================
 * ÖĞRENME YOLU (dersler) ve PROFİL SAYFASI
 * İlerleme dbUserData[STUDY_KEY].lessons içinde durur: { dersId: { best, doneAt } }
 * ========================================== */
const LESSON_DECK = "Ders Kelimeleri";
let lessonRun = null; // { d, step: "intro"|"quiz"|"done", queue, at, right, wrong, total, answered, picked }

function lessonProgress() {
  const row = dbUserData[STUDY_KEY];
  if (!row.lessons || typeof row.lessons !== "object") row.lessons = {};
  return row.lessons;
}
function nextLesson() {
  const p = lessonProgress();
  return DERSLER.find((d) => !p[d.id]) || null;
}
function shuffled(list) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
/** Yazılı cevapta büyük harf, vurgu ve noktalama aranmaz */
function looseGreek(s) {
  return String(s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ς/g, "σ").replace(/[.,;:!?·…'"]/g, "").replace(/\s+/g, " ").trim();
}

/* --- Telegram kanalı ve kelime botu --- */
const TELEGRAM_KANAL = "https://t.me/+Ih6H0dl5OVtjMjg0";
const TELEGRAM_BOT = "https://t.me/YunancaOkulu_bot?startapp";
function telegramCard() {
  return `<aside class="telegram-card" aria-labelledby="telegram-title">
      <span class="telegram-icon">${icon("telegram")}</span>
      <div><h3 id="telegram-title">Yunanca Okulu Telegram'da</h3>
        <p>Her gün bir kelime ve küçük bir test. Kelime botuyla tekrar, flashcard, çoktan seçmeli ve yazma çalışın.</p></div>
      <div class="learn-hero-actions">
        <a class="main-btn" href="${TELEGRAM_KANAL}" target="_blank" rel="noopener">Kanala katıl</a>
        <a class="secondary-btn" href="${TELEGRAM_BOT}" target="_blank" rel="noopener">Kelime botunu aç</a>
      </div></aside>`;
}

/* --- Ana ekran --- */
window.renderLearnHome = function () {
  const box = document.getElementById("learn-app");
  if (!box || lessonRun) return;
  const p = lessonProgress();
  const next = nextLesson();
  const done = DERSLER.filter((d) => p[d.id]).length;
  const due = typeof getDueWords === "function" ? getDueWords().length : 0;
  let html = `<div class="learn-hero">
      <div><h2 class="page-title">${done ? (next ? "Kaldığınız yerden devam edin" : "Tüm dersleri bitirdiniz") : "Yunancaya buradan başlayın"}</h2>
        <p>${next ? `Sıradaki ders: <b>${next.title}</b>` : "Kelimeleri taze tutmak için günlük tekrar yapın, metin okuyarak ilerleyin."}</p>
        <div class="learn-meter" role="img" aria-label="${DERSLER.length} dersten ${done} tanesi bitti"><i style="width:${(done / DERSLER.length) * 100}%"></i></div>
        <p class="note">${done} / ${DERSLER.length} ders</p></div>
      <div class="learn-hero-actions">
        ${next ? `<button type="button" class="main-btn" onclick="openLesson('${next.id}')">${done ? "Derse devam et" : "İlk derse başla"}</button>` : `<button type="button" class="main-btn" onclick="switchMainTab('read')">Metin oku</button>`}
        ${due ? `<button type="button" class="secondary-btn" onclick="switchMainTab('review')">Tekrar et (${due} kelime)</button>` : ""}
      </div></div>${telegramCard()}`;
  let group = "";
  DERSLER.forEach((d, i) => {
    if (d.bolum !== group) {
      if (group) html += "</ol>";
      group = d.bolum;
      html += `<h3 class="section-title">${group}</h3><ol class="learn-path" start="${i + 1}">`;
    }
    const rec = p[d.id];
    const state = rec ? "is-done" : d === next ? "is-next" : "";
    html += `<li><button type="button" class="${state}" onclick="openLesson('${d.id}')">
      <span class="learn-num">${rec ? icon("check") : i + 1}</span>
      <span><b>${d.title}</b><small>${rec ? `En iyi sonuç %${Number(rec.best) || 0}` : `${(d.letters || []).length ? d.letters.length + " harf, " : ""}${d.words.length} kelime`}</small></span></button></li>`;
  });
  box.innerHTML = html + "</ol>";
};

/* --- Ders anlatımı --- */
function lessonSay(text) {
  return `<button type="button" class="icon-btn" aria-label="${escHtml(text)} sesini dinle" onclick="speakGreek('${jsAttr(text)}', this)">${icon("volume")}</button>`;
}

window.openLesson = function (id) {
  const d = DERSLER.find((x) => x.id === id);
  if (!d) return;
  lessonRun = { d, step: "intro" };
  const rows = (list) => list.map(([gr, tr]) => `<li>${lessonSay(gr)}<b lang="el">${gr}</b><span>${tr}</span></li>`).join("");
  document.getElementById("learn-app").innerHTML = `<div class="lesson">
    <button type="button" class="secondary-btn" onclick="closeLesson()">Derslere dön</button>
    <h2 class="page-title">${d.title}</h2>
    <div class="lesson-intro">${d.intro.map((t) => `<p>${t}</p>`).join("")}</div>
    ${d.letters ? `<h3 class="section-title">Harfler</h3><ul class="lesson-letters">${d.letters.map(([g, s]) => `<li><b lang="el">${g}</b><span>${s}</span></li>`).join("")}</ul>` : ""}
    <h3 class="section-title">Kelimeler</h3><ul class="lesson-words">${rows(d.words)}</ul>
    ${d.lines.length ? `<h3 class="section-title">Cümleler</h3><ul class="lesson-words lesson-lines">${rows(d.lines)}</ul>` : ""}
    <button type="button" class="main-btn lesson-go" onclick="startLessonQuiz()">Alıştırmaya geç</button></div>`;
  window.scrollTo({ top: 0 });
};

window.closeLesson = function () {
  stopSpeech();
  lessonRun = null;
  document.body.classList.remove("focus-mode");
  renderLearnHome();
  window.scrollTo({ top: 0 });
};

/* --- Sorular --- */
function lessonOptions(right, pool) {
  const others = shuffled([...new Set(pool)].filter((x) => x !== right)).slice(0, 3);
  return shuffled([right, ...others]);
}

function buildLessonQuestions(d) {
  const all = DERSLER.flatMap((x) => x.words);
  const near = d.words.concat(shuffled(all).slice(0, 6));
  const grs = near.map((w) => w[0]), trs = near.map((w) => w[1]);
  const words = shuffled(d.words);
  const qs = [];
  if (d.letters) {
    shuffled(d.letters).slice(0, 6).forEach(([g, s], i) => qs.push(i % 2
      ? { kind: "pick", ask: "Bu ses hangi harf?", show: s, answer: g, options: lessonOptions(g, d.letters.map((l) => l[0])) }
      : { kind: "pick", ask: "Bu harf nasıl okunur?", show: g, el: 1, answer: s, options: lessonOptions(s, d.letters.map((l) => l[1])) }));
  }
  words.forEach(([gr, tr], i) => {
    if (i % 3 === 0) qs.push({ kind: "pick", ask: "Anlamı hangisi?", show: gr, el: 1, say: gr, answer: tr, options: lessonOptions(tr, trs) });
    else if (i % 3 === 1) qs.push({ kind: "pick", ask: "Yunancası hangisi?", show: tr, answer: gr, options: lessonOptions(gr, grs), after: gr });
    else qs.push({ kind: "pick", listen: 1, ask: "Dinleyin, hangisini duydunuz?", say: gr, answer: gr, options: lessonOptions(gr, grs), note: tr });
  });
  d.lines.forEach(([gr, tr]) => {
    const tiles = gr.split(" ");
    const extra = shuffled(d.lines.flatMap((l) => l[0].split(" ")).filter((t) => !tiles.some((x) => looseGreek(x) === looseGreek(t)))).slice(0, 2);
    qs.push({ kind: "build", ask: "Cümleyi Yunanca kurun", show: tr, answer: gr, tiles: shuffled([...tiles, ...extra]), after: gr });
  });
  if (!d.letters) shuffled(d.words).slice(0, 2).forEach(([gr, tr]) => qs.push({ kind: "type", ask: "Yunancasını yazın", show: tr, answer: gr, after: gr }));
  return qs;
}

window.startLessonQuiz = function () {
  const queue = buildLessonQuestions(lessonRun.d);
  Object.assign(lessonRun, { step: "quiz", queue, at: 0, wrong: 0, total: queue.length, right: 0, seen: new Set() });
  document.body.classList.add("focus-mode");
  renderLessonQuestion();
};

const LESSON_KEYS = ["α", "β", "γ", "δ", "ε", "ζ", "η", "θ", "ι", "κ", "λ", "μ", "ν", "ξ", "ο", "π", "ρ", "σ", "ς", "τ", "υ", "φ", "χ", "ψ", "ω"];

function renderLessonQuestion() {
  const r = lessonRun, q = r.queue[r.at];
  r.answered = false;
  r.picked = [];
  let body = "";
  if (q.kind === "pick") {
    body = `<div class="lesson-options">${q.options.map((o, i) => `<button type="button" data-i="${i}" onclick="answerLesson(${i})"><span>${i + 1}</span>${o}</button>`).join("")}</div>`;
  } else if (q.kind === "build") {
    body = `<div class="lesson-built" id="lesson-built" aria-live="polite"></div>
      <div class="lesson-tiles">${q.tiles.map((t, i) => `<button type="button" id="tile-${i}" lang="el" onclick="moveTile(${i})">${t}</button>`).join("")}</div>
      <button type="button" class="main-btn lesson-check" onclick="answerLesson()">Kontrol et</button>`;
  } else {
    body = `<form class="lesson-type" onsubmit="event.preventDefault(); answerLesson()">
        <input type="text" id="lesson-input" class="auth-input" lang="el" autocomplete="off" autocapitalize="none" spellcheck="false" aria-label="Yunanca cevap">
        <div class="lesson-keys">${LESSON_KEYS.map((k) => `<button type="button" onclick="typeGreek('${k}')">${k}</button>`).join("")}<button type="button" aria-label="Boşluk" onclick="typeGreek(' ')">boşluk</button><button type="button" aria-label="Sil" onclick="typeGreek('')">sil</button></div>
        <p class="note">Vurgu işareti yazmasanız da olur.</p>
        <button type="submit" class="main-btn lesson-check">Kontrol et</button></form>`;
  }
  document.getElementById("learn-app").innerHTML = `<div class="lesson lesson-quiz">
    <div class="review-bar"><button type="button" class="icon-btn" aria-label="Alıştırmadan çık" onclick="leaveLessonQuiz()">${icon("x")}</button>
      <div class="learn-meter"><i style="width:${(r.right / r.total) * 100}%"></i></div></div>
    <p class="lesson-ask">${q.ask}</p>
    ${q.show ? `<p class="lesson-show" ${q.el ? 'lang="el"' : ""}>${q.show}</p>` : ""}
    ${q.listen ? `<div class="lesson-listen"><button type="button" class="main-btn" onclick="speakGreek('${jsAttr(q.say)}', this)">${icon("volume")} Dinle</button>
      <button type="button" class="secondary-btn" onclick="skipListening()">Şu an dinleyemiyorum</button></div>` : ""}
    ${body}<div id="lesson-feedback" aria-live="polite"></div></div>`;
  if (q.listen) speakGreek(q.say);
  const input = document.getElementById("lesson-input");
  if (input && matchMedia("(hover: hover)").matches) input.focus();
}

window.typeGreek = function (k) {
  const el = document.getElementById("lesson-input");
  el.value = k === "" ? el.value.slice(0, -1) : el.value + k;
};
window.moveTile = function (i) {
  const r = lessonRun;
  if (r.answered) return;
  const at = r.picked.indexOf(i);
  if (at < 0) r.picked.push(i);
  else r.picked.splice(at, 1);
  document.getElementById("lesson-built").innerHTML = r.picked.map((t) => `<button type="button" lang="el" onclick="moveTile(${t})">${r.queue[r.at].tiles[t]}</button>`).join("");
  document.querySelectorAll(".lesson-tiles button").forEach((b, n) => (b.disabled = r.picked.includes(n)));
};
window.leaveLessonQuiz = function () {
  if (confirm("Alıştırmadan çıkılsın mı? Bu dersin sonucu kaydedilmez.")) closeLesson();
};

/** Ses yoksa dinleme soruları anlam sorusuna döner */
window.skipListening = function () {
  const r = lessonRun;
  stopSpeech();
  r.queue.slice(r.at).filter((q) => q.listen).forEach((q) => {
    delete q.listen;
    delete q.say;
    q.ask = "Yunancası hangisi?";
    q.show = q.note;
    q.after = q.answer;
  });
  renderLessonQuestion();
};

window.answerLesson = function (i) {
  const r = lessonRun, q = r.queue[r.at];
  if (r.answered) return;
  let given;
  if (q.kind === "pick") given = q.options[i];
  else if (q.kind === "build") given = r.picked.map((t) => q.tiles[t]).join(" ");
  else given = document.getElementById("lesson-input").value;
  if (!String(given).trim()) return showToastMessage(q.kind === "build" ? "Kelimelere dokunarak cümleyi kurun." : "Cevabınızı yazın.");
  const ok = q.kind === "pick" ? given === q.answer
    : looseGreek(given) === looseGreek(q.answer) || (q.kind === "type" && looseGreek(given) === looseGreek(q.answer.replace(/^(ο|η|το|τα) /, "")));
  r.answered = true;
  if (ok) r.right++;
  else {
    r.queue.push(q); // yanlış yapılan soru sonda yeniden gelir
    if (!r.seen.has(q)) r.wrong++;
    r.seen.add(q);
  }
  document.querySelectorAll(".lesson-options button").forEach((b, n) => {
    b.disabled = true;
    if (q.options[n] === q.answer) b.classList.add("is-right");
    else if (n === i) b.classList.add("is-wrong");
  });
  document.querySelectorAll(".lesson-check, .lesson-built button, .lesson-tiles button, .lesson-keys button, #lesson-input").forEach((b) => (b.disabled = true));
  const fb = document.getElementById("lesson-feedback");
  fb.className = ok ? "is-right" : "is-wrong";
  fb.innerHTML = `<p><b>${ok ? "Doğru" : "Doğrusu:"}</b> ${ok ? (q.note || (q.kind === "pick" ? "" : q.answer)) : `<span>${q.answer}</span>`}</p>
    <button type="button" class="main-btn" id="lesson-next" onclick="nextLessonQuestion()">Devam</button>`;
  document.getElementById("lesson-next").focus();
  if (q.after) speakGreek(q.after);
};

window.nextLessonQuestion = function () {
  const r = lessonRun;
  r.at++;
  if (r.at < r.queue.length) return renderLessonQuestion();
  finishLesson();
};

function finishLesson() {
  const r = lessonRun, d = r.d;
  const score = Math.round(((r.total - r.wrong) / r.total) * 100);
  const p = lessonProgress();
  const first = !p[d.id];
  p[d.id] = { best: Math.max(score, (p[d.id] && p[d.id].best) || 0), doneAt: Date.now() };
  let added = 0;
  if (first) {
    // Kelimeler yalnız ilk bitirişte eklenir; sonradan silinen kelime geri gelmesin
    const deck = userDecks[LESSON_DECK] || (userDecks[LESSON_DECK] = []);
    d.words.forEach(([gr, tr]) => {
      if (deck.some((w) => w.gr === gr)) return;
      deck.push({ gr, tr });
      added++;
    });
  }
  saveStudyData();
  if (typeof countReviewToday === "function") countReviewToday();
  if (typeof renderDecksAccordion === "function") renderDecksAccordion();
  if (typeof populateDeckSelects === "function") populateDeckSelects();
  if (typeof renderTodayStrip === "function") renderTodayStrip();
  r.step = "done";
  document.body.classList.remove("focus-mode");
  const next = nextLesson();
  document.getElementById("learn-app").innerHTML = `<div class="lesson lesson-done">
    <h2 class="page-title">${d.title} bitti</h2>
    <p class="lesson-score">%${score}</p>
    <p>${r.wrong ? `${r.total} sorudan ${r.total - r.wrong} tanesini ilk seferde bildiniz.` : "Hepsini ilk seferde bildiniz."}
      ${added ? `${added} kelime Günlük Tekrar'a eklendi.` : ""}</p>
    <div class="learn-hero-actions">
      ${next ? `<button type="button" class="main-btn" onclick="openLesson('${next.id}')">Sıradaki: ${next.title}</button>` : ""}
      <button type="button" class="secondary-btn" onclick="openLesson('${d.id}')">Dersi tekrarla</button>
      <button type="button" class="secondary-btn" onclick="closeLesson()">Derslere dön</button></div></div>`;
  window.scrollTo({ top: 0 });
}

// 1-4 tuşları seçenek seçer
document.addEventListener("keydown", (e) => {
  if (!lessonRun || lessonRun.step !== "quiz" || lessonRun.answered || e.ctrlKey || e.metaKey || e.altKey) return;
  const q = lessonRun.queue[lessonRun.at];
  const n = Number(e.key) - 1;
  if (q.kind === "pick" && n >= 0 && n < q.options.length) answerLesson(n);
});

/* ==========================================
 * PROFİL: üyelik + bu tarayıcıdaki çalışma özeti
 * ========================================== */
const ROLE_NAMES = { admin: "Yönetici", teacher: "Öğretmen", student: "Üye" };

window.renderProfile = function () {
  const box = document.getElementById("profile-account");
  if (!box) return;
  if (currentUser) {
    box.innerHTML = `<form onsubmit="saveMyProfile(event)">
        <h3 class="section-title">Hesabım</h3>
        <p class="note">${escHtml(currentUser.email)}, ${ROLE_NAMES[currentUser.role]}</p>
        <label for="profile-name">Görünen ad</label>
        <input type="text" id="profile-name" class="auth-input" maxlength="80" value="${escHtml(currentUser.displayName)}">
        <label class="check-row"><input type="checkbox" id="profile-notify" ${currentUser.emailNotify ? "checked" : ""}> Ödev, mesaj ve duyurular için e-posta al</label>
        <div class="learn-hero-actions"><button type="submit" class="main-btn">Kaydet</button>
          ${currentUser.role === "admin" ? `<button type="button" class="secondary-btn" onclick="openAdminPanel()">Yönetim paneli</button>` : ""}
          <button type="button" class="secondary-btn" onclick="logout()">Çıkış yap</button></div>
      </form>`;
  } else {
    const reg = authMode === "register";
    const old = document.getElementById("auth-email");
    const email = old ? old.value : "";
    box.innerHTML = `<form id="auth-form" onsubmit="submitAuth(event)">
        <h3 class="section-title">${reg ? "Hesap oluştur" : "Giriş yap"}</h3>
        <p class="note">Hesap yalnız sınıfa katılmak, ödev teslim etmek ve öğretmenle yazışmak için gerekir.</p>
        ${reg ? `<label for="auth-name">Ad soyad</label><input type="text" id="auth-name" class="auth-input" autocomplete="name" maxlength="80">` : ""}
        <label for="auth-email">E-posta</label><input type="email" id="auth-email" class="auth-input" autocomplete="email" value="${escHtml(email)}">
        <label for="auth-password">Şifre${reg ? " (en az 8 karakter)" : ""}</label><input type="password" id="auth-password" class="auth-input" autocomplete="${reg ? "new-password" : "current-password"}">
        <p id="auth-message" role="status"></p>
        <button type="submit" class="main-btn">${reg ? "Hesap oluştur" : "Giriş yap"}</button>
        <button type="button" class="secondary-btn" onclick="signInWithGoogle()">Google ile devam et</button>
        <p class="auth-links">${reg
          ? `<button type="button" onclick="setAuthMode('login')">Hesabım var, giriş yap</button>`
          : `<button type="button" onclick="setAuthMode('register')">Hesap oluştur</button><button type="button" onclick="resetPassword()">Şifremi unuttum</button>`}</p>
      </form>`;
  }
  const row = dbUserData[STUDY_KEY];
  const exams = Array.isArray(row.examHistory) ? row.examHistory.length : 0;
  const words = Object.values(userDecks || {}).reduce((n, d) => n + (Array.isArray(d) ? d.length : 0), 0);
  const stat = (v, l) => `<div><dt>${l}</dt><dd>${v}</dd></div>`;
  document.getElementById("profile-stats").innerHTML =
    stat(`${Object.keys(lessonProgress()).length} / ${DERSLER.length}`, "Biten ders") + stat(words, "Destelerdeki kelime") +
    stat(typeof getReviewStreak === "function" ? getReviewStreak() : 0, "Gün üst üste") + stat(exams, "Çözülen sınav");
};

window.downloadBackup = function () {
  const data = { app: "yunanca-okulu", version: 1, study: dbUserData[STUDY_KEY], reviewDays: getReviewDays() };
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: "application/json" }));
  a.download = `yunanca-okulu-yedek-${reviewDayKey()}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};

window.restoreBackup = async function (input) {
  const file = input.files[0];
  input.value = "";
  if (!file) return;
  let data;
  try { data = JSON.parse(await file.text()); } catch (e) { data = null; }
  if (!data || data.app !== "yunanca-okulu" || !data.study || typeof data.study !== "object") return showToastMessage("Bu dosya bir Yunanca Okulu yedeği değil.");
  if (!confirm("Bu tarayıcıdaki desteler ve ilerleme, yedektekilerle değiştirilsin mi?")) return;
  dbUserData[STUDY_KEY] = data.study;
  loadUserData();
  try {
    await saveStudyData();
    localStorage.setItem("y_review_days", JSON.stringify(data.reviewDays || {}));
  } catch (e) { return; }
  renderProfile();
  showToastMessage("Yedek yüklendi.");
};

window.eraseStudyData = function () {
  if (!confirm("Bu tarayıcıdaki desteler, ders ilerlemesi ve sınav geçmişi kalıcı olarak silinsin mi?")) return;
  dbUserData[STUDY_KEY] = {};
  localStorage.removeItem("y_review_days");
  loadUserData();
  saveStudyData();
  renderProfile();
  showToastMessage("Çalışma verileri silindi.");
};
