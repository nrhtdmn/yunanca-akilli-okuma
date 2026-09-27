/* ==========================================
 * DESTE VE SÖZLÜK KAYIT İŞLEMLERİ
 * ========================================== */
let currentReadingWorkMeta = null;
let readerSelectionBindingDone = false;
let readerFontScale = Number(localStorage.getItem("y_reader_font_scale") || "1");
let readerNotesPanelOpen = false;
let readerNotebookPanelOpen = false;
let readerInkMode = false;
let readerInkTool = "pen";
let readerInkCtx = null;
let readerInkCanvas = null;
let readerInkRawTextKey = "";
let readerInkPointerDown = false;
let readerInkLastPoint = null;
let readerInkHistory = [];
let readerInkRedo = [];
let readerInkColor = localStorage.getItem("y_reader_ink_color") || "#ef4444";
let readerInkSize = Number(localStorage.getItem("y_reader_ink_size") || "2.2");
let readerInkEraserSize = Number(localStorage.getItem("y_reader_ink_eraser_size") || "14");
let readerInkStylusOnly = localStorage.getItem("y_reader_ink_stylus_only") !== "0";
let readerInkMarkerAlpha = Number(localStorage.getItem("y_reader_ink_marker_alpha") || "0.14");
let readerInkControlsCollapsed = false;
window.savedReadingSearchQuery = window.savedReadingSearchQuery || "";
window.savedReadingCategoryFilter = window.savedReadingCategoryFilter || "all";

function normalizeReadingHighlightEntry(entry) {
  if (Array.isArray(entry) && entry.length >= 2) {
    const s = Number(entry[0]);
    const e = Number(entry[1]);
    if (!Number.isNaN(s) && !Number.isNaN(e)) return { s, e };
  }
  if (entry && typeof entry === "object") {
    const s = Number(entry.s);
    const e = Number(entry.e);
    if (!Number.isNaN(s) && !Number.isNaN(e)) return { s, e };
  }
  return null;
}

function normalizeReadingHighlightStore(store) {
  if (!store || typeof store !== "object") return {};
  const out = {};
  Object.keys(store).forEach((k) => {
    const arr = Array.isArray(store[k]) ? store[k] : [];
    const norm = arr.map(normalizeReadingHighlightEntry).filter(Boolean);
    out[k] = norm;
  });
  return out;
}

function populateDeckSelects() {
  // Desteleri al ve HTML seçeneklerine çevir
  const optionsHtml = Object.keys(userDecks)
    .map(
      (deckName) =>
        `<option value="${deckName}">${deckName} (${userDecks[deckName].length} kelime)</option>`,
    )
    .join("");

  // 1. Sözlük Popup içindeki menü
  const popSelect = document.getElementById("wp-deck-select");
  if (popSelect) {
    popSelect.innerHTML = optionsHtml;
    popSelect.value = lastActiveDeck || "Genel Kelimeler";
  }

  // 2. Quiz sekmesindeki menü
  const quizSelect = document.getElementById("quiz-deck-select");
  if (quizSelect) quizSelect.innerHTML = optionsHtml;

  // 3. Okuma Panelindeki Deste Görünümü Menüsü (Sorun yaşadığınız yer)
  const viewSelect = document.getElementById("deck-view-select");
  if (viewSelect) {
    // Mevcut seçili değeri hafızada tut
    let currentVal = viewSelect.value || lastActiveDeck || "Genel Kelimeler";

    // Seçenekleri içine bas
    viewSelect.innerHTML =
      `<option value="all">Tüm Desteler</option>` + optionsHtml;

    // Seçili olanı tekrar ayarla (Eğer silinmişse Genel Kelimeler'e dön)
    if (currentVal === "all" || userDecks[currentVal]) {
      viewSelect.value = currentVal;
    } else {
      viewSelect.value = "Genel Kelimeler";
    }
  }
}

function deleteDeckEntirely(event, deckName) {
  if (event) event.stopPropagation();
  if (
    confirm(`"${deckName}" destesini tamamen silmek istediğinize emin misiniz?`)
  ) {
    delete userDecks[deckName];
    if (lastActiveDeck === deckName) lastActiveDeck = "Genel Kelimeler";

    const viewSelect = document.getElementById("deck-view-select");
    if (viewSelect && viewSelect.value === deckName) viewSelect.value = "all";

    syncCloudData();
    populateDeckSelects();
    renderDecksAccordion();
    showToastMessage(`🗑️ Deste başarıyla silindi.`);
  }
}

function loadUserData() {
  if (!currentUsername) return;
  if (!dbUserData[currentUsername]) {
    dbUserData[currentUsername] = {
      decks: { "Genel Kelimeler": [] },
      customDict: {},
      lastActiveDeck: "Genel Kelimeler",
      readingHighlights: {},
    };
    saveDb();
  }
  if (!dbUserData[currentUsername].readingHighlights) {
    dbUserData[currentUsername].readingHighlights = {};
  }
  dbUserData[currentUsername].readingHighlights = normalizeReadingHighlightStore(
    dbUserData[currentUsername].readingHighlights,
  );
  if (!Array.isArray(dbUserData[currentUsername].readingWorks)) {
    dbUserData[currentUsername].readingWorks = [];
  }
  if (!dbUserData[currentUsername].readingProgress) {
    dbUserData[currentUsername].readingProgress = {};
  }
  if (!dbUserData[currentUsername].readingCompletedIds || typeof dbUserData[currentUsername].readingCompletedIds !== "object") {
    dbUserData[currentUsername].readingCompletedIds = {};
  }
  const data = dbUserData[currentUsername];
  userDecks = data.decks || { "Genel Kelimeler": [] };
  userCustomDict = new Map(Object.entries(data.customDict || {}));
  lastActiveDeck = data.lastActiveDeck || "Genel Kelimeler";
  if (!Array.isArray(data.teacherPrivatePractices)) data.teacherPrivatePractices = [];

  renderDecksAccordion();
  populateDeckSelects();
  if (typeof renderSavedReadingWorks === "function") renderSavedReadingWorks();
}

function updateUserUI() {
  const headerArea = document.getElementById("user-header-area");
  if (!currentUser) {
    headerArea.innerHTML = `<button class="auth-action-btn" onclick="showAuthModal(true)">Giriş Yap / Kayıt Ol</button>`;
    document.getElementById("main-sync-panel").style.display = "none";
    return;
  }

  let badges = `<button class="bell-btn" onclick="openAnnouncementsModal()" title="Duyurular">🔔<span class="bell-badge" id="bell-badge">0</span></button>`;

  const headerLabel =
    (currentUser.displayName && String(currentUser.displayName).trim()) ||
    currentUsername;
  const headerShort =
    headerLabel.length > 28 ? headerLabel.slice(0, 26) + "…" : headerLabel;
  // YENİ: Kullanıcı rozeti artık tıklanabilir ve Profili açıyor
  badges += `<div class="user-badge" onclick="openProfileModal()" title="${(currentUsername || "").replace(/"/g, "&quot;")}">👤 ${headerShort}`;

  if (currentUser.role === "admin")
    badges += `<span class="premium-badge" style="background:#f87171; color:#fff;">ADMİN</span>`;
  else if (currentUser.role === "teacher")
    badges += `<span class="premium-badge" style="background:#2563eb; color:#fff;">ÖĞRETMEN</span>`;
  else if (currentUser.role === "student")
    badges += `<span class="premium-badge" style="background:#15803d; color:#fff;">ÖĞRENCİ</span>`;
  else
    badges += `<span class="premium-badge">ÜYE</span>`;

  badges += `</div>`; // user-badge div'i kapandı

  if (currentUser.role === "admin")
    badges += `<button class="admin-btn" onclick="openAdminPanel()">⚙️ Yönetim Paneli</button>`;

  headerArea.innerHTML = badges;
  document.getElementById("main-sync-panel").style.display = "flex";
  updateBellIcon();
}

// YENİ FONKSİYON: Gelişmiş Profili Açma ve İstatistik Hesaplama
function openProfileModal() {
  if (!currentUser) return;

  // İsim ve Rozet
  document.getElementById("profile-username").textContent =
    currentUsername.toUpperCase();
  const roleBadge = document.getElementById("profile-role-badge");

  if (currentUser.role === "admin") {
    roleBadge.innerHTML = `<span class="premium-badge" style="background:#f87171; color:#fff; padding: 6px 12px; font-size:0.85rem;">SİSTEM YÖNETİCİSİ</span>`;
  } else if (currentUser.role === "teacher") {
    roleBadge.innerHTML = `<span class="premium-badge" style="background:#2563eb; color:#fff; padding: 6px 12px; font-size:0.85rem;">ÖĞRETMEN</span>`;
  } else if (currentUser.role === "student") {
    roleBadge.innerHTML = `<span class="premium-badge" style="background:#15803d; color:#fff; padding: 6px 12px; font-size:0.85rem;">ÖĞRENCİ</span>`;
  } else {
    roleBadge.innerHTML = `<span class="premium-badge" style="padding: 6px 12px; font-size:0.85rem;">ÜYE</span>`;
  }

  // İSTATİSTİK 1: Toplam Öğrenilen/Kaydedilen Kelime Sayısı
  let totalWords = 0;
  for (let deck in userDecks) {
    totalWords += userDecks[deck].length;
  }
  document.getElementById("profile-total-words").textContent = totalWords;

  // İSTATİSTİK 2 & 3: Toplam Sınav ve Ortalama Başarı
  const history = dbUserData[currentUsername]?.examHistory || [];
  document.getElementById("profile-total-exams").textContent = history.length;

  let avgScore = 0;
  if (history.length > 0) {
    let totalScore = 0;
    history.forEach((h) => (totalScore += h.score));
    avgScore = Math.round(totalScore / history.length);
  }
  document.getElementById("profile-avg-score").textContent = "%" + avgScore;

  // Üyelik Durumu Metni
  const statusText = document.getElementById("profile-status-text");
  if (currentUser.role === "admin") {
    statusText.innerHTML =
      "<b>Yönetici Yetkisi:</b> Tüm sistem ayarlarını ve üyeleri kontrol edebilirsiniz.";
  } else {
    statusText.innerHTML =
      "<b>Durum:</b> <span style='color:var(--success)'>Aktif</span><br><small style='color:var(--text-dim)'>Tüm araçlara, çevirilere ve testlere sınırsız erişim hakkınız var.</small>";
  }

  const pe = document.getElementById("profile-contact-email");
  if (pe) {
    pe.value =
      currentUser.contactEmail ||
      currentUser.email ||
      (String(currentUsername).includes("@") ? currentUsername : "");
  }
  const en = document.getElementById("profile-email-notify");
  if (en) en.checked = currentUser.emailNotify !== false;

  document.getElementById("profile-modal").style.display = "flex";
}

window.saveProfileContact = function () {
  if (!currentUser) return;
  const pe = document.getElementById("profile-contact-email");
  const en = document.getElementById("profile-email-notify");
  let val = pe && pe.value.trim();
  if (val && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val)) {
    showToastMessage("Geçerli bir e-posta adresi girin.");
    return;
  }
  if (val) currentUser.contactEmail = val.toLowerCase();
  else delete currentUser.contactEmail;
  if (en) currentUser.emailNotify = !!en.checked;
  saveDb();
  showToastMessage("Bildirim ayarları kaydedildi.");
};

function finishInit() {
  try { initTTS(); } catch(e) { console.error('initTTS hatası:', e); }
  try {
    if (currentUsername && dbUsers[currentUsername]) {
      currentUser = dbUsers[currentUsername];
      loadUserData();
    }
  } catch(e) { console.error('loadUserData hatası:', e); }
  try { updateUserUI(); } catch(e) { console.error('updateUserUI hatası:', e); }
  try { renderTextLibrary(); } catch(e) { console.error('renderTextLibrary hatası:', e); }
  try { renderSavedReadingWorks(); } catch(e) { console.error('renderSavedReadingWorks hatası:', e); }
  try { bindReaderSelectionTranslation(); } catch(e) { console.error('bindReaderSelectionTranslation hatası:', e); }
  try {
    if (typeof window.bindGlobalTokenSelectionTranslation === "function") {
      window.bindGlobalTokenSelectionTranslation();
    }
  } catch (e) { console.error('bindGlobalTokenSelectionTranslation hatası:', e); }
  try { applyReaderFontSize(); } catch(e) { console.error('applyReaderFontSize hatası:', e); }
  try { renderVideoLibrary(); } catch(e) { console.error('renderVideoLibrary hatası:', e); }
  try { renderTVLibrary(); } catch(e) { console.error('renderTVLibrary hatası:', e); }
  try { renderRadioLibrary(); } catch(e) { console.error('renderRadioLibrary hatası:', e); }
  try { renderNewspaperLibrary(); } catch(e) { console.error('renderNewspaperLibrary hatası:', e); }
  try { if (typeof window.renderLessonLibrary === 'function') window.renderLessonLibrary(); } catch(e) { console.error('renderLessonLibrary hatası:', e); }
  try { fetchExamData(); } catch(e) { console.error('fetchExamData hatası:', e); }
  try {
    if (typeof window.syncAuthUserWithApp === "function") {
      const syncRet = window.syncAuthUserWithApp();
      if (syncRet && typeof syncRet.then === "function") {
        syncRet.catch(function (err) {
          console.error("syncAuthUserWithApp hatası:", err);
        });
      }
    }
  } catch (e) {
    console.error("syncAuthUserWithApp hatası:", e);
  }
}

/** Kişisel bildirim (forUsername) veya herkese açık duyuru */
function announcementAppliesToCurrentUser(a) {
  if (!a || !currentUsername) return false;
  if (!a.forUsername) return true;
  return a.forUsername === currentUsername;
}

/**
 * Zil / duyuru listesi için: ilgili kullanıcıya giden metin (Kurs vb.)
 * @param {string} forUsername — kullanıcı adı (e-posta ile giriş aynı anahtar)
 */
window.pushUserAnnouncement = function (forUsername, text, link) {
  if (!forUsername || !text) return;
  const newAnn = {
    id: Date.now() + Math.floor(Math.random() * 1000),
    text: String(text),
    link: link || "kurs",
    forUsername: forUsername,
    date:
      new Date().toLocaleDateString("tr-TR") +
      " - " +
      new Date().toLocaleTimeString("tr-TR", {
        hour: "2-digit",
        minute: "2-digit",
      }),
  };

  const dbc =
    (typeof db !== "undefined" && db) ||
    (typeof window !== "undefined" && window.db);
  const writeList = function (base) {
    const list = Array.isArray(base) ? [...base] : [];
    list.unshift(newAnn);
    dbAnnouncements.length = 0;
    list.forEach((a) => dbAnnouncements.push(a));
    try {
      localStorage.setItem("y_announcements_db", JSON.stringify(dbAnnouncements));
    } catch (e) {}
    if (typeof useFirebase !== "undefined" && useFirebase && dbc) {
      dbc
        .collection("global")
        .doc("announcements")
        .set({ list: dbAnnouncements })
        .catch((e) => console.error("pushUserAnnouncement", e));
    }
    if (forUsername === currentUsername && typeof updateBellIcon === "function") {
      updateBellIcon();
    }
  };

  if (typeof useFirebase !== "undefined" && useFirebase && dbc) {
    dbc
      .collection("global")
      .doc("announcements")
      .get()
      .then((snap) => {
        const remote =
          snap.exists && snap.data().list ? snap.data().list : [];
        writeList(remote);
      })
      .catch(() => writeList(dbAnnouncements.slice()));
  } else {
    writeList(dbAnnouncements.slice());
  }
};

function updateBellIcon() {
  if (!currentUser) return;
  const lastRead = dbUserData[currentUsername]?.lastReadAnnouncementsTime || 0;
  const deletedIds = dbUserData[currentUsername]?.deletedAnnouncements || [];
  const unreadCount = dbAnnouncements.filter(
    (a) =>
      announcementAppliesToCurrentUser(a) &&
      !deletedIds.includes(a.id) &&
      a.id > lastRead,
  ).length;
  const badge = document.getElementById("bell-badge");
  if (badge) {
    if (unreadCount > 0) {
      badge.textContent = unreadCount;
      badge.style.display = "flex";
      badge.style.animation = "pulse 1.5s infinite";
    } else {
      badge.style.display = "none";
    }
  }
}

function sendAnnouncement() {
  if (!currentUser || currentUser.role !== "admin") {
    showToastMessage("Duyuru göndermek yalnızca yönetici içindir.");
    return;
  }
  const text = document.getElementById("admin-ann-text").value.trim();
  const link = document.getElementById("admin-ann-link").value.trim(); // YENİ: Linki al
  if (!text) return;

  const newAnn = {
    id: Date.now(),
    text: text,
    link: link, // YENİ: Linki objeye ekle
    date:
      new Date().toLocaleDateString("tr-TR") +
      " - " +
      new Date().toLocaleTimeString("tr-TR", {
        hour: "2-digit",
        minute: "2-digit",
      }),
  };

  dbAnnouncements.unshift(newAnn);
  if (useFirebase && db) {
    db.collection("global").doc("announcements").set({ list: dbAnnouncements });
  }
  localStorage.setItem("y_announcements_db", JSON.stringify(dbAnnouncements));

  document.getElementById("admin-ann-text").value = "";
  document.getElementById("admin-ann-link").value = ""; // Kutuyu temizle
  showToastMessage("✅ Duyuru başarıyla tüm üyelere gönderildi!");
}

function openAnnouncementsModal() {
  const listContainer = document.getElementById("announcement-list");

  // Kullanıcının sildiği duyuruları al
  const deletedIds =
    currentUser && dbUserData[currentUsername]?.deletedAnnouncements
      ? dbUserData[currentUsername].deletedAnnouncements
      : [];

  const visibleAnnouncements = dbAnnouncements.filter(
    (a) =>
      announcementAppliesToCurrentUser(a) && !deletedIds.includes(a.id),
  );

  if (visibleAnnouncements.length === 0) {
    listContainer.innerHTML =
      '<p style="text-align:center; color:var(--text-dim); margin-top:30px;">Henüz bir duyuru bulunmuyor.</p>';
  } else {
    listContainer.innerHTML = visibleAnnouncements
      .map((a) => {
        let linkHtml = "";
        if (a.link) {
          // Link http ile başlıyorsa yeni sekmede aç, yoksa uygulama içi sekme değiştir
          if (a.link.startsWith("http")) {
            linkHtml = `<a href="${a.link}" target="_blank" style="color:var(--accent); text-decoration:underline; font-size:0.95rem; display:inline-block; margin-top:8px; font-weight:bold;">🔗 Bağlantıya Git</a>`;
          } else {
            linkHtml = `<button onclick="document.getElementById('announcement-modal').style.display='none'; switchMainTab('${a.link.replace("mtab-", "")}');" style="background:rgba(79, 142, 247, 0.15); border:1px solid var(--accent); color:var(--accent); border-radius:6px; padding:6px 12px; font-size:0.9rem; cursor:pointer; margin-top:8px; font-weight:bold;">👉 Oraya Git</button>`;
          }
        }

        return `
          <div class="announcement-item" id="ann-item-${a.id}">
              <div style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom: 5px;">
                  <div class="announcement-date">${a.date}</div>
                  <button onclick="deleteUserAnnouncement(${a.id})" style="background:none; border:none; color:var(--error); cursor:pointer; font-size:1.1rem; line-height:1;" title="Bu duyuruyu sil">🗑️</button>
              </div>
              <div style="color:var(--text); line-height:1.5;">${a.text}</div>
              ${linkHtml}
          </div>`;
      })
      .join("");
  }

  document.getElementById("announcement-modal").style.display = "flex";

  if (visibleAnnouncements.length > 0 && currentUsername) {
    if (!dbUserData[currentUsername]) dbUserData[currentUsername] = {};
    const maxSeen = Math.max(
      ...visibleAnnouncements.map((a) => Number(a.id) || 0),
    );
    const prev = dbUserData[currentUsername].lastReadAnnouncementsTime || 0;
    dbUserData[currentUsername].lastReadAnnouncementsTime = Math.max(
      prev,
      maxSeen,
    );
    syncCloudData();
    updateBellIcon();
  }
}

// YENİ: Kullanıcının kendi listesinden duyuruyu silmesi
function deleteUserAnnouncement(annId) {
  if (!currentUser) {
    showToastMessage("Silmek için giriş yapmalısınız.");
    return;
  }

  if (!dbUserData[currentUsername].deletedAnnouncements) {
    dbUserData[currentUsername].deletedAnnouncements = [];
  }

  // ID'yi silinenler listesine ekle ve buluta kaydet
  dbUserData[currentUsername].deletedAnnouncements.push(annId);
  syncCloudData();

  // Ekranda anında gizle
  const item = document.getElementById(`ann-item-${annId}`);
  if (item) {
    item.style.display = "none";
  }

  showToastMessage("Duyuru silindi.");
}

// Seviye kutucuklarına tıklandığında altındaki içerikleri açıp kapatacak yardımcı fonksiyon
window.toggleLevelFolder = function (safeLevel) {
  const targetFolder = document.getElementById("folder-" + safeLevel);

  // Eğer tıklanan kutucuğun içeriği zaten açıksa, sadece onu kapat
  if (targetFolder.style.display === "block") {
    targetFolder.style.display = "none";
    return;
  }

  // Önce ekrandaki açık olan tüm klasörleri gizle
  document.querySelectorAll(".level-folder-content").forEach((folder) => {
    folder.style.display = "none";
  });

  // Sadece tıklanan seviyenin klasörünü aç
  targetFolder.style.display = "block";
};

/* === READ KATALOĞU === */
function renderTextLibrary() {
  const container = document.getElementById("panel-library");
  let html = `<div style="text-align:center; margin-bottom:25px;">
                <h3 style="color:var(--accent); font-size: 1.6rem; margin-bottom:5px;">📚 Okuma Kütüphanesi</h3>
                <p style="color:var(--text-dim); font-size:0.95rem;">Önce seviye kutucuğuna tıklayın, ardından açılan menüden metninizi seçin.</p>
              </div>`;
  html += `<div style="margin-bottom:18px; background:var(--surface-alt); border:1px solid var(--border); border-radius:10px; padding:14px;">
    <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap;">
      <strong style="color:var(--accent2);">💾 Kaydedilen Çalışmalarım</strong>
      <button class="secondary-btn" style="padding:8px 12px; font-size:0.85rem;" onclick="renderSavedReadingWorks()">Yenile</button>
    </div>
    <div id="saved-reading-works" style="margin-top:10px;"></div>
  </div>`;

  // ANA GRID BAŞLIYOR (Seviyeler ve alt menüler aynı döşemenin içinde olacak)
  html += `<div class="text-grid" style="margin-bottom: 20px; align-items: start;">`;

  LEVELS.forEach((level) => {
    const textsInLevel = METIN_KATALOGU.filter((t) => t.level === level);
    if (textsInLevel.length > 0) {
      const safeLevel = level.replace(/[^a-zA-Z0-9]/g, "_");

      // 1. KISIM: Seviye Kutucuğu
      html += `
        <div class="text-card" onclick="toggleLevelFolder('${safeLevel}')" style="text-align: center; border: 2px solid var(--accent); background: rgba(79, 142, 247, 0.05); padding: 20px; cursor: pointer;">
          <div style="font-size: 2.5rem; margin-bottom: 10px;">🎓</div>
          <div class="text-card-title" style="font-size: 1.3rem; margin-bottom: 5px;">${level} Seviyesi</div>
          <div style="color: var(--text-dim); font-size: 0.9rem;">${textsInLevel.length} Okuma Parçası ➔</div>
        </div>`;

      // 2. KISIM: Alt Menü İçeriği (grid-column: 1 / -1 sayesinde bulunduğu satırda tam genişlik kaplar)
      html += `
      <div id="folder-${safeLevel}" class="level-folder-content" style="display: none; grid-column: 1 / -1; background: var(--surface-alt); border: 1px solid var(--border); border-radius: 12px; padding: 20px; margin-bottom: 20px; animation: fadeIn 0.3s ease; box-shadow: var(--shadow);">
        <div style="display:flex; justify-content:space-between; align-items:center; border-bottom: 1px solid var(--border); padding-bottom: 10px; margin-bottom: 20px;">
            <h4 style="color:var(--accent); font-size: 1.2rem; margin:0;">📂 ${level} Metinleri</h4>
            <button class="secondary-btn" onclick="toggleLevelFolder('${safeLevel}')" style="padding: 5px 10px; font-size: 0.85rem; border-color: var(--error); color: var(--error);">✕ Kapat</button>
        </div>`;

      const categories = [...new Set(textsInLevel.map((t) => t.category))];
      categories.forEach((cat) => {
        const textsInCat = textsInLevel.filter((t) => t.category === cat);

        // Varsa kategori başlığı (Örn: Günlük Yaşam)
        if (cat) {
          html += `<div style="color:var(--text-dim); margin: 0 0 10px 5px; font-weight: bold; font-size: 0.95rem;">🏷️ ${cat}</div>`;
        }

        // O seviyedeki metinleri kendi içindeki KUTUCUKLAR (grid) olarak listeliyoruz
        html += `<div class="text-grid" style="margin-bottom: 25px;">`;
        textsInCat.forEach((item) => {
          const done = typeof isLibraryCatalogTextDone === "function" && isLibraryCatalogTextDone(item.id);
          const cardClass = done ? "text-card text-card--reading-done" : "text-card";
          const tick = done ? '<span class="reading-done-badge" title="Tamamlandı olarak işaretlediniz">✓</span>' : "";
          const playLine = done ? "📖 Tekrar aç ➔" : "📖 Oku ➔";
          html += `
            <div class="${cardClass}" onclick="openSampleText('${item.id}')">
              <div class="text-card-title">${item.title}${tick}</div>
              <div class="text-card-play">${playLine}</div>
            </div>`;
        });
        html += `</div>`;
      });

      html += `</div>`; // Alt menü klasörünü kapatıyoruz
    }
  });

  html += `</div>`; // Ana grid'i kapatıyoruz
  container.innerHTML = html;
  if (typeof renderSavedReadingWorks === "function") renderSavedReadingWorks();
}
async function openSampleText(id) {
  if (!requireAuth(1)) return;
  showToastMessage("⏳ Metin yükleniyor...");
  try {
    const res = await fetch(`ornek-metinler/${id}.txt`);
    if (!res.ok)
      throw new Error(`'ornek-metinler/${id}.txt' dosyası bulunamadı.`);
    const text = await res.text();
    document.getElementById("input-text").value = text;
    currentReadingWorkMeta = {
      sourceType: "sample",
      sourceId: id,
      title: `Örnek Metin: ${id}`,
    };
    processAndRenderText();
    showToastMessage("✅ Metin başarıyla yüklendi!");
  } catch (e) {
    showToastMessage("❌ Hata: " + e.message);
  }
}

/** Okuma metni için sabit hash (vurgu anahtarı) */
function hashReadingText(text) {
  let h = 5381;
  const s = String(text || "");
  for (let i = 0; i < s.length; i++) {
    h = (h * 33) ^ s.charCodeAt(i);
  }
  return "r" + (h >>> 0).toString(16);
}

function getCurrentUserReadingState() {
  if (!currentUsername || !dbUserData[currentUsername]) return null;
  const data = dbUserData[currentUsername];
  if (!Array.isArray(data.readingWorks)) data.readingWorks = [];
  if (!data.readingProgress || typeof data.readingProgress !== "object") {
    data.readingProgress = {};
  }
  if (!data.readingCompletedIds || typeof data.readingCompletedIds !== "object") {
    data.readingCompletedIds = {};
  }
  return data;
}

/** Okuma tamamlama anahtarı (örnek metin, kayıt, URL vb.) */
function readingCompletionKey(meta, rawText) {
  const m = meta || {};
  if (m.sourceType === "saved" && m.sourceId != null && String(m.sourceId).length) {
    return `saved:${m.sourceId}`;
  }
  if (m.sourceType && m.sourceId != null && String(m.sourceId).length) {
    return `${m.sourceType}:${m.sourceId}`;
  }
  const text = String(rawText || "").trim();
  if (text) return `text:${hashReadingText(text)}`;
  return "";
}

function getReadingNoteContextKey() {
  const rawText = String(document.getElementById("input-text")?.value || "").trim();
  if (!rawText) return "";
  const k = readingCompletionKey(currentReadingWorkMeta, rawText);
  if (k) return k;
  return `text:${hashReadingText(rawText)}`;
}

function getReaderNotesStore() {
  if (!window._readerNotesStore || typeof window._readerNotesStore !== "object") {
    try {
      window._readerNotesStore = JSON.parse(localStorage.getItem("y_reader_notes_v1") || "{}");
    } catch (e) {
      window._readerNotesStore = {};
    }
  }
  return window._readerNotesStore;
}

function persistReaderNotesStore() {
  try {
    localStorage.setItem("y_reader_notes_v1", JSON.stringify(getReaderNotesStore()));
  } catch (e) {}
}

function getCurrentReaderNotes() {
  const key = getReadingNoteContextKey();
  if (!key) return [];
  const store = getReaderNotesStore();
  const arr = store[key];
  return Array.isArray(arr) ? arr : [];
}

function upsertCurrentReaderNote(note) {
  const key = getReadingNoteContextKey();
  if (!key) return false;
  const store = getReaderNotesStore();
  if (!Array.isArray(store[key])) store[key] = [];
  const idx = store[key].findIndex((n) => n && n.id === note.id);
  if (idx === -1) store[key].unshift(note);
  else store[key][idx] = note;
  persistReaderNotesStore();
  return true;
}

function deleteCurrentReaderNote(noteId) {
  const key = getReadingNoteContextKey();
  if (!key) return;
  const store = getReaderNotesStore();
  const arr = Array.isArray(store[key]) ? store[key] : [];
  store[key] = arr.filter((n) => n && n.id !== noteId);
  persistReaderNotesStore();
}

function getReaderNotebookStore() {
  if (!window._readerNotebookStore || typeof window._readerNotebookStore !== "object") {
    try {
      window._readerNotebookStore = JSON.parse(localStorage.getItem("y_reader_notebook_v1") || "{}");
    } catch (e) {
      window._readerNotebookStore = {};
    }
  }
  return window._readerNotebookStore;
}

function persistReaderNotebookStore() {
  try {
    localStorage.setItem("y_reader_notebook_v1", JSON.stringify(getReaderNotebookStore()));
  } catch (e) {}
}

function getCurrentReaderNotebook() {
  const key = getReadingNoteContextKey();
  if (!key) return { text: "", drawingDataUrl: "" };
  const store = getReaderNotebookStore();
  const row = store[key];
  if (!row || typeof row !== "object") return { text: "", drawingDataUrl: "" };
  return {
    text: String(row.text || ""),
    drawingDataUrl: String(row.drawingDataUrl || ""),
  };
}

function saveCurrentReaderNotebookPatch(patch) {
  const key = getReadingNoteContextKey();
  if (!key) return false;
  const store = getReaderNotebookStore();
  const prev = store[key] && typeof store[key] === "object" ? store[key] : {};
  store[key] = {
    ...prev,
    ...patch,
    updatedAt: Date.now(),
  };
  persistReaderNotebookStore();
  return true;
}

function getReaderInkStore() {
  if (!window._readerInkStore || typeof window._readerInkStore !== "object") {
    try {
      window._readerInkStore = JSON.parse(localStorage.getItem("y_reader_ink_v1") || "{}");
    } catch (e) {
      window._readerInkStore = {};
    }
  }
  return window._readerInkStore;
}

function persistReaderInkStore() {
  try {
    localStorage.setItem("y_reader_ink_v1", JSON.stringify(getReaderInkStore()));
  } catch (e) {}
}

function saveReaderInkSnapshot(rawText) {
  if (!readerInkCanvas) return;
  const key = hashReadingText(String(rawText || ""));
  if (!key) return;
  const store = getReaderInkStore();
  store[key] = {
    dataUrl: readerInkCanvas.toDataURL("image/png"),
    updatedAt: Date.now(),
  };
  persistReaderInkStore();
}

function loadReaderInkSnapshot(rawText) {
  const key = hashReadingText(String(rawText || ""));
  const store = getReaderInkStore();
  const row = store[key];
  return row && typeof row === "object" ? String(row.dataUrl || "") : "";
}

function applyReaderInkSnapshot(dataUrl) {
  if (!readerInkCanvas || !readerInkCtx) return;
  const w = parseInt(readerInkCanvas.style.width || "0", 10) || Math.floor(readerInkCanvas.width / (window.devicePixelRatio || 1));
  const h = parseInt(readerInkCanvas.style.height || "0", 10) || Math.floor(readerInkCanvas.height / (window.devicePixelRatio || 1));
  readerInkCtx.clearRect(0, 0, readerInkCanvas.width, readerInkCanvas.height);
  if (!dataUrl) return;
  const img = new Image();
  img.onload = function () {
    readerInkCtx.drawImage(img, 0, 0, w, h);
  };
  img.src = dataUrl;
}

function pushReaderInkHistorySnapshot() {
  if (!readerInkCanvas) return;
  const snap = readerInkCanvas.toDataURL("image/png");
  if (readerInkHistory.length && readerInkHistory[readerInkHistory.length - 1] === snap) return;
  readerInkHistory.push(snap);
  if (readerInkHistory.length > 80) readerInkHistory.shift();
  readerInkRedo.length = 0;
}

function setReaderInkUiState() {
  const toggleBtn = document.getElementById("reader-ink-toggle-btn");
  const penBtn = document.getElementById("reader-ink-pen-btn");
  const markerBtn = document.getElementById("reader-ink-marker-btn");
  const eraserBtn = document.getElementById("reader-ink-eraser-btn");
  const sizeInput = document.getElementById("reader-ink-size");
  const colorInput = document.getElementById("reader-ink-color");
  const undoBtn = document.getElementById("reader-ink-undo-btn");
  const redoBtn = document.getElementById("reader-ink-redo-btn");
  const stylusBtn = document.getElementById("reader-ink-stylus-btn");
  const collapseBtn = document.getElementById("reader-ink-collapse-btn");
  const markerAlphaInput = document.getElementById("reader-ink-marker-alpha");
  const presetRed = document.getElementById("reader-ink-preset-red");
  const presetBlue = document.getElementById("reader-ink-preset-blue");
  const presetGreen = document.getElementById("reader-ink-preset-green");
  const hint = document.getElementById("reader-ink-hint");
  const controlsWrap = document.querySelector(".reader-toolbar-right");
  if (toggleBtn) {
    toggleBtn.textContent = readerInkMode ? "✋ Okuma Modu" : "✏️ Kalem Modu";
    toggleBtn.classList.toggle("reader-completion-btn--done", readerInkMode);
  }
  if (penBtn) {
    penBtn.style.display = readerInkMode ? "inline-flex" : "none";
    penBtn.classList.toggle("reader-completion-btn--done", readerInkTool === "pen");
  }
  if (markerBtn) {
    markerBtn.style.display = readerInkMode ? "inline-flex" : "none";
    markerBtn.classList.toggle("reader-completion-btn--done", readerInkTool === "marker");
  }
  if (eraserBtn) {
    eraserBtn.style.display = readerInkMode ? "inline-flex" : "none";
    eraserBtn.classList.toggle("reader-completion-btn--done", readerInkTool === "eraser");
  }
  if (sizeInput) {
    sizeInput.style.display = readerInkMode ? "inline-flex" : "none";
    sizeInput.value = String(readerInkTool === "eraser" ? readerInkEraserSize : readerInkSize);
  }
  if (markerAlphaInput) {
    markerAlphaInput.style.display = (readerInkMode && readerInkTool === "marker") ? "inline-flex" : "none";
    markerAlphaInput.value = String(readerInkMarkerAlpha);
  }
  if (colorInput) {
    colorInput.style.display = readerInkMode ? "inline-flex" : "none";
    colorInput.value = readerInkColor;
    colorInput.disabled = readerInkTool === "eraser";
  }
  if (undoBtn) undoBtn.style.display = readerInkMode ? "inline-flex" : "none";
  if (redoBtn) redoBtn.style.display = readerInkMode ? "inline-flex" : "none";
  if (stylusBtn) {
    stylusBtn.style.display = readerInkMode ? "inline-flex" : "none";
    stylusBtn.classList.toggle("reader-completion-btn--done", !!readerInkStylusOnly);
    stylusBtn.textContent = readerInkStylusOnly ? "🖊️" : "👆";
  }
  if (collapseBtn) {
    collapseBtn.style.display = readerInkMode ? "inline-flex" : "none";
    collapseBtn.textContent = readerInkControlsCollapsed ? "⬇️" : "⬆️";
  }
  if (presetRed) {
    presetRed.style.display = readerInkMode ? "inline-flex" : "none";
    presetRed.classList.toggle("reader-completion-btn--done", readerInkColor.toLowerCase() === "#ef4444");
  }
  if (presetBlue) {
    presetBlue.style.display = readerInkMode ? "inline-flex" : "none";
    presetBlue.classList.toggle("reader-completion-btn--done", readerInkColor.toLowerCase() === "#2563eb");
  }
  if (presetGreen) {
    presetGreen.style.display = readerInkMode ? "inline-flex" : "none";
    presetGreen.classList.toggle("reader-completion-btn--done", readerInkColor.toLowerCase() === "#16a34a");
  }
  if (hint) hint.style.display = readerInkMode ? "inline" : "none";
  if (readerInkCanvas) {
    readerInkCanvas.style.pointerEvents = readerInkMode ? "auto" : "none";
    readerInkCanvas.style.cursor = readerInkMode ? (readerInkTool === "eraser" ? "cell" : "crosshair") : "default";
  }
  if (controlsWrap) {
    controlsWrap.querySelectorAll("button").forEach((el) => {
      if (el.classList && (el.classList.contains("toolbar-btn") || el.classList.contains("secondary-btn"))) {
        el.style.padding = "4px 6px";
        el.style.minWidth = "32px";
        el.style.height = "32px";
      }
    });
    controlsWrap.querySelectorAll("[data-ink-role='main']").forEach((el) => {
      el.style.display = readerInkMode ? "none" : "";
    });
    controlsWrap.querySelectorAll("[data-ink-role='tool']").forEach((el) => {
      if (el.id === "reader-ink-toggle-btn") {
        el.style.display = "";
      } else if (el.id === "reader-ink-collapse-btn") {
        el.style.display = readerInkMode ? "inline-flex" : "none";
      } else if (el.id === "reader-ink-marker-alpha") {
        el.style.display = (readerInkMode && !readerInkControlsCollapsed && readerInkTool === "marker") ? "inline-flex" : "none";
      } else if (el.id === "reader-ink-export-png-btn" || el.id === "reader-ink-export-pdf-btn") {
        el.style.display = readerInkMode ? "inline-flex" : "none";
      } else if (readerInkControlsCollapsed) {
        el.style.display = "none";
      } else {
        el.style.display = readerInkMode ? "inline-flex" : "none";
      }
    });
  }
}

function setupReaderInkCanvas(rawText) {
  const host = document.getElementById("reader-content-wrap");
  const canvas = document.getElementById("reader-ink-canvas");
  if (!host || !canvas) return;
  const ratio = Math.max(1, window.devicePixelRatio || 1);
  const w = Math.max(320, Math.ceil(host.clientWidth || 320));
  const h = Math.max(220, Math.ceil(host.scrollHeight || 220));
  canvas.width = Math.floor(w * ratio);
  canvas.height = Math.floor(h * ratio);
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  canvas.style.position = "absolute";
  canvas.style.left = "0";
  canvas.style.top = "0";
  canvas.style.zIndex = "8";
  canvas.style.background = "transparent";
  canvas.style.touchAction = "none";
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.lineWidth = readerInkSize;
  ctx.strokeStyle = readerInkColor;
  const dataUrl = loadReaderInkSnapshot(rawText);
  if (dataUrl) {
    const img = new Image();
    img.onload = function () { ctx.drawImage(img, 0, 0, w, h); };
    img.src = dataUrl;
  }
  readerInkCtx = ctx;
  readerInkCanvas = canvas;
  readerInkRawTextKey = String(rawText || "");
  readerInkHistory = [];
  readerInkRedo = [];
  pushReaderInkHistorySnapshot();

  const getPos = (e) => {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  canvas.onpointerdown = function (e) {
    if (!readerInkMode) return;
    if (readerInkStylusOnly && e.pointerType !== "pen") return;
    readerInkPointerDown = true;
    readerInkLastPoint = getPos(e);
    pushReaderInkHistorySnapshot();
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    e.preventDefault();
  };
  canvas.onpointermove = function (e) {
    if (!readerInkMode || !readerInkPointerDown || !readerInkCtx) return;
    if (readerInkStylusOnly && e.pointerType !== "pen") return;
    const p = getPos(e);
    readerInkCtx.beginPath();
    readerInkCtx.globalCompositeOperation = readerInkTool === "eraser" ? "destination-out" : "source-over";
    readerInkCtx.strokeStyle = readerInkColor;
    if (readerInkTool === "marker") {
      readerInkCtx.globalAlpha = readerInkMarkerAlpha;
      readerInkCtx.lineWidth = Math.max(8, readerInkSize * 3.2);
    } else {
      readerInkCtx.globalAlpha = 1;
      readerInkCtx.lineWidth = readerInkTool === "eraser" ? readerInkEraserSize : readerInkSize;
    }
    readerInkCtx.moveTo(readerInkLastPoint.x, readerInkLastPoint.y);
    readerInkCtx.lineTo(p.x, p.y);
    readerInkCtx.stroke();
    readerInkCtx.globalAlpha = 1;
    readerInkLastPoint = p;
    e.preventDefault();
  };
  const endDraw = function (e) {
    if (!readerInkMode) return;
    if (readerInkPointerDown) {
      pushReaderInkHistorySnapshot();
      saveReaderInkSnapshot(readerInkRawTextKey);
    }
    readerInkPointerDown = false;
    readerInkLastPoint = null;
    try { canvas.releasePointerCapture(e.pointerId); } catch (err) {}
  };
  canvas.onpointerup = endDraw;
  canvas.onpointercancel = endDraw;
  setReaderInkUiState();
}

window.toggleReaderInkMode = function () {
  readerInkMode = !readerInkMode;
  if (!readerInkMode) readerInkControlsCollapsed = false;
  setReaderInkUiState();
  if (readerInkMode) showToastMessage("✏️ Kalem modu açık.");
  else showToastMessage("📖 Okuma modu açık.");
};

window.toggleReaderInkControlsCollapsed = function () {
  readerInkControlsCollapsed = !readerInkControlsCollapsed;
  setReaderInkUiState();
};

window.setReaderInkTool = function (tool) {
  if (tool === "eraser" || tool === "marker") readerInkTool = tool;
  else readerInkTool = "pen";
  setReaderInkUiState();
};

window.setReaderInkColor = function (color) {
  readerInkColor = String(color || "#ef4444");
  localStorage.setItem("y_reader_ink_color", readerInkColor);
  setReaderInkUiState();
};

window.setReaderInkPresetColor = function (color) {
  window.setReaderInkColor(color);
  const colorInput = document.getElementById("reader-ink-color");
  if (colorInput) colorInput.value = readerInkColor;
};

window.setReaderInkSize = function (sizeVal) {
  const n = Number(sizeVal || 2.2);
  if (!Number.isFinite(n)) return;
  if (readerInkTool === "eraser") {
    readerInkEraserSize = Math.max(6, Math.min(48, n));
    localStorage.setItem("y_reader_ink_eraser_size", String(readerInkEraserSize));
  } else {
    readerInkSize = Math.max(1, Math.min(18, n));
    localStorage.setItem("y_reader_ink_size", String(readerInkSize));
  }
  setReaderInkUiState();
};

window.setReaderInkMarkerAlpha = function (alphaVal) {
  const n = Number(alphaVal);
  if (!Number.isFinite(n)) return;
  readerInkMarkerAlpha = Math.max(0.05, Math.min(0.45, n));
  localStorage.setItem("y_reader_ink_marker_alpha", String(readerInkMarkerAlpha));
  setReaderInkUiState();
};

window.toggleReaderInkStylusOnly = function () {
  readerInkStylusOnly = !readerInkStylusOnly;
  localStorage.setItem("y_reader_ink_stylus_only", readerInkStylusOnly ? "1" : "0");
  setReaderInkUiState();
};

window.undoReaderInk = function () {
  if (!readerInkCanvas || readerInkHistory.length < 2) return;
  const current = readerInkHistory.pop();
  if (current) readerInkRedo.push(current);
  const prev = readerInkHistory[readerInkHistory.length - 1] || "";
  applyReaderInkSnapshot(prev);
  saveReaderInkSnapshot(readerInkRawTextKey);
};

window.redoReaderInk = function () {
  if (!readerInkCanvas || !readerInkRedo.length) return;
  const next = readerInkRedo.pop();
  if (!next) return;
  applyReaderInkSnapshot(next);
  readerInkHistory.push(next);
  saveReaderInkSnapshot(readerInkRawTextKey);
};

window.clearReaderInk = function () {
  if (!readerInkCanvas || !readerInkCtx) return;
  pushReaderInkHistorySnapshot();
  readerInkCtx.clearRect(0, 0, readerInkCanvas.width, readerInkCanvas.height);
  pushReaderInkHistorySnapshot();
  saveReaderInkSnapshot(readerInkRawTextKey);
  showToastMessage("🧽 Ekran notları temizlendi.");
};

function captureReaderContentCanvas() {
  const readerRoot = document.getElementById("reader-content-wrap");
  if (!readerRoot) return Promise.reject(new Error("no-content"));
  if (readerInkPointerDown) {
    // Cizim devam ederken export alinirsa son stroke da gorunsun.
    try { saveReaderInkSnapshot(readerInkRawTextKey); } catch (e) {}
  }
  const w = Math.max(320, Math.ceil(readerRoot.clientWidth || 320));
  const h = Math.max(240, Math.ceil(readerRoot.scrollHeight || 240));
  const pad = 28;
  const scale = 2;
  const clone = readerRoot.cloneNode(true);
  clone.setAttribute("xmlns", "http://www.w3.org/1999/xhtml");
  clone.style.width = w + "px";
  clone.style.height = h + "px";
  clone.style.background = getComputedStyle(readerRoot).backgroundColor || "#ffffff";

  const inlineStylesRecursively = function (src, dst) {
    if (!src || !dst || src.nodeType !== 1 || dst.nodeType !== 1) return;
    try {
      const cs = window.getComputedStyle(src);
      const keep = [
        "display","position","left","top","right","bottom","width","height","min-width","min-height","max-width","max-height",
        "margin","margin-top","margin-right","margin-bottom","margin-left",
        "padding","padding-top","padding-right","padding-bottom","padding-left",
        "border","border-top","border-right","border-bottom","border-left","border-radius",
        "background","background-color","background-image","background-size","background-position",
        "box-shadow","opacity","z-index","overflow","overflow-x","overflow-y",
        "font","font-size","font-family","font-weight","font-style","line-height","letter-spacing",
        "color","text-align","text-decoration","white-space","word-break","word-wrap",
        "transform","transform-origin","vertical-align"
      ];
      let cssText = "";
      keep.forEach((k) => {
        const v = cs.getPropertyValue(k);
        if (v) cssText += `${k}:${v};`;
      });
      dst.setAttribute("style", (dst.getAttribute("style") || "") + ";" + cssText);
    } catch (e) {}
    const srcChildren = src.children || [];
    const dstChildren = dst.children || [];
    const n = Math.min(srcChildren.length, dstChildren.length);
    for (let i = 0; i < n; i++) inlineStylesRecursively(srcChildren[i], dstChildren[i]);
  };
  inlineStylesRecursively(readerRoot, clone);

  const originalCanvases = Array.from(readerRoot.querySelectorAll("canvas"));
  const clonedCanvases = Array.from(clone.querySelectorAll("canvas"));
  clonedCanvases.forEach((cv, idx) => {
    try {
      const srcCanvas = originalCanvases[idx];
      const url = srcCanvas ? srcCanvas.toDataURL("image/png") : "";
      if (!url) return;
      const imgEl = document.createElement("img");
      imgEl.src = url;
      const srcStyle = srcCanvas ? window.getComputedStyle(srcCanvas) : window.getComputedStyle(cv);
      imgEl.style.width = srcStyle.width || cv.style.width || cv.width + "px";
      imgEl.style.height = srcStyle.height || cv.style.height || cv.height + "px";
      imgEl.style.position = srcStyle.position || cv.style.position || "absolute";
      imgEl.style.left = srcStyle.left || cv.style.left || "0";
      imgEl.style.top = srcStyle.top || cv.style.top || "0";
      imgEl.style.zIndex = srcStyle.zIndex || cv.style.zIndex || "8";
      cv.replaceWith(imgEl);
    } catch (e) {}
  });

  const xhtml = new XMLSerializer().serializeToString(clone);
  const svgW = w + pad * 2;
  const svgH = h + pad * 2;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${svgW * scale}" height="${svgH * scale}" viewBox="0 0 ${svgW} ${svgH}"><rect x="0" y="0" width="${svgW}" height="${svgH}" fill="#ffffff"/><foreignObject x="${pad}" y="${pad}" width="${w}" height="${h}">${xhtml}</foreignObject></svg>`;
  const data = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = function () {
      const c = document.createElement("canvas");
      c.width = Math.floor(svgW * scale);
      c.height = Math.floor(svgH * scale);
      const x = c.getContext("2d");
      if (!x) return reject(new Error("no-ctx"));
      x.fillStyle = "#ffffff";
      x.fillRect(0, 0, c.width, c.height);
      x.drawImage(img, 0, 0, c.width, c.height);
      resolve(c);
    };
    img.onerror = function () { reject(new Error("img-load")); };
    img.src = data;
  });
}

window.exportReaderInkImage = function (format) {
  const mime = format === "jpeg" ? "image/jpeg" : "image/png";
  const quality = format === "jpeg" ? 0.92 : 1;
  captureReaderContentCanvas()
    .then(function (c) {
      const out = c.toDataURL(mime, quality);
      const a = document.createElement("a");
      a.href = out;
      a.download = `okuma-notlari-${Date.now()}.${format === "jpeg" ? "jpg" : "png"}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      showToastMessage(format === "jpeg" ? "🖼️ JPEG dışa aktarıldı." : "🖼️ PNG dışa aktarıldı.");
    })
    .catch(function () {
      showToastMessage("Dışa aktarma başarısız. Lütfen tekrar deneyin.");
    });
};

window.exportReaderInkPdf = function () {
  captureReaderContentCanvas()
    .then(function (c) {
      const out = c.toDataURL("image/png");
      const win = window.open("", "_blank");
      if (!win) {
        showToastMessage("Popup engellendi. Tarayıcı izinlerini kontrol edin.");
        return;
      }
      win.document.write(`<html><head><title>Okuma Notları PDF</title></head><body style="margin:0; background:#fff;"><img src="${out}" style="width:100%; height:auto; display:block;"></body></html>`);
      win.document.close();
      setTimeout(function () { win.print(); }, 400);
    })
    .catch(function () {
      showToastMessage("PDF hazırlığı başarısız.");
    });
};

window.toggleReaderNotesPanel = function () {
  readerNotesPanelOpen = !readerNotesPanelOpen;
  const panel = document.getElementById("reader-notes-panel");
  if (panel) panel.style.display = readerNotesPanelOpen ? "block" : "none";
  if (readerNotesPanelOpen) window.renderReaderNotesPanel();
};

window.renderReaderNotesPanel = function () {
  const panel = document.getElementById("reader-notes-panel");
  if (!panel) return;
  const notes = getCurrentReaderNotes();
  const listHtml = notes.length
    ? notes.map((n, idx) => {
        const quote = String(n.quote || "").replace(/</g, "&lt;").replace(/>/g, "&gt;");
        const body = String(n.note || "").replace(/</g, "&lt;").replace(/>/g, "&gt;");
        const dt = new Date(Number(n.updatedAt || n.createdAt || Date.now())).toLocaleString("tr-TR");
        return `<div style="border:1px solid var(--border); border-radius:8px; padding:10px; margin-bottom:8px; background:var(--surface);">
          ${quote ? `<div style="font-size:0.85rem; color:var(--accent2); margin-bottom:6px;">“${quote}”</div>` : ""}
          <div style="white-space:pre-wrap; color:var(--text); line-height:1.5;">${body}</div>
          <div style="display:flex; justify-content:space-between; align-items:center; margin-top:8px;">
            <small style="color:var(--text-dim);">${dt}</small>
            <button class="secondary-btn" style="padding:5px 8px; font-size:0.78rem; border-color:var(--error); color:var(--error);" onclick="deleteReaderNoteByIndex(${idx})">Sil</button>
          </div>
        </div>`;
      }).join("")
    : `<div style="color:var(--text-dim); font-size:0.9rem;">Henüz not yok. Metinden seçim yapıp not düşebilirsiniz.</div>`;
  const selectedText = (window.lastReaderSelectionMeta && window.lastReaderSelectionMeta.text) ? window.lastReaderSelectionMeta.text : "";
  panel.innerHTML = `
    <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:8px;">
      <button class="toolbar-btn" onclick="saveReaderNoteFromComposer()" title="Aşağıdaki notu kaydet">💾 Notu Kaydet</button>
      <button class="toolbar-btn" onclick="prefillReaderNoteFromSelection()" title="Seçili metni alıntıya taşı">✍️ Seçimi Ekle</button>
      <button class="toolbar-btn" onclick="clearReaderNoteComposer()" title="Not alanını temizle">🧹 Temizle</button>
    </div>
    <input id="reader-note-quote" class="auth-input" style="margin-bottom:8px; padding:10px;" placeholder="Alıntı (opsiyonel)" value="${String(selectedText).replace(/"/g, "&quot;")}">
    <textarea id="reader-note-body" class="auth-input" style="min-height:100px; padding:10px; margin-bottom:10px; resize:vertical;" placeholder="Bu kelime/cümle hakkında notunuz..."></textarea>
    <div style="max-height:260px; overflow:auto; padding-right:4px;">${listHtml}</div>
  `;
};

window.prefillReaderNoteFromSelection = function () {
  const quoteInput = document.getElementById("reader-note-quote");
  if (!quoteInput) return;
  const txt = (window.lastReaderSelectionMeta && window.lastReaderSelectionMeta.text) || String(window.getSelection?.() || "").trim();
  if (!txt) {
    showToastMessage("Önce metinden bir kelime/cümle seçin.");
    return;
  }
  quoteInput.value = txt;
};

window.clearReaderNoteComposer = function () {
  const quoteInput = document.getElementById("reader-note-quote");
  const bodyInput = document.getElementById("reader-note-body");
  if (quoteInput) quoteInput.value = "";
  if (bodyInput) bodyInput.value = "";
};

window.saveReaderNoteFromComposer = function () {
  const quoteInput = document.getElementById("reader-note-quote");
  const bodyInput = document.getElementById("reader-note-body");
  const quote = String(quoteInput?.value || "").trim();
  const note = String(bodyInput?.value || "").trim();
  if (!quote && !note) {
    showToastMessage("Not için metin yazın.");
    return;
  }
  const now = Date.now();
  const payload = {
    id: `rn_${now}_${Math.random().toString(36).slice(2, 7)}`,
    quote,
    note,
    createdAt: now,
    updatedAt: now,
  };
  if (!upsertCurrentReaderNote(payload)) {
    showToastMessage("Önce bir metin yükleyin.");
    return;
  }
  if (bodyInput) bodyInput.value = "";
  showToastMessage("📝 Not kaydedildi (bu cihazda).");
  window.renderReaderNotesPanel();
};

window.deleteReaderNoteByIndex = function (idx) {
  const notes = getCurrentReaderNotes();
  if (!Array.isArray(notes) || idx < 0 || idx >= notes.length) return;
  const note = notes[idx];
  if (!note || !note.id) return;
  deleteCurrentReaderNote(note.id);
  window.renderReaderNotesPanel();
};

window.toggleReaderNotebookPanel = function () {
  readerNotebookPanelOpen = !readerNotebookPanelOpen;
  const panel = document.getElementById("reader-notebook-panel");
  if (!panel) return;
  panel.style.display = readerNotebookPanelOpen ? "block" : "none";
  if (readerNotebookPanelOpen && typeof window.renderReaderNotebookPanel === "function") {
    window.renderReaderNotebookPanel();
  }
};

window.renderReaderNotebookPanel = function () {
  const panel = document.getElementById("reader-notebook-panel");
  if (!panel) return;
  const data = getCurrentReaderNotebook();
  panel.innerHTML = `
    <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:8px;">
      <button class="toolbar-btn" onclick="saveReaderNotebookText()" title="Defter yazısını kaydet">💾 Defteri Kaydet</button>
      <button class="toolbar-btn" onclick="clearReaderNotebookText()" title="Yazı alanını temizle">🧹 Metni Temizle</button>
      <button class="toolbar-btn" onclick="clearReaderNotebookDrawing()" title="Çizimi temizle">🧽 Çizimi Sil</button>
      <small style="color:var(--text-dim); align-self:center;">Bu defter bu cihazda saklanır.</small>
    </div>
    <textarea id="reader-notebook-text" class="auth-input" style="min-height:180px; padding:10px; margin-bottom:10px; resize:vertical;" placeholder="Buraya serbest not alabilirsiniz...">${String(data.text || "").replace(/</g, "&lt;").replace(/>/g, "&gt;")}</textarea>
    <div style="border:1px dashed var(--border); border-radius:10px; padding:8px; background:var(--surface);">
      <canvas id="reader-notebook-canvas" style="display:block; width:100%; height:260px; border-radius:8px; background:#fff; touch-action:none;"></canvas>
    </div>
  `;
  if (typeof window.initReaderNotebookCanvas === "function") {
    window.initReaderNotebookCanvas(data.drawingDataUrl || "");
  }
};

window.saveReaderNotebookText = function () {
  const ta = document.getElementById("reader-notebook-text");
  if (!ta) return;
  const ok = saveCurrentReaderNotebookPatch({ text: String(ta.value || "") });
  if (!ok) {
    showToastMessage("Önce bir metin yükleyin.");
    return;
  }
  showToastMessage("📓 Defter kaydedildi.");
};

window.clearReaderNotebookText = function () {
  const ta = document.getElementById("reader-notebook-text");
  if (ta) ta.value = "";
  const ok = saveCurrentReaderNotebookPatch({ text: "" });
  if (ok) showToastMessage("Defter metni temizlendi.");
};

window.clearReaderNotebookDrawing = function () {
  const c = document.getElementById("reader-notebook-canvas");
  if (!c) return;
  const ctx = c.getContext("2d");
  if (!ctx) return;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, c.width, c.height);
  saveCurrentReaderNotebookPatch({ drawingDataUrl: c.toDataURL("image/png") });
  showToastMessage("Defter çizimi temizlendi.");
};

window.initReaderNotebookCanvas = function (drawingDataUrl) {
  const canvas = document.getElementById("reader-notebook-canvas");
  if (!canvas) return;
  const ratio = Math.max(1, window.devicePixelRatio || 1);
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(320, Math.floor(rect.width || 320));
  const h = Math.max(220, Math.floor(rect.height || 260));
  canvas.width = Math.floor(w * ratio);
  canvas.height = Math.floor(h * ratio);
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.scale(ratio, ratio);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = "#1f2937";
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, w, h);

  if (drawingDataUrl) {
    const img = new Image();
    img.onload = function () { ctx.drawImage(img, 0, 0, w, h); };
    img.src = drawingDataUrl;
  }

  let drawing = false;
  let lx = 0;
  let ly = 0;
  function getPos(e) {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  function down(e) {
    drawing = true;
    const p = getPos(e);
    lx = p.x;
    ly = p.y;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
  }
  function move(e) {
    if (!drawing) return;
    const p = getPos(e);
    ctx.beginPath();
    ctx.moveTo(lx, ly);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    lx = p.x;
    ly = p.y;
  }
  function up(e) {
    if (!drawing) return;
    drawing = false;
    saveCurrentReaderNotebookPatch({ drawingDataUrl: canvas.toDataURL("image/png") });
    try { canvas.releasePointerCapture(e.pointerId); } catch (err) {}
  }
  canvas.onpointerdown = down;
  canvas.onpointermove = move;
  canvas.onpointerup = up;
  canvas.onpointercancel = up;
};

function isReadingCompletionKeyDone(key) {
  if (!key) return false;
  const state = getCurrentUserReadingState();
  if (!state || !state.readingCompletedIds || typeof state.readingCompletedIds !== "object") return false;
  return Number(state.readingCompletedIds[key] || 0) > 0;
}

/** Katalog metni: doğrudan sample:id veya bu metinden kaydedilmiş çalışmada saved:rw tamamlandıysa */
function isLibraryCatalogTextDone(itemId) {
  if (!itemId || !getCurrentUserReadingState()) return false;
  if (isReadingCompletionKeyDone(`sample:${itemId}`)) return true;
  const state = getCurrentUserReadingState();
  const works = state.readingWorks;
  if (!Array.isArray(works)) return false;
  return works.some((w) => {
    if (!w || w.sourceType !== "sample" || w.sourceId !== itemId) return false;
    return isReadingCompletionKeyDone(`saved:${w.id}`);
  });
}

function setReadingCompletionDone(key, done) {
  if (!key) return false;
  const state = getCurrentUserReadingState();
  if (!state) return false;
  if (!state.readingCompletedIds || typeof state.readingCompletedIds !== "object") {
    state.readingCompletedIds = {};
  }
  if (done) state.readingCompletedIds[key] = Date.now();
  else delete state.readingCompletedIds[key];
  let chain = Promise.resolve();
  if (typeof syncCloudData === "function") chain = Promise.resolve(syncCloudData());
  else if (typeof saveDb === "function") chain = Promise.resolve(saveDb());
  chain.catch(function (err) {
    console.error("Firestore okuma tamamlama / userdata", err);
    if (typeof showToastMessage === "function") {
      showToastMessage(
        "Tamamlama bu cihazda kaydedildi; buluta yazılamadı. İnternetinizi kontrol edip bir kez daha “Bitirdim”e basın.",
      );
    }
  });
  return true;
}

/** Firestore userdata güncellenince okuma tamamlama arayüzünü (buton yeşili, kütüphane tikleri) senkronlar */
window.refreshReadingCompletionUI = function () {
  try {
    if (typeof renderTextLibrary === "function") renderTextLibrary();
  } catch (e) {}
  if (typeof renderSavedReadingWorks === "function") renderSavedReadingWorks();
  const rawText = String(document.getElementById("input-text")?.value || "").trim();
  const markBtn = document.getElementById("reader-completion-mark-btn");
  const clearBtn = document.getElementById("reader-completion-clear-btn");
  if ((!markBtn && !clearBtn) || !rawText) return;
  const key = readingCompletionKey(currentReadingWorkMeta, rawText);
  const done = !!(key && isReadingCompletionKeyDone(key));
  if (markBtn) {
    markBtn.classList.toggle("reader-completion-btn--done", done);
    markBtn.textContent = done ? "✓ Tamamlandı" : "✅ Bitirdim";
    markBtn.title = done
      ? "Bu metin zaten tamamlandı."
      : "Bitirdiğiniz metni işaretleyin; okuma listesinde tik görünür (tüm cihazlarda)";
  }
  if (clearBtn) {
    clearBtn.disabled = !done;
    clearBtn.title = done
      ? "Tamamlandı işaretini kaldır"
      : "Önce metni Bitirdim ile işaretleyin";
  }
};

function getCurrentReadingCompletionContext() {
  if (!currentUser || !currentUsername) {
    if (typeof showAuthModal === "function") showAuthModal(true);
    showToastMessage("Bu işlemi kaydetmek için giriş yapın.");
    return null;
  }
  const rawText = String(document.getElementById("input-text")?.value || "").trim();
  if (!rawText) {
    showToastMessage("Önce bir metin yükleyin.");
    return null;
  }
  const key = readingCompletionKey(currentReadingWorkMeta, rawText);
  if (!key) {
    showToastMessage("Bu metin için tamamlama anahtarı oluşturulamadı.");
    return null;
  }
  return { key: key };
}

window.markCurrentReadingCompleted = function () {
  const ctx = getCurrentReadingCompletionContext();
  if (!ctx) return;
  if (isReadingCompletionKeyDone(ctx.key)) {
    showToastMessage("Bu metin zaten tamamlandı.");
    if (typeof window.refreshReadingCompletionUI === "function") window.refreshReadingCompletionUI();
    return;
  }
  setReadingCompletionDone(ctx.key, true);
  if (typeof window.refreshReadingCompletionUI === "function") window.refreshReadingCompletionUI();
  showToastMessage("✅ Metin tamamlandı olarak işaretlendi.");
};

window.clearCurrentReadingCompleted = function () {
  const ctx = getCurrentReadingCompletionContext();
  if (!ctx) return;
  if (!isReadingCompletionKeyDone(ctx.key)) {
    showToastMessage("Bu metin zaten işaretli değil.");
    if (typeof window.refreshReadingCompletionUI === "function") window.refreshReadingCompletionUI();
    return;
  }
  setReadingCompletionDone(ctx.key, false);
  if (typeof window.refreshReadingCompletionUI === "function") window.refreshReadingCompletionUI();
  showToastMessage("Tamamlama işareti kaldırıldı.");
};

function getCurrentReaderTokenCount() {
  if (!Array.isArray(allWordSpans)) return 0;
  return allWordSpans.length;
}

function getCurrentReaderHighlightedCount() {
  if (!Array.isArray(allWordSpans)) return 0;
  return allWordSpans.filter((el) => el.classList.contains("highlighted")).length;
}

function updateReadingProgressForText(rawText) {
  const state = getCurrentUserReadingState();
  if (!state || !rawText) return;
  const key = hashReadingText(rawText);
  const totalWords = getCurrentReaderTokenCount();
  const highlightedWords = getCurrentReaderHighlightedCount();
  const percent = totalWords > 0 ? Math.round((highlightedWords / totalWords) * 100) : 0;
  const meta = currentReadingWorkMeta || {};
  state.readingProgress[key] = {
    textKey: key,
    title: meta.title || `Çalışma ${new Date().toLocaleDateString("tr-TR")}`,
    sourceType: meta.sourceType || "custom",
    sourceId: meta.sourceId || null,
    updatedAt: Date.now(),
    totalWords: totalWords,
    highlightedWords: highlightedWords,
    percent: percent,
  };
  if (typeof syncCloudData === "function") syncCloudData();
}

function getReadingHighlightStore() {
  if (
    typeof currentUsername !== "undefined" &&
    currentUsername &&
    typeof dbUserData !== "undefined" &&
    dbUserData[currentUsername]
  ) {
    if (!dbUserData[currentUsername].readingHighlights) {
      dbUserData[currentUsername].readingHighlights = {};
    }
    dbUserData[currentUsername].readingHighlights = normalizeReadingHighlightStore(
      dbUserData[currentUsername].readingHighlights,
    );
    return dbUserData[currentUsername].readingHighlights;
  }
  if (
    typeof window._localReadingHighlights !== "object" ||
    !window._localReadingHighlights
  ) {
    try {
      window._localReadingHighlights = JSON.parse(
        localStorage.getItem("y_reading_highlights") || "{}",
      );
    } catch (e) {
      window._localReadingHighlights = {};
    }
  }
  return window._localReadingHighlights;
}

function persistReadingHighlightStore() {
  if (
    typeof currentUsername !== "undefined" &&
    currentUsername &&
    typeof dbUserData !== "undefined" &&
    dbUserData[currentUsername]
  ) {
    if (typeof syncCloudData === "function") syncCloudData();
    else if (typeof saveDb === "function") saveDb();
  } else {
    try {
      localStorage.setItem(
        "y_reading_highlights",
        JSON.stringify(window._localReadingHighlights || {}),
      );
    } catch (e) {}
  }
}

function getHighlightRangesForText(rawText) {
  const store = getReadingHighlightStore();
  const list = store[hashReadingText(rawText)];
  if (!Array.isArray(list)) return [];
  return list.map(normalizeReadingHighlightEntry).filter(Boolean);
}

function updateReadingHighlightRange(rawText, start, end, highlighted) {
  const store = getReadingHighlightStore();
  const key = hashReadingText(rawText);
  if (!store[key]) store[key] = [];
  const ranges = store[key];
  const idx = ranges.findIndex((r) => {
    const n = normalizeReadingHighlightEntry(r);
    return n && n.s === start && n.e === end;
  });
  if (highlighted) {
    if (idx === -1) ranges.push({ s: start, e: end });
  } else if (idx !== -1) {
    ranges.splice(idx, 1);
  }
  persistReadingHighlightStore();
  updateReadingProgressForText(rawText);
}

function applySavedHighlightsToReader(rawText) {
  const ranges = getHighlightRangesForText(rawText);
  if (!ranges.length || typeof allWordSpans === "undefined" || !allWordSpans) {
    return;
  }
  const want = new Set(ranges.map((r) => r.s + ":" + r.e));
  allWordSpans.forEach((span) => {
    const ds = span.getAttribute("data-start");
    const de = span.getAttribute("data-end");
    if (ds == null || de == null) return;
    const a = parseInt(ds, 10);
    const b = parseInt(de, 10);
    if (want.has(a + ":" + b)) span.classList.add("highlighted");
  });
}

/** Buluttan yeni highlight geldiğinde açık okuma metnindeki vurguları yeniden uygular */
window.refreshCurrentReadingHighlightsUI = function () {
  const text = String(document.getElementById("input-text")?.value || "").trim();
  if (!text || !Array.isArray(allWordSpans) || !allWordSpans.length) return;
  allWordSpans.forEach((span) => span.classList.remove("highlighted"));
  applySavedHighlightsToReader(text);
};

/**
 * Kelime vurgusu (modal) — data-start/data-end ile kalıcı kayıt
 */
window.syncReadingHighlightToStorage = function (isHighlighted) {
  const el =
    typeof activeTokenElement !== "undefined" ? activeTokenElement : null;
  if (!el || !el.classList || !el.classList.contains("tok")) return;
  const ds = el.getAttribute("data-start");
  const de = el.getAttribute("data-end");
  if (ds == null || de == null) return;
  const start = parseInt(ds, 10);
  const end = parseInt(de, 10);
  if (Number.isNaN(start) || Number.isNaN(end)) return;
  const input = document.getElementById("input-text");
  const rawText = input ? input.value : "";
  if (!rawText) return;
  updateReadingHighlightRange(rawText, start, end, !!isHighlighted);
};

window.syncReadingHighlightToStorageForElement = function (el, isHighlighted) {
  if (!el || !el.classList || !el.classList.contains("tok")) return;
  const ds = el.getAttribute("data-start");
  const de = el.getAttribute("data-end");
  if (ds == null || de == null) return;
  const start = parseInt(ds, 10);
  const end = parseInt(de, 10);
  if (Number.isNaN(start) || Number.isNaN(end)) return;
  const input = document.getElementById("input-text");
  const rawText = input ? input.value : "";
  if (!rawText) return;
  updateReadingHighlightRange(rawText, start, end, !!isHighlighted);
};

function normalizeGrammarSearchText(text) {
  return String(text || "")
    .toLocaleLowerCase("tr-TR")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\u0370-\u03ff\s]/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function buildLessonScore(lesson, queryTerms) {
  if (!lesson || !Array.isArray(queryTerms) || !queryTerms.length) return 0;
  const title = normalizeGrammarSearchText(lesson.title || "");
  const category = normalizeGrammarSearchText(lesson.category || "");
  const content = normalizeGrammarSearchText(String(lesson.content || "").replace(/<[^>]*>/g, " "));
  let score = 0;
  queryTerms.forEach((term) => {
    if (!term || term.length < 2) return;
    if (title.includes(term)) score += 8;
    if (category.includes(term)) score += 5;
    if (content.includes(term)) score += 2;
  });
  return score;
}

function detectGrammarTopicHeuristic(text) {
  const src = String(text || "");
  const lower = src.toLocaleLowerCase("el-GR");
  const rules = [
    { key: "μέλλοντας θα", score: (lower.match(/\bθα\b/g) || []).length * 3 },
    { key: "υποτακτική να", score: (lower.match(/\bνα\b/g) || []).length * 3 },
    { key: "παρατατικός", score: (lower.match(/\b(ήταν|ήμουν|ήσουν|ήμασταν|ήσασταν)\b/g) || []).length * 2 },
    { key: "άρθρα", score: (lower.match(/\b(ο|η|το|οι|τα|τον|την|τους|τις)\b/g) || []).length },
    { key: "προθέσεις", score: (lower.match(/\b(σε|με|για|από|προς|χωρίς)\b/g) || []).length },
  ];
  rules.sort((a, b) => b.score - a.score);
  const top = rules[0];
  if (!top || top.score <= 0) return { query: "γραμματική", reason: "Γενική αντιστοίχιση γραμματικής" };
  return { query: top.key, reason: `Ανίχνευση κανόνα: ${top.key}` };
}

window.findBestLessonMatch = function (query) {
  const lessons = Array.isArray(window.GLOBAL_LESSONS) ? window.GLOBAL_LESSONS : [];
  if (!lessons.length) return null;
  const terms = normalizeGrammarSearchText(query)
    .split(" ")
    .filter((t) => t.length >= 2);
  if (!terms.length) return null;
  let best = null;
  let bestScore = -1;
  lessons.forEach((lesson) => {
    const s = buildLessonScore(lesson, terms);
    if (s > bestScore) {
      best = lesson;
      bestScore = s;
    }
  });
  return bestScore > 0 ? best : null;
};

window.runGrammarTopicAnalysis = async function (text) {
  const rawText = String(text || "").trim();
  if (!rawText) return detectGrammarTopicHeuristic(rawText);

  const apiKey = (localStorage.getItem("gemini_api_key") || "").trim();
  if (!apiKey) return detectGrammarTopicHeuristic(rawText);

  try {
    const prompt = `
Βρες τα κυρίαρχα γραμματικά θέματα του παρακάτω ελληνικού κειμένου.
Επέστρεψε ΜΟΝΟ έγκυρο JSON:
{
  "primaryTopicGreek": "σύντομο όνομα θέματος στα ελληνικά",
  "searchQueryGreek": "σύντομο ερώτημα αναζήτησης στα ελληνικά",
  "reasonTurkish": "tek cümle Türkçe açıklama"
}
Κανόνες:
- Τα πεδία primaryTopicGreek ve searchQueryGreek ΠΡΕΠΕΙ να είναι ελληνικά (όχι τουρκικά/αγγλικά).
- searchQueryGreek en fazla 2-4 kelime olsun.

Κείμενο:
${rawText.slice(0, 7000)}
`;
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
      }),
    });
    const data = await res.json();
    const outputText = (((data || {}).candidates || [])[0] || {}).content?.parts?.[0]?.text || "";
    const clean = String(outputText).replace(/```json/gi, "").replace(/```/g, "").trim();
    const parsed = JSON.parse(clean);
    const q = String(parsed.searchQueryGreek || parsed.primaryTopicGreek || "").trim();
    if (!q) return detectGrammarTopicHeuristic(rawText);
    return {
      query: q,
      reason: String(parsed.reasonTurkish || parsed.primaryTopicGreek || "AI analiz sonucu"),
    };
  } catch (e) {
    console.error("runGrammarTopicAnalysis", e);
    return detectGrammarTopicHeuristic(rawText);
  }
};

window.goToGrammarForCurrentReadingText = async function () {
  const rawText = String(document.getElementById("input-text")?.value || "").trim();
  if (!rawText) {
    showToastMessage("Önce okuma metni yükleyin.");
    return;
  }

  const btn = document.querySelector('.reader-toolbar-right .toolbar-btn[onclick*="goToGrammarForCurrentReadingText"]');
  if (btn) {
    btn.disabled = true;
    btn.textContent = "🧠 Analiz...";
  }

  try {
    const analysis = await window.runGrammarTopicAnalysis(rawText);
    const query = String((analysis && analysis.query) || "").trim() || "gramer";
    const matchedLesson = (typeof window.findBestLessonMatch === "function")
      ? window.findBestLessonMatch(query)
      : null;

    if (typeof switchMainTab === "function") switchMainTab("lessons");
    const searchInput = document.getElementById("lesson-search-input");
    if (searchInput) searchInput.value = query;
    if (typeof window.renderLessonLibrary === "function") window.renderLessonLibrary(query);

    if (matchedLesson && typeof window.openLesson === "function") {
      window.openLesson(matchedLesson.id);
      showToastMessage(`🧭 ${analysis.reason || "Gramer konusu bulundu"} → ${matchedLesson.title}`);
    } else {
      showToastMessage(`🧭 ${analysis.reason || "Gramer konusu bulundu"} (Arama: ${query})`);
    }
  } catch (e) {
    console.error("goToGrammarForCurrentReadingText", e);
    showToastMessage("❌ Gramer analizi sırasında hata oluştu.");
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = "🧠 Gramere Git";
    }
  }
};

function processAndRenderText() {
  const rawText = document.getElementById("input-text").value;
  if (!rawText.trim()) {
    showToastMessage("Lütfen işlenecek bir metin girin.");
    return;
  }
  const readerDiv = document.getElementById("reader");
  readerDiv.innerHTML = "";
  readerDiv.style.display = "block";

  const completionKey = readingCompletionKey(currentReadingWorkMeta, rawText);
  const completionDone = completionKey && isReadingCompletionKeyDone(completionKey);
  const completionBtnClass = completionDone ? "toolbar-btn reader-completion-btn--done" : "toolbar-btn";
  const completionLabel = completionDone ? "✓ Tamamlandı" : "✅ Bitirdim";
  const completionTitle = completionDone
    ? "Bu metin zaten tamamlandı."
    : "Bitirdiğiniz metni işaretleyin; okuma listesinde tik görünür (tüm cihazlarda)";
  const completionTitleAttr = String(completionTitle).replace(/&/g, "&amp;").replace(/"/g, "&quot;");
  const clearDisabledAttr = completionDone ? "" : "disabled";

  const toolbar = document.createElement("div");
  toolbar.className = "reader-toolbar";
  toolbar.innerHTML = `
    <div class="reader-toolbar-left">📖 Kelimeye tıkla → çeviri + telaffuz</div>
    <div class="reader-toolbar-right">
      <button class="toolbar-btn tts-toolbar-btn" data-ink-role="main" onclick="speakAllText()" title="Tüm metni sesli oku">🔊</button>
      <button class="toolbar-btn tts-toolbar-btn" data-ink-role="main" onclick="togglePauseSpeech()" title="Duraklat/Devam Et">⏸️</button>
      <button class="toolbar-btn" data-ink-role="main" onclick="stopSpeech()" title="Seslendirmeyi durdur">⏹️</button>
      <button class="toolbar-btn" data-ink-role="main" onclick="adjustReaderFontSize(-0.1)" title="Yazıyı küçült">A-</button>
      <button class="toolbar-btn" data-ink-role="main" onclick="adjustReaderFontSize(0.1)" title="Yazıyı büyüt">A+</button>
      <button class="toolbar-btn" data-ink-role="main" onclick="goToGrammarForCurrentReadingText()" title="Metni analiz edip uygun konu anlatımına git">🧠</button>
      <button class="toolbar-btn" data-ink-role="tool" id="reader-ink-toggle-btn" onclick="toggleReaderInkMode()" title="Kalem modunu aç/kapat">✏️</button>
      <button class="toolbar-btn" data-ink-role="tool" id="reader-ink-collapse-btn" onclick="toggleReaderInkControlsCollapsed()" style="display:none;" title="Araçları gizle/aç">⬆️</button>
      <button class="toolbar-btn" data-ink-role="tool" id="reader-ink-pen-btn" onclick="setReaderInkTool('pen')" style="display:none;" title="Kalem">🖊️</button>
      <button class="toolbar-btn" data-ink-role="tool" id="reader-ink-marker-btn" onclick="setReaderInkTool('marker')" style="display:none;" title="Fosforlu">🖍️</button>
      <button class="toolbar-btn" data-ink-role="tool" id="reader-ink-eraser-btn" onclick="setReaderInkTool('eraser')" style="display:none;" title="Silgi">🩹</button>
      <button class="toolbar-btn" data-ink-role="tool" id="reader-ink-preset-red" onclick="setReaderInkPresetColor('#ef4444')" style="display:none;" title="Kırmızı">🔴</button>
      <button class="toolbar-btn" data-ink-role="tool" id="reader-ink-preset-blue" onclick="setReaderInkPresetColor('#2563eb')" style="display:none;" title="Mavi">🔵</button>
      <button class="toolbar-btn" data-ink-role="tool" id="reader-ink-preset-green" onclick="setReaderInkPresetColor('#16a34a')" style="display:none;" title="Yeşil">🟢</button>
      <input id="reader-ink-color" data-ink-role="tool" type="color" style="display:none; width:34px; height:30px; padding:0; border:1px solid var(--border); border-radius:6px; background:transparent;" onchange="setReaderInkColor(this.value)" title="Renk">
      <input id="reader-ink-size" data-ink-role="tool" type="range" min="1" max="24" step="0.2" style="display:none; width:90px;" onchange="setReaderInkSize(this.value)" title="Kalınlık">
      <input id="reader-ink-marker-alpha" data-ink-role="tool" type="range" min="0.05" max="0.45" step="0.01" style="display:none; width:90px;" onchange="setReaderInkMarkerAlpha(this.value)" title="Fosfor şeffaflık">
      <button class="toolbar-btn" data-ink-role="tool" id="reader-ink-stylus-btn" onclick="toggleReaderInkStylusOnly()" style="display:none;" title="Parmak/Kalem modu">🖊️</button>
      <button class="toolbar-btn" data-ink-role="tool" id="reader-ink-undo-btn" onclick="undoReaderInk()" style="display:none;" title="Geri al">↶</button>
      <button class="toolbar-btn" data-ink-role="tool" id="reader-ink-redo-btn" onclick="redoReaderInk()" style="display:none;" title="İleri al">↷</button>
      <button class="toolbar-btn" data-ink-role="tool" onclick="clearReaderInk()" title="Bu metindeki çizimleri temizle">🧽</button>
      <button class="toolbar-btn" data-ink-role="tool" id="reader-ink-export-png-btn" onclick="exportReaderInkImage('png')" title="PNG dışa aktar">🖼️</button>
      <button class="toolbar-btn" data-ink-role="tool" id="reader-ink-export-pdf-btn" onclick="exportReaderInkPdf()" title="PDF dışa aktar">📄</button>
      <span id="reader-ink-hint" data-ink-role="tool" style="display:none; color:var(--text-dim); font-size:0.8rem;">Kalem açık: metin tıklamaları geçici kapalı</span>
      <button class="toolbar-btn" data-ink-role="main" onclick="toggleReaderNotesPanel()" title="Kelime/cümle notlarını aç">📝</button>
      <button class="toolbar-btn" data-ink-role="main" onclick="toggleReaderNotebookPanel()" title="Serbest defter alanını aç">📓</button>
      <button class="toolbar-btn" data-ink-role="main" onclick="persistCurrentReadingState()" title="Okuma değişikliklerini kalıcı kaydet">💾</button>
      <button class="${completionBtnClass}" data-ink-role="main" id="reader-completion-mark-btn" onclick="markCurrentReadingCompleted()" title="${completionTitleAttr}">${completionDone ? "✅" : "☑️"}</button>
      <button class="toolbar-btn" data-ink-role="main" id="reader-completion-clear-btn" onclick="clearCurrentReadingCompleted()" ${clearDisabledAttr} title="Tamamlandı işaretini kaldır">↩️</button>
    <button class="secondary-btn" data-ink-role="main" onclick="clearReader()" style="border-color:var(--error); color:var(--error); margin-left: 5px;" title="Okuma alanını temizle">🗑️</button>

      </div>`;
  readerDiv.appendChild(toolbar);
  const notesPanel = document.createElement("div");
  notesPanel.id = "reader-notes-panel";
  notesPanel.style.cssText = "display:none; margin:10px 0 15px 0; border:1px solid var(--border); border-radius:10px; padding:10px; background:var(--surface-alt);";
  readerDiv.appendChild(notesPanel);
  const notebookPanel = document.createElement("div");
  notebookPanel.id = "reader-notebook-panel";
  notebookPanel.style.cssText = "display:none; margin:0 0 15px 0; border:1px solid var(--border); border-radius:10px; padding:10px; background:var(--surface-alt);";
  readerDiv.appendChild(notebookPanel);

  globalTextForTTS = "";
  allWordSpans = [];
  window.activeSelectionTokenElements = [];
  const contentWrap = document.createElement("div");
  contentWrap.id = "reader-content-wrap";
  contentWrap.style.position = "relative";
  contentWrap.style.padding = "2px 0";

  rawText.split("\n").forEach((line) => {
    if (!line.trim()) {
      contentWrap.appendChild(document.createElement("br"));
      globalTextForTTS += "\n";
      return;
    }
    const pContainer = document.createElement("div");
    pContainer.style.marginBottom = "15px";
    line.split(/(\s+)/).forEach((token) => {
      if (/[\u0370-\u03FF]/.test(token)) {
        const span = document.createElement("span");
        span.className = "tok";
        span.textContent = token;
        span.setAttribute("data-start", globalTextForTTS.length);
        globalTextForTTS += token;
        span.setAttribute("data-end", globalTextForTTS.length);
        span.onclick = (e) => triggerWordPopup(e, token, line);
        pContainer.appendChild(span);
        allWordSpans.push(span);
      } else {
        pContainer.appendChild(document.createTextNode(token));
        globalTextForTTS += token;
      }
    });
    contentWrap.appendChild(pContainer);
    globalTextForTTS += "\n";
  });
  const inkCanvas = document.createElement("canvas");
  inkCanvas.id = "reader-ink-canvas";
  contentWrap.appendChild(inkCanvas);
  readerDiv.appendChild(contentWrap);
  applySavedHighlightsToReader(rawText);
  setupReaderInkCanvas(rawText);
  applyReaderFontSize();
  if (readerNotesPanelOpen) {
    const panel = document.getElementById("reader-notes-panel");
    if (panel) panel.style.display = "block";
    window.renderReaderNotesPanel();
  }
  if (readerNotebookPanelOpen) {
    const panel = document.getElementById("reader-notebook-panel");
    if (panel) panel.style.display = "block";
    if (typeof window.renderReaderNotebookPanel === "function") window.renderReaderNotebookPanel();
  }
  updateReadingProgressForText(rawText);
  renderDecksAccordion();
  if (typeof renderSavedReadingWorks === "function") renderSavedReadingWorks();
  window.scrollTo({ top: readerDiv.offsetTop - 30, behavior: "smooth" });
}

function applyReaderFontSize() {
  const reader = document.getElementById("reader");
  if (!reader) return;
  if (!Number.isFinite(readerFontScale) || readerFontScale < 0.8 || readerFontScale > 1.8) {
    readerFontScale = 1;
  }
  reader.style.fontSize = `${readerFontScale}em`;
}

window.adjustReaderFontSize = function (delta) {
  readerFontScale = Math.max(0.8, Math.min(1.8, Number((readerFontScale + delta).toFixed(2))));
  localStorage.setItem("y_reader_font_scale", String(readerFontScale));
  applyReaderFontSize();
  showToastMessage(`Metin boyutu: ${Math.round(readerFontScale * 100)}%`);
};

window.persistCurrentReadingState = async function () {
  if (!currentUser || !currentUsername) {
    if (typeof showAuthModal === "function") showAuthModal(true);
    showToastMessage("Kaydetmek için giriş yapın.");
    return;
  }
  const text = String(document.getElementById("input-text").value || "").trim();
  if (!text) {
    showToastMessage("Kaydedilecek aktif metin yok.");
    return;
  }
  const saveBtn = document.querySelector('.reader-toolbar-right .toolbar-btn[onclick*="persistCurrentReadingState"]');
  if (saveBtn) {
    saveBtn.disabled = true;
    saveBtn.textContent = "⏳ Kaydediliyor...";
  }
  updateReadingProgressForText(text);
  try {
    if (typeof syncCloudData === "function") await syncCloudData();
    else if (typeof saveDb === "function") await saveDb();
    else if (window.useFirebase && window.db && window.dbUserData && window.dbUserData[currentUsername]) {
      const payload = {};
      payload[currentUsername] = window.dbUserData[currentUsername];
      await window.db.collection("global").doc("userdata").set(payload, { merge: true });
    }
    if (typeof renderSavedReadingWorks === "function") renderSavedReadingWorks();
    showToastMessage("✅ Değişiklikler kalıcı olarak kaydedildi.");
  } catch (e) {
    console.error("persistCurrentReadingState", e);
    showToastMessage("❌ Kaydetme sırasında hata oluştu.");
  } finally {
    if (saveBtn) {
      saveBtn.disabled = false;
      saveBtn.textContent = "💾 Değişiklikleri Kaydet";
    }
  }
};

window.saveCurrentReadingWork = function () {
  if (!requireAuth(1)) return;
  const text = String(document.getElementById("input-text").value || "").trim();
  if (!text) {
    showToastMessage("Önce bir metin yükleyin veya yazın.");
    return;
  }
  const state = getCurrentUserReadingState();
  if (!state) return;
  const key = hashReadingText(text);
  const titleFromMeta = currentReadingWorkMeta && currentReadingWorkMeta.title;
  const title = (prompt("Kayıt başlığı:", titleFromMeta || "Yeni çalışma") || "").trim();
  if (!title) return;
  const categoryInput = (prompt("Kategori (örn: Haber, Gramer, Hikaye):", "Genel") || "Genel").trim();
  const category = categoryInput || "Genel";
  const now = Date.now();
  const existingIdx = state.readingWorks.findIndex((w) => w.textKey === key);
  const payload = {
    id: existingIdx >= 0 ? state.readingWorks[existingIdx].id : `rw_${now}_${Math.random().toString(36).slice(2, 8)}`,
    textKey: key,
    title: title,
    text: text,
    sourceType: (currentReadingWorkMeta && currentReadingWorkMeta.sourceType) || "custom",
    sourceId: (currentReadingWorkMeta && currentReadingWorkMeta.sourceId) || null,
    category: category,
    createdAt: existingIdx >= 0 ? state.readingWorks[existingIdx].createdAt : now,
    updatedAt: now,
  };
  if (existingIdx >= 0) state.readingWorks[existingIdx] = payload;
  else state.readingWorks.unshift(payload);
  currentReadingWorkMeta = {
    sourceType: "saved",
    sourceId: payload.id,
    title: payload.title,
  };
  updateReadingProgressForText(text);
  syncCloudData();
  renderSavedReadingWorks();
  showToastMessage("✅ Metin hesabına kaydedildi.");
};

window.updateSavedReadingCategory = function (workId) {
  const state = getCurrentUserReadingState();
  if (!state) return;
  const work = state.readingWorks.find((w) => w.id === workId);
  if (!work) return;
  const val = (prompt("Yeni kategori:", work.category || "Genel") || "").trim();
  if (!val) return;
  work.category = val;
  work.updatedAt = Date.now();
  syncCloudData();
  renderSavedReadingWorks();
  showToastMessage("Kategori güncellendi.");
};

window.deleteSavedReadingWork = function (workId) {
  const state = getCurrentUserReadingState();
  if (!state || !Array.isArray(state.readingWorks)) return;
  const work = state.readingWorks.find((w) => w.id === workId);
  if (!work) return;
  if (!confirm(`"${work.title}" metnini silmek istediğinize emin misiniz?`)) return;
  state.readingWorks = state.readingWorks.filter((w) => w.id !== workId);
  syncCloudData();
  renderSavedReadingWorks();
  showToastMessage("Metin silindi.");
};

window.openSavedReadingWork = function (workId) {
  const state = getCurrentUserReadingState();
  if (!state) return;
  const work = state.readingWorks.find((w) => w.id === workId);
  if (!work) return;
  document.getElementById("input-text").value = work.text || "";
  currentReadingWorkMeta = {
    sourceType: "saved",
    sourceId: work.id,
    title: work.title || "Kaydedilen metin",
  };
  processAndRenderText();
};

window.renderSavedReadingWorks = function () {
  const box = document.getElementById("saved-reading-works");
  if (!box) return;
  if (!currentUser || !currentUsername) {
    box.innerHTML = `<div style="color:var(--text-dim); font-size:0.9rem;">Kaydedilen çalışmalar için giriş yapın.</div>`;
    return;
  }
  const state = getCurrentUserReadingState();
  const works = (state && state.readingWorks) || [];
  if (!works.length) {
    box.innerHTML = `<div style="color:var(--text-dim); font-size:0.9rem;">Henüz kayıtlı metin yok.</div>`;
    return;
  }
  const categorySet = new Set();
  works.forEach((w) => categorySet.add((w.category || "Genel").trim() || "Genel"));
  const categoryOptions = ['<option value="all">Tüm kategoriler</option>']
    .concat(Array.from(categorySet).sort((a, b) => a.localeCompare(b, "tr")).map((cat) => `<option value="${cat}">${cat}</option>`))
    .join("");

  const normalizedQuery = String(window.savedReadingSearchQuery || "").trim().toLocaleLowerCase("tr");
  const filteredWorks = works.filter((w) => {
    const cat = (w.category || "Genel").trim() || "Genel";
    if (window.savedReadingCategoryFilter !== "all" && cat !== window.savedReadingCategoryFilter) return false;
    if (!normalizedQuery) return true;
    const hay = `${w.title || ""} ${cat}`.toLocaleLowerCase("tr");
    return hay.includes(normalizedQuery);
  });

  if (!filteredWorks.length) {
    box.innerHTML = `<div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:10px;">
      <input id="saved-reading-search" type="text" placeholder="Başlık veya kategori ara..." value="${String(window.savedReadingSearchQuery || "").replace(/"/g, "&quot;")}" oninput="window.savedReadingSearchQuery=this.value; renderSavedReadingWorks();" class="auth-input" style="margin:0; padding:9px 10px; min-width:190px; flex:1;">
      <select id="saved-reading-category-filter" class="auth-input" style="margin:0; padding:9px 10px; min-width:170px;" onchange="window.savedReadingCategoryFilter=this.value; renderSavedReadingWorks();">${categoryOptions}</select>
    </div>
    <div style="color:var(--text-dim); font-size:0.9rem;">Filtreye uygun kayıt bulunamadı.</div>`;
    const sel = document.getElementById("saved-reading-category-filter");
    if (sel) sel.value = window.savedReadingCategoryFilter;
    return;
  }
  const progressMap = (state && state.readingProgress) || {};
  box.innerHTML = `<div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:10px;">
      <input id="saved-reading-search" type="text" placeholder="Başlık veya kategori ara..." value="${String(window.savedReadingSearchQuery || "").replace(/"/g, "&quot;")}" oninput="window.savedReadingSearchQuery=this.value; renderSavedReadingWorks();" class="auth-input" style="margin:0; padding:9px 10px; min-width:190px; flex:1;">
      <select id="saved-reading-category-filter" class="auth-input" style="margin:0; padding:9px 10px; min-width:170px;" onchange="window.savedReadingCategoryFilter=this.value; renderSavedReadingWorks();">${categoryOptions}</select>
    </div>` + filteredWorks
    .slice(0, 50)
    .map((w) => {
      const prog = progressMap[w.textKey] || {};
      const pct = Number(prog.percent || 0);
      const dateText = new Date(w.updatedAt || w.createdAt || Date.now()).toLocaleString("tr-TR");
      const cat = (w.category || "Genel").trim() || "Genel";
      const rwDone =
        typeof isReadingCompletionKeyDone === "function" &&
        isReadingCompletionKeyDone(`saved:${w.id}`);
      const tick = rwDone ? ' <span class="reading-done-badge" title="Tamamlandı">✓</span>' : "";
      const doneNote = rwDone ? " • <span style='color:var(--success);'>Bitirdiğinizi işaretlediniz</span>" : "";
      return `<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:8px; padding:10px; border:1px solid var(--border); border-radius:8px; background:var(--surface);${rwDone ? " border-color: rgba(34, 197, 94, 0.45);" : ""}">
        <div style="min-width:0;">
          <div style="font-weight:bold; color:var(--text); overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${w.title}${tick}</div>
          <div style="font-size:0.82rem; color:var(--text-dim);">Kategori: ${cat} • Son çalışma: ${dateText} • %${pct} tamamlandı${doneNote}</div>
        </div>
        <div style="display:flex; gap:6px; flex-wrap:wrap; justify-content:flex-end;">
          <button class="secondary-btn" style="padding:7px 10px; font-size:0.82rem;" onclick="openSavedReadingWork('${w.id}')">Aç</button>
          <button class="secondary-btn" style="padding:7px 10px; font-size:0.82rem; border-color:var(--accent2); color:var(--accent2);" onclick="updateSavedReadingCategory('${w.id}')">Kategori</button>
          <button class="secondary-btn" style="padding:7px 10px; font-size:0.82rem; border-color:var(--error); color:var(--error);" onclick="deleteSavedReadingWork('${w.id}')">Sil</button>
        </div>
      </div>`;
    })
    .join("");
  const sel = document.getElementById("saved-reading-category-filter");
  if (sel) sel.value = window.savedReadingCategoryFilter;
};

function bindReaderSelectionTranslation() {
  if (readerSelectionBindingDone) return;
  const reader = document.getElementById("reader");
  if (!reader) return;
  let selectionDebounceTimer = null;
  let lastPopupSelection = "";
  const isTouchLikeDevice =
    ("ontouchstart" in window) ||
    (typeof navigator !== "undefined" && (navigator.maxTouchPoints || 0) > 0);

  const isInsideReader = function (node) {
    if (!node || !reader) return false;
    let cur = node.nodeType === 1 ? node : node.parentNode;
    while (cur) {
      if (cur === reader) return true;
      cur = cur.parentNode;
    }
    return false;
  };

  const getTokenIndexByNode = function (node) {
    if (!Array.isArray(allWordSpans) || !node) return -1;
    let el = node.nodeType === 1 ? node : node.parentElement;
    while (el && el !== reader) {
      const idx = allWordSpans.indexOf(el);
      if (idx !== -1) return idx;
      el = el.parentElement;
    }
    return -1;
  };

  const collectSelection = function () {
    const sel = window.getSelection && window.getSelection();
    if (!sel) return null;
    if (!isInsideReader(sel.anchorNode) && !isInsideReader(sel.focusNode)) return null;
    const text = String(sel.toString() || "").trim();
    if (!text || text.length < 2) return null;
    if (!/[\u0370-\u03FF]/.test(text)) return null;
    if (text.length > 220) return null;
    const range = sel.rangeCount > 0 ? sel.getRangeAt(0) : null;
    const selectedTokens = [];
    if (range && Array.isArray(allWordSpans)) {
      allWordSpans.forEach((span) => {
        try {
          if (range.intersectsNode(span)) selectedTokens.push(span);
        } catch (e) { /* ignore */ }
      });
    }
    if (selectedTokens.length < 2 && sel.rangeCount > 0) {
      const ai = getTokenIndexByNode(sel.anchorNode);
      const fi = getTokenIndexByNode(sel.focusNode);
      if (ai !== -1 && fi !== -1 && Array.isArray(allWordSpans)) {
        const s = Math.min(ai, fi);
        const e = Math.max(ai, fi);
        if (e >= s) {
          selectedTokens.length = 0;
          for (let i = s; i <= e; i++) selectedTokens.push(allWordSpans[i]);
        }
      }
    }
    if (!selectedTokens.length) return null;
    return {
      text: text.replace(/\s+/g, " "),
      tokens: selectedTokens,
    };
  };

  const applySelection = function (openPopup) {
    const data = collectSelection();
    if (!data) return;
    window.activeSelectionTokenElements = data.tokens;
    window.lastReaderSelectionMeta = {
      text: data.text,
      tokenCount: data.tokens.length,
      createdAt: Date.now(),
    };
    if (openPopup) {
      const sig = `${data.text}|${data.tokens.length}`;
      if (sig !== lastPopupSelection) {
        lastPopupSelection = sig;
        triggerWordPopup(null, data.text, data.text);
      }
    }
  };

  reader.addEventListener("mouseup", function () {
    setTimeout(() => applySelection(true), 10);
  });

  reader.addEventListener("touchend", function () {
    setTimeout(() => applySelection(true), 260);
  }, { passive: true });

  document.addEventListener("selectionchange", function () {
    if (selectionDebounceTimer) clearTimeout(selectionDebounceTimer);
    selectionDebounceTimer = setTimeout(() => {
      // Mobilde native seçim menüsü açıldığında touchend/mouseup kaçabiliyor;
      // selectionchange üzerinden popup açarak çoklu seçimi yakalıyoruz.
      applySelection(!!isTouchLikeDevice);
    }, isTouchLikeDevice ? 300 : 170);
  });

  readerSelectionBindingDone = true;
}

function clearTextInputs() {
  document.getElementById("input-text").value = "";
  document.getElementById("reader").innerHTML = "";
  document.getElementById("reader").style.display = "none";
  stopSpeech();
}

/**
 * URL'den yalnızca okunabilir haber/makale metnini çeker (menü, link, reklam yok).
 */
async function fetchContentFromUrl() {
  if (!requireAuth(1)) return;
  const urlEl = document.getElementById("url-input");
  const statusEl = document.getElementById("url-status");
  if (!urlEl) return;
  let raw = urlEl.value.trim();
  if (!raw) {
    showToastMessage("Lütfen bir adres girin.");
    return;
  }
  if (!/^https?:\/\//i.test(raw)) raw = "https://" + raw;
  let parsed;
  try {
    parsed = new URL(raw);
  } catch (e) {
    showToastMessage("Geçerli bir URL girin.");
    return;
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    showToastMessage("Yalnızca http(s) adresleri desteklenir.");
    return;
  }

  if (statusEl) {
    statusEl.textContent = "⏳ Haber metni çıkarılıyor…";
    statusEl.style.color = "var(--accent2)";
  }

  const fetchWithTimeout = async (fetchUrl, timeoutMs, extraHeaders) => {
    const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = setTimeout(function () {
      try { if (ctrl) ctrl.abort(); } catch (e) { /* ignore */ }
    }, timeoutMs || 15000);
    try {
      const res = await fetch(fetchUrl, {
        mode: "cors",
        credentials: "omit",
        cache: "no-store",
        signal: ctrl ? ctrl.signal : undefined,
        headers: Object.assign(
          { Accept: "text/html,text/plain,*/*" },
          extraHeaders || {},
        ),
      });
      if (!res.ok) throw new Error("HTTP " + res.status);
      return res;
    } finally {
      clearTimeout(timer);
    }
  };

  /** Markdown / ham metinden yalnız okuma metni bırak */
  const cleanArticleText = (txt) => {
    let t = String(txt || "");

    // Jina meta
    t = t.replace(/^(Title:|URL Source:|Published Time:|Warning:|Markdown Content:|Description:|Author:|Hostname:).*(\r?\n)*/gim, "");

    // Görseller ve markdown linkler → yalnız görünen yazı
    t = t.replace(/!\[[^\]]*\]\([^)]+\)/g, "");
    t = t.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");

    // Satır başı markdown başlık/işaretleri
    t = t.replace(/^#{1,6}\s+/gm, "");
    t = t.replace(/^\s{0,3}>\s?/gm, "");
    t = t.replace(/^\s*[-*+]\s+/gm, "");
    t = t.replace(/^\s*\d+\.\s+/gm, "");
    t = t.replace(/(\*\*|__)(.*?)\1/g, "$2");
    t = t.replace(/(\*|_)(.*?)\1/g, "$2");
    t = t.replace(/`([^`]+)`/g, "$1");

    // Düz URL / e-posta satırları ve parçaları
    t = t.replace(/https?:\/\/[^\s)\]>"']+/gi, "");
    t = t.replace(/www\.[^\s)\]>"']+/gi, "");
    t = t.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "");

    // Navigasyon / UI gürültüsü (çok dilli)
    const junkLine =
      /^(share|paylaş|cookie|çerez|subscribe|abone|newsletter|related|ilgili|comment|yorum|login|giriş|sign in|menu|menü|home|ana sayfa|follow us|bizi takip|advertisement|reklam|cookies?|privacy|gizlilik|terms|koşullar|skip to|içeriğe atla|read more|devamını oku|all rights reserved|copyright|©|\|{2,}|\.{3,})$/i;

    const lines = t.split(/\r?\n/);
    const kept = [];
    for (let i = 0; i < lines.length; i++) {
      let line = lines[i].replace(/\s+/g, " ").trim();
      if (!line) {
        if (kept.length && kept[kept.length - 1] !== "") kept.push("");
        continue;
      }
      // Çok kısa menü parçaları / yalnız noktalama
      if (line.length < 3) continue;
      if (junkLine.test(line)) continue;
      // Link oranı yüksek satır (eski menü kalıntısı)
      const words = line.split(/\s+/).filter(Boolean);
      if (words.length <= 4 && /^(Home|News|Sport|Politics|World|Video|Live|More)$/i.test(line)) continue;
      // Neredeyse yalnız pipe / tire ile ayrılmış menü
      if ((line.match(/\|/g) || []).length >= 2) continue;
      if ((line.match(/\//g) || []).length >= 3 && line.length < 80) continue;
      kept.push(line);
    }

    t = kept.join("\n")
      .replace(/\n{3,}/g, "\n\n")
      .replace(/[ \t]{2,}/g, " ")
      .trim();

    return t;
  };

  /** HTML'den makale gövdesini seçip paragraf metnini al */
  const extractReadableText = (html) => {
    const doc = new DOMParser().parseFromString(html, "text/html");
    doc.querySelectorAll(
      [
        "script", "style", "noscript", "iframe", "svg", "canvas", "video", "audio",
        "nav", "header", "footer", "aside", "form", "button", "input", "select", "textarea",
        "figure", "figcaption", "picture", "source",
        "[role='navigation']", "[role='banner']", "[role='contentinfo']", "[role='complementary']",
        "[aria-hidden='true']",
        ".nav", ".navbar", ".menu", ".sidebar", ".share", ".social", ".cookie", ".ads",
        ".advertisement", ".related", ".comments", ".comment", ".newsletter", ".breadcrumb",
        ".pagination", ".tags", ".tag-list", ".author-box", ".promo", ".widget",
        "#comments", "#sidebar", "#menu", "#nav",
      ].join(", ")
    ).forEach(function (el) {
      try { el.remove(); } catch (e) { /* ignore */ }
    });

    const candidates = [
      doc.querySelector("article"),
      doc.querySelector("[itemprop='articleBody']"),
      doc.querySelector(".article-body, .article__body, .article-content, .story-body, .story__body"),
      doc.querySelector(".post-content, .entry-content, .entry__content, .content__article-body"),
      doc.querySelector("main article, main .content, [role='main'] article"),
      doc.querySelector("main"),
      doc.querySelector("[role='main']"),
      doc.querySelector("#content, .content"),
      doc.body,
    ].filter(Boolean);

    let best = "";
    for (let i = 0; i < candidates.length; i++) {
      const root = candidates[i];
      // Önce paragrafları birleştir (link listelerinden kaçın)
      const paras = Array.from(root.querySelectorAll("p, h1, h2, h3, li"))
        .map(function (el) { return (el.innerText || "").replace(/\s+/g, " ").trim(); })
        .filter(function (p) {
          if (!p || p.length < 25) return false;
          if (/^https?:\/\//i.test(p)) return false;
          return true;
        });
      let text = paras.join("\n\n");
      if (!text || text.length < 80) {
        text = (root.innerText || "").trim();
      }
      if (text.length > best.length) best = text;
      // İyi bir makale bulunduysa dur
      if (best.length > 400 && paras.length >= 2) break;
    }

    return cleanArticleText(best || "");
  };

  // Jina Reader önce: haber siteleri için en temiz düz metin
  const candidates = [
    {
      label: "jina",
      url: "https://r.jina.ai/" + parsed.href,
      kind: "jina",
      headers: {
        Accept: "text/plain",
        "X-Return-Format": "text",
        "X-Retain-Images": "none",
        "X-With-Images-Summary": "false",
        "X-With-Links-Summary": "false",
      },
    },
    { label: "doğrudan", url: parsed.href, kind: "html" },
    {
      label: "codetabs",
      url: "https://api.codetabs.com/v1/proxy?quest=" + encodeURIComponent(parsed.href),
      kind: "html",
    },
    {
      label: "corsproxy.org",
      url: "https://corsproxy.org/?" + encodeURIComponent(parsed.href),
      kind: "html",
    },
    {
      label: "allorigins",
      url: "https://api.allorigins.win/raw?url=" + encodeURIComponent(parsed.href),
      kind: "html",
    },
  ];

  let text = "";
  let usedProxy = false;
  let lastError = null;

  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i];
    if (statusEl) {
      statusEl.textContent =
        i === 0
          ? "⏳ Haber metni çıkarılıyor…"
          : "⏳ Alternatif deneniyor (" + c.label + ")…";
    }
    try {
      const res = await fetchWithTimeout(
        c.url,
        c.kind === "jina" ? 28000 : 12000,
        c.headers,
      );
      const ct = (res.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();

      if (ct.includes("application/pdf")) {
        if (statusEl) statusEl.textContent = "";
        showToastMessage(
          "Bu bağlantı doğrudan PDF dosyası. Lütfen «PDF Yükle» sekmesinden dosyayı seçin.",
        );
        return;
      }

      let body = await res.text();
      if (!body || !String(body).trim()) throw new Error("Boş yanıt");

      if (c.kind === "jina") {
        text = cleanArticleText(body);
      } else if (
        ct.includes("text/html") ||
        ct === "" ||
        ct.includes("application/xhtml") ||
        /^\s*</.test(body)
      ) {
        text = extractReadableText(body);
      } else {
        text = cleanArticleText(body);
      }

      if (text.length < 60) throw new Error("Çıkarılan metin çok kısa / gürültülü");

      usedProxy = c.kind !== "html" || i > 0;
      // "doğrudan" başarılıysa usedProxy false
      if (c.label === "doğrudan") usedProxy = false;
      lastError = null;
      break;
    } catch (err) {
      lastError = err;
      text = "";
    }
  }

  if (!text) {
    if (statusEl) {
      statusEl.textContent = "❌ İçerik alınamadı.";
      statusEl.style.color = "var(--error)";
    }
    showToastMessage(
      "Haber metni çıkarılamadı. Doğrudan haber sayfası linkini deneyin." +
        (lastError && lastError.message ? " (" + lastError.message + ")" : ""),
    );
    return;
  }

  if (statusEl) {
    statusEl.textContent = usedProxy
      ? "✅ Haber metni hazır."
      : "✅ Haber metni hazır.";
    statusEl.style.color = "var(--success)";
  }

  const inputText = document.getElementById("input-text");
  if (inputText) inputText.value = text;

  currentReadingWorkMeta = {
    sourceType: "url",
    sourceId: parsed.href,
    title: parsed.hostname,
  };
  processAndRenderText();
  showToastMessage("✅ Yalnız metin okuma alanına aktarıldı.");
}

let _pdfWorkerConfigured = false;

function ensurePdfJsWorker() {
  if (typeof pdfjsLib === "undefined") return false;
  if (!_pdfWorkerConfigured) {
    pdfjsLib.GlobalWorkerOptions.workerSrc =
      "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
    _pdfWorkerConfigured = true;
  }
  return true;
}

/**
 * Yerel PDF dosyasından metin çıkarır (pdf.js).
 */
async function loadPdfFile(input) {
  if (!requireAuth(1)) return;
  const statusEl = document.getElementById("pdf-status");
  const file = input && input.files && input.files[0];
  if (!file) return;
  if (!file.name.toLowerCase().endsWith(".pdf")) {
    showToastMessage("Lütfen .pdf dosyası seçin.");
    input.value = "";
    return;
  }
  if (!ensurePdfJsWorker()) {
    showToastMessage("PDF kütüphanesi yüklenemedi; sayfayı yenileyin.");
    input.value = "";
    return;
  }
  if (statusEl) {
    statusEl.textContent = "⏳ PDF okunuyor…";
    statusEl.style.color = "var(--accent2)";
  }

  try {
    const buf = await file.arrayBuffer();
    const data = new Uint8Array(buf);
    const loadingTask = pdfjsLib.getDocument({ data });
    const pdf = await loadingTask.promise;
    const parts = [];
    for (let p = 1; p <= pdf.numPages; p++) {
      const page = await pdf.getPage(p);
      const content = await page.getTextContent();
      const line = content.items.map((it) => it.str).join(" ");
      parts.push(line);
    }
    let text = parts.join("\n\n").replace(/\s+\n/g, "\n").trim();
    if (!text) {
      if (statusEl) statusEl.textContent = "";
      showToastMessage(
        "Bu PDF'den metin çıkarılamadı (taranmış görüntü olabilir). Başka bir dosya deneyin.",
      );
      input.value = "";
      return;
    }
    if (statusEl) {
      statusEl.textContent = "✅ Metin çıkarıldı (" + pdf.numPages + " sayfa).";
      statusEl.style.color = "var(--success)";
    }
    document.getElementById("input-text").value = text;
    currentReadingWorkMeta = {
      sourceType: "pdf",
      sourceId: file.name,
      title: file.name,
    };
    processAndRenderText();
    showToastMessage("✅ PDF metni okuma alanına aktarıldı.");
  } catch (err) {
    console.error("loadPdfFile", err);
    if (statusEl) statusEl.textContent = "";
    showToastMessage(
      "PDF okunamadı: " + (err && err.message ? err.message : String(err)),
    );
  }
  input.value = "";
}

/* === SÖZLÜK && DESTE İŞLEMLERİ === */

function createNewDeck() {
  const newName = prompt("Yeni deste adı girin:");
  if (newName && newName.trim()) {
    const cleanName = newName.trim();
    if (!userDecks[cleanName]) {
      userDecks[cleanName] = [];
      lastActiveDeck = cleanName;
      syncCloudData();
      populateDeckSelects();
      renderDecksAccordion();
      showToastMessage(`"${cleanName}" destesi oluşturuldu.`);
    } else {
      showToastMessage("Bu isimde bir deste zaten var!");
    }
  }
}

function saveWordToDeck() {
  const grWord = document.getElementById("wp-gr").textContent.trim();
  const trMean = document.getElementById("wp-mean-input").value.trim();
  const targetDeck = document.getElementById("wp-deck-select").value;
  if (!trMean || trMean === "Çeviri aranıyor...") {
    showToastMessage("Lütfen geçerli bir anlam girin.");
    return;
  }
  if (!userDecks[targetDeck]) userDecks[targetDeck] = [];
  if (userDecks[targetDeck].some((item) => item.gr === grWord)) {
    showToastMessage("Bu kelime destede zaten mevcut!");
  } else {
    userDecks[targetDeck].push({ gr: grWord, tr: trMean });
    lastActiveDeck = targetDeck;
    syncCloudData();
    renderDecksAccordion();
    populateDeckSelects();
    showToastMessage("📚 Kelime desteye eklendi.");
  }
  closePopup();
}

function saveWordToCustomDict() {
  const cleanWord = document
    .getElementById("wp-gr")
    .textContent.toLowerCase()
    .replace(/[.,!?;():]/g, "")
    .trim();
  const newMean = document.getElementById("wp-mean-input").value.trim();
  if (newMean) {
    userCustomDict.set(cleanWord, newMean);
    syncCloudData();
    showToastMessage("💾 Sözlüğe geçici olarak işlendi.");
  }
}

// 1. Desteyi Tamamen Silme (Event ve Hata Korumalı)
function deleteDeckEntirely(event, deckName) {
  if (event) event.stopPropagation(); // Tıklamanın klasörü açıp kapatmasını engeller

  if (
    confirm(`"${deckName}" destesini tamamen silmek istediğinize emin misiniz?`)
  ) {
    delete userDecks[deckName];
    if (lastActiveDeck === deckName) lastActiveDeck = "Genel Kelimeler";
    syncCloudData();
    renderDecksAccordion();
    populateDeckSelects();
    showToastMessage(`🗑️ Deste başarıyla silindi.`);
  }
}

// 2. Desteden Tek Kelime Silme
function deleteWordFromDeck(deckName, wordIndex) {
  if (confirm("Bu kelimeyi silmek istediğinize emin misiniz?")) {
    userDecks[deckName].splice(wordIndex, 1);
    syncCloudData();
    renderDecksAccordion();
    populateDeckSelects();
  }
}

// 3. Kelime Destelerini Ekrana Çizdirme (Akordiyon)
/* ==========================================
 * DESTE VE SÖZLÜK KAYIT İŞLEMLERİ (GÜNCELLENMİŞ)
 * ========================================== */

// Deste menülerini dolduran ana fonksiyon
function populateDeckSelects() {
  // Veriler henüz gelmediyse işlemi durdur
  if (typeof userDecks === "undefined" || !userDecks) return;

  // Desteleri al ve HTML seçeneklerine çevir
  const optionsHtml = Object.keys(userDecks)
    .map(
      (deckName) =>
        `<option value="${deckName}">${deckName} (${userDecks[deckName].length} kelime)</option>`,
    )
    .join("");

  // 1. Sözlük Popup içindeki menü
  const popSelect = document.getElementById("wp-deck-select");
  if (popSelect) {
    popSelect.innerHTML = optionsHtml;
    popSelect.value = lastActiveDeck || "Genel Kelimeler";
  }

  // 2. Quiz sekmesindeki menü
  const quizSelect = document.getElementById("quiz-deck-select");
  if (quizSelect) quizSelect.innerHTML = optionsHtml;

  // 3. Dışa Aktarma Menüsü
  const exportSelect = document.getElementById("export-deck-select");
  if (exportSelect)
    exportSelect.innerHTML =
      `<option value="all">Tüm Desteler</option>` + optionsHtml;

  // 4. Okuma Panelindeki Ana Deste Görünümü Menüsü
  const viewSelect = document.getElementById("deck-view-select");
  if (viewSelect) {
    let currentVal = viewSelect.value || lastActiveDeck || "all";

    // Seçenekleri içine bas
    viewSelect.innerHTML =
      `<option value="all">Tüm Desteler</option>` + optionsHtml;

    // Seçili olanı tekrar ayarla
    if (currentVal === "all" || userDecks[currentVal]) {
      viewSelect.value = currentVal;
    } else {
      viewSelect.value = "all"; // Hata önleyici: Deste yoksa tümünü seç
    }
  }
}

// Desteleri Ekrana Çizen Fonksiyon
function renderDecksAccordion() {
  const displayContainer = document.getElementById("deck-display");
  if (!displayContainer || typeof userDecks === "undefined") return;
  displayContainer.innerHTML = "";

  const viewSelect = document.getElementById("deck-view-select");
  if (!viewSelect) return;

  const selectedDeckName = viewSelect.value;

  for (let deckName in userDecks) {
    if (selectedDeckName !== "all" && deckName !== selectedDeckName) continue;

    const wordList = userDecks[deckName];
    const safeId = deckName.replace(/[^a-zA-Z0-9]/g, "_");
    let wordsHtml = "";

    if (wordList.length === 0) {
      wordsHtml = `<p style="color:var(--text-dim); text-align:center;">Bu destede henüz kelime yok.</p>`;
    } else {
      wordsHtml = wordList
        .map(
          (item, index) => `
            <div class="word-item">
                <span><b>${item.gr}</b> ${item.tr}</span>
                <div style="display:flex; gap:6px; align-items:center;">
                    <button class="word-item-tts" onclick="speakGreek('${item.gr.replace(/'/g, "\\'")}');" title="Dinle">🔊</button>
                    <button class="del-btn" onclick="deleteWordFromDeck('${deckName.replace(/'/g, "\\'")}', ${index})" title="Sil">🗑️</button>
                </div>
            </div>`,
        )
        .join("");
    }

    const safeDeckName = deckName.replace(/'/g, "\\'").replace(/"/g, "&quot;");
    const deleteDeckBtn =
      deckName !== "Genel Kelimeler"
        ? `<button class="del-btn" onclick="deleteDeckEntirely(event, '${safeDeckName}')" style="margin-right:15px;" title="Desteyi Sil">Desteyi Sil</button>`
        : ``;

    displayContainer.innerHTML += `
        <div class="deck-section" ${selectedDeckName !== "all" ? 'style="border-color: var(--accent);"' : ""}>
            <div class="deck-header" onclick="toggleAccordion('deck-${safeId}')" ${selectedDeckName !== "all" ? 'style="background: #1c212d;"' : ""}>
                <strong>📂 ${deckName} (${wordList.length} kelime)</strong>
                <div style="display:flex; align-items:center;">
                    ${deleteDeckBtn}
                    <span class="deck-arrow ${selectedDeckName !== "all" ? "open" : ""}" id="arrow-deck-${safeId}">▼</span>
                </div>
            </div>
            <div class="deck-content ${selectedDeckName !== "all" ? "open" : ""}" id="content-deck-${safeId}">${wordsHtml}</div>
        </div>`;
  }
}

function deleteDeckEntirely(event, deckName) {
  if (event) event.stopPropagation();
  if (
    confirm(`"${deckName}" destesini tamamen silmek istediğinize emin misiniz?`)
  ) {
    delete userDecks[deckName];
    if (lastActiveDeck === deckName) lastActiveDeck = "Genel Kelimeler";

    const viewSelect = document.getElementById("deck-view-select");
    if (viewSelect && viewSelect.value === deckName) viewSelect.value = "all";

    syncCloudData();
    populateDeckSelects();
    renderDecksAccordion();
    showToastMessage(`🗑️ Deste başarıyla silindi.`);
  }
}

/* ==========================================
 * CSV İÇE VE DIŞA AKTARMA MOTORU
 * ========================================== */

// Desteleri CSV Olarak İndirme (Dışa Aktar)
function exportDecksToCSV() {
  if (!currentUser) {
    showToastMessage("⚠️ CSV indirmek için giriş yapmalısınız.");
    return;
  }

  // YENİ: Artık doğrudan yeni eklediğimiz deck-view-select menüsüne bakıyor.
  const viewSelect = document.getElementById("deck-view-select");
  if (!viewSelect) return;

  const selectedDeck = viewSelect.value;

  let csvContent = "Yunanca,Turkce,Deste Adi\n";
  let exportCount = 0;

  for (let deckName in userDecks) {
    if (selectedDeck !== "all" && deckName !== selectedDeck) continue;

    userDecks[deckName].forEach((word) => {
      let safeGr = `"${word.gr.replace(/"/g, '""')}"`;
      let safeTr = `"${word.tr.replace(/"/g, '""')}"`;
      let safeDeck = `"${deckName.replace(/"/g, '""')}"`;

      csvContent += `${safeGr},${safeTr},${safeDeck}\n`;
      exportCount++;
    });
  }

  if (exportCount === 0) {
    showToastMessage("⚠️ İndirilecek kelime bulunamadı (Deste boş olabilir).");
    return;
  }

  const blob = new Blob([new Uint8Array([0xef, 0xbb, 0xbf]), csvContent], {
    type: "text/csv;charset=utf-8;",
  });
  const link = document.createElement("a");
  const url = URL.createObjectURL(blob);
  link.setAttribute("href", url);

  let fileName =
    selectedDeck === "all"
      ? `Tum_Desteler_${currentUsername}.csv`
      : `${selectedDeck.replace(/[^a-zA-Z0-9]/g, "_")}_${currentUsername}.csv`;

  link.setAttribute("download", fileName);
  link.style.visibility = "hidden";

  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  showToastMessage(`✅ ${exportCount} kelime başarıyla indirildi.`);
}

// CSV Dosyasından Destelere Veri Yükleme (İçe Aktar)
function importDecksFromCSV(event) {
  if (!currentUser) {
    showToastMessage("⚠️ Veri yüklemek için giriş yapmalısınız.");
    return;
  }

  const file = event.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = function (e) {
    const text = e.target.result;
    const lines = text.split(/\r?\n/); // Satırları ayır
    let importCount = 0;

    // Satır satır okuma işlemi (İlk satır başlık olduğu için i=1'den başlıyoruz)
    for (let i = 1; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;

      // CSV Satırını güvenli bir şekilde sütunlara bölme (Tırnak içindeki virgülleri korur)
      const pattern = /(?:^|,)("(?:[^"]|"")*"|[^,]*)/g;
      let columns = [];
      let match;
      while ((match = pattern.exec(line))) {
        let value = match[1];
        if (value.startsWith('"') && value.endsWith('"')) {
          value = value.substring(1, value.length - 1).replace(/""/g, '"');
        }
        columns.push(value);
      }

      // Sütunların doğruluğunu kontrol et
      if (columns.length >= 3) {
        // YENİ: Okuma sırası Yunanca(0), Türkçe(1), Deste Adı(2) olarak güncellendi
        let grWord = columns[0].trim();
        let trMean = columns[1].trim();
        let deckName = columns[2].trim();

        if (deckName && grWord && trMean) {
          if (!userDecks[deckName]) {
            userDecks[deckName] = []; // Yeni deste oluştur
          }

          // Kelime o destede zaten yoksa ekle (Kopya kelimeleri engeller)
          if (!userDecks[deckName].some((w) => w.gr === grWord)) {
            userDecks[deckName].push({ gr: grWord, tr: trMean });
            importCount++;
          }
        }
      }
    }

    if (importCount > 0) {
      syncCloudData(); // Buluta kaydet
      renderDecksAccordion(); // Ekranda göster
      populateDeckSelects(); // Açılır menüleri güncelle
      showToastMessage(
        `🎉 Tebrikler! ${importCount} yeni kelime destelerinize eklendi.`,
      );
    } else {
      showToastMessage(
        "⚠️ Eklenecek yeni kelime bulunamadı veya dosya formatı hatalı.",
      );
    }

    event.target.value = ""; // Inputu sıfırla ki aynı dosya tekrar seçilebilsin
  };

  reader.readAsText(file, "UTF-8");
}
/* === QUIZ & E-YDS SİSTEMİ === */
function startAdvancedQuiz(isRetry = false) {
  const mode = document.getElementById("quiz-mode-select").value;
  if (!isRetry) {
    const deckName = document.getElementById("quiz-deck-select").value;
    const deck = userDecks[deckName];
    if (!deck || deck.length === 0) {
      showToastMessage("Seçilen destede kelime yok!");
      return;
    }
    let shuffledDeck = [...deck].sort(() => Math.random() - 0.5);
    const limit = document.getElementById("quiz-limit-select").value;
    if (limit !== "all") {
      shuffledDeck = shuffledDeck.slice(0, parseInt(limit));
    }
    currentQuizPool = shuffledDeck;
    quizMistakes = [];
    correctCount = 0;
  } else {
    currentQuizPool = [...quizMistakes]
      .map((m) => ({ gr: m.gr, tr: m.tr }))
      .sort(() => Math.random() - 0.5);
    quizMistakes = [];
    correctCount = 0;
  }
  totalInitialWords = currentQuizPool.length;
  currentQuizIndex = 0;
  document.body.classList.add("focus-mode");
  document.getElementById("quiz-setup-view").style.display = "none";
  document.getElementById("quiz-result-view").style.display = "none";
  document.getElementById("quiz-active-view").style.display = "block";
  loadNextQuizQuestion();
}
function retryMistakes() {
  startAdvancedQuiz(true);
}

function updateQuizUI() {
  let progressRatio = (correctCount / totalInitialWords) * 100;
  if (progressRatio > 100) progressRatio = 100;
  document.getElementById("quiz-progress-text").textContent =
    `ÖĞRENİLEN: ${correctCount} / ${totalInitialWords}`;
  document.getElementById("quiz-mistake-counter").textContent =
    `HATA: ${quizMistakes.length}`;
  document.getElementById("quiz-progress-bar").style.width =
    `${progressRatio}%`;
}

function recordMistake(wordObj, modeName) {
  if (!quizMistakes.some((w) => w.gr === wordObj.gr)) {
    quizMistakes.push({ gr: wordObj.gr, tr: wordObj.tr, type: modeName });
  }
}
function pushToPoolIfWrong(wordObj) {
  currentQuizPool.push(wordObj);
}

function finishQuiz() {
  document.body.classList.remove("focus-mode");
  document.getElementById("quiz-active-view").style.display = "none";
  document.getElementById("quiz-result-view").style.display = "block";
  document.getElementById("res-total").textContent = totalInitialWords;
  let finalCorrect = totalInitialWords - quizMistakes.length;
  if (finalCorrect < 0) finalCorrect = 0;
  document.getElementById("res-correct").textContent = finalCorrect;
  document.getElementById("res-wrong").textContent = quizMistakes.length;
  let score = Math.round((finalCorrect / totalInitialWords) * 100) || 0;
  if (score > 100) score = 100;
  document.getElementById("res-score").textContent = `%${score}`;
  const table = document.getElementById("mistakes-table");
  table.innerHTML = "";
  if (quizMistakes.length > 0) {
    document.getElementById("mistakes-container").style.display = "block";
    document.getElementById("retry-mistakes-btn").style.display = "inline-flex";
    let th = `<tr><th>Yunanca</th><th>Türkçe</th></tr>`;
    table.innerHTML =
      th +
      quizMistakes
        .map((m) => `<tr><td><b>${m.gr}</b></td><td>${m.tr}</td></tr>`)
        .join("");
  } else {
    document.getElementById("mistakes-container").style.display = "none";
    document.getElementById("retry-mistakes-btn").style.display = "none";
  }
}

/* === OTOMATİK DİNLEME (AUTOPLAY) DEĞİŞKENLERİ === */
let autoplayTimeout = null;
let isAutoplayPaused = false;

function toggleAutoplay() {
    const btn = document.getElementById('autoplay-btn');
    if (isAutoplayPaused) {
        isAutoplayPaused = false;
        btn.innerHTML = "⏸ Duraklat";
        loadNextQuizQuestion(); // Kaldığı yerden oku ve devam et
    } else {
        isAutoplayPaused = true;
        btn.innerHTML = "▶️ Devam Et";
        clearTimeout(autoplayTimeout);
        if ('speechSynthesis' in window) window.speechSynthesis.cancel();
        if (typeof stopSpeech === 'function') stopSpeech(); 
    }
}

function loadNextQuizQuestion() {
  if (correctCount >= totalInitialWords || currentQuizIndex >= currentQuizPool.length) { finishQuiz(); return; }
  updateQuizUI(); isQuestionActive = true; currentQuizQuestion = currentQuizPool[currentQuizIndex];
  const mode = document.getElementById('quiz-mode-select').value; 
  const area = document.getElementById('quiz-work-area'); 
  const feedback = document.getElementById('quiz-feedback'); 
  feedback.innerHTML = ""; feedback.className = "";
  const speakBtn = `<button class="quiz-speak-btn" onclick="speakGreek('${currentQuizQuestion.gr.replace(/'/g,"\\'")}', this)">🔊</button>`;

  if (mode === 'multi') {
    let allTr = Object.values(userDecks).flat().map(i => i.tr).filter(t => t !== currentQuizQuestion.tr); let opts = [currentQuizQuestion.tr, ...[...new Set(allTr)].sort(()=>Math.random()-0.5).slice(0,3)].sort(()=>Math.random()-0.5);
    area.innerHTML = `<div class="quiz-word-row"><div class="quiz-big-word">${currentQuizQuestion.gr}</div>${speakBtn}</div><div class="quiz-options-grid">${opts.map(opt => `<button class="quiz-opt-btn" onclick="evalMulti('${opt.replace(/'/g, "\\'")}')">${opt}</button>`).join('')}</div>`;
  } else if (mode === 'listen') {
    let allTr = Object.values(userDecks).flat().map(i => i.tr).filter(t => t !== currentQuizQuestion.tr); let opts = [currentQuizQuestion.tr, ...[...new Set(allTr)].sort(()=>Math.random()-0.5).slice(0,3)].sort(()=>Math.random()-0.5);
    area.innerHTML = `<div style="color:var(--text-dim); margin-bottom:15px; font-size:1.1rem;">Duyduğunuz kelimenin anlamını seçin:</div><div class="quiz-word-row"><div class="quiz-big-word" style="filter: blur(12px); user-select:none;" id="hidden-gr-word">??????</div><button class="quiz-speak-btn" style="width:75px; height:75px; background:var(--accent); color:#fff;" onclick="speakGreek('${currentQuizQuestion.gr.replace(/'/g,"\\'")}', this)">▶️</button></div><div class="quiz-options-grid">${opts.map(opt => `<button class="quiz-opt-btn" onclick="evalListen('${opt.replace(/'/g, "\\'")}')">${opt}</button>`).join('')}</div>`;
    setTimeout(()=>speakGreek(currentQuizQuestion.gr), 500); 
  } else if (mode === 'write') {
    area.innerHTML = `<div class="quiz-word-row"><div class="quiz-big-word">${currentQuizQuestion.gr}</div>${speakBtn}</div><input type="text" id="quiz-write-input" placeholder="Türkçe karşılığı nedir?" autocomplete="off" onkeydown="if(event.key==='Enter') evalWrite()"><div style="display:flex; gap:10px; width:100%; max-width:450px;"><button class="main-btn" style="flex:2; padding:18px;" onclick="evalWrite()">Cevapla</button><button class="secondary-btn" style="flex:1;" onclick="giveWriteHint()">İpucu</button></div>`; setTimeout(() => document.getElementById('quiz-write-input').focus(), 100);
  } else if (mode === 'flash') {
    area.innerHTML = `<div class="quiz-word-row"><div class="quiz-big-word">${currentQuizQuestion.gr}</div>${speakBtn}</div><div id="flash-answer" style="display:none; font-size:2.2rem; color:var(--success); font-weight:bold; margin-bottom:30px; animation:fadeIn 0.3s;">${currentQuizQuestion.tr}</div><button class="main-btn" id="flash-show-btn" style="padding:20px 50px; font-size:1.2rem;" onclick="document.getElementById('flash-answer').style.display='block'; this.style.display='none'; document.getElementById('flash-controls').style.display='flex';">Anlamını Göster</button><div id="flash-controls" style="display:none; gap:15px; width:100%; max-width:450px; margin-top:10px;"><button class="main-btn" style="flex:1; background:var(--error); padding:18px;" onclick="evalFlash(false)">❌ Bilemedim</button><button class="main-btn" style="flex:1; background:var(--success); padding:18px;" onclick="evalFlash(true)">✅ Biliyordum</button></div>`;
  } else if (mode === 'autoplay') {
    // --- YENİ EKLENEN OTOMATİK DİNLEME MODU ---
    if (isAutoplayPaused) return; 
    
    area.innerHTML = `
        <div style="display:flex; flex-direction:column; justify-content:center; align-items:center; text-align:center; min-height: 220px; width: 100%;">
            <div style="font-size: 3.5rem; font-weight: bold; color: var(--accent); margin-bottom: 25px; text-shadow: 0 4px 15px rgba(0,0,0,0.3);">${currentQuizQuestion.gr}</div>
            <div style="font-size: 2rem; color: var(--success); font-weight: bold; background: rgba(74, 222, 128, 0.1); padding: 15px 40px; border-radius: 12px; border: 1px solid var(--success);">${currentQuizQuestion.tr}</div>
        </div>
        <div style="margin-top: 40px; display: flex; flex-direction: column; align-items: center; gap: 15px;">
            <div class="tts-pulse" style="display: block; width: 30px; height: 30px; background: var(--tts-color); border-radius: 50%; animation: pulse 1.5s infinite;"></div>
            <span style="color: var(--text-dim); font-weight:bold; letter-spacing: 1px;">OTOMATİK DİNLEME MODU 🎧</span>
            <button class="secondary-btn" id="autoplay-btn" onclick="toggleAutoplay()" style="margin-top: 10px; border-color:var(--accent2); color:var(--accent2);">⏸ Duraklat</button>
        </div>
    `;

    // 1. Önce Yunanca Oku
    setTimeout(() => {
        if (!isAutoplayPaused) speakGreek(currentQuizQuestion.gr);
    }, 500);

    // 2. Bekle ve Türkçe Oku
    autoplayTimeout = setTimeout(() => {
        if ('speechSynthesis' in window && !isAutoplayPaused) {
            const utterance = new SpeechSynthesisUtterance(currentQuizQuestion.tr);
            utterance.lang = 'tr-TR'; // Türkçe telaffuz
            utterance.rate = 0.9;
            window.speechSynthesis.speak(utterance);
        }

        // 3. Türkçe okunduktan sonra diğer karta geç
        autoplayTimeout = setTimeout(() => {
            if(!isAutoplayPaused) {
                correctCount++; // Kartı 'görüldü' sayıp barı ilerletir
                updateQuizUI();
                currentQuizIndex++;
                loadNextQuizQuestion();
            }
        }, 2500); // Türkçe okuma süresi payı

    }, 3000); // Yunanca okuma süresi payı
  }
}

function exitQuiz() { 
  // Dinleme modundan çıkılırsa zamanlayıcıları ve konuşmayı iptal et
  clearTimeout(autoplayTimeout);
  isAutoplayPaused = false;
  if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  
  document.body.classList.remove('focus-mode'); 
  document.getElementById('quiz-active-view').style.display = 'none'; 
  document.getElementById('quiz-result-view').style.display = 'none'; 
  document.getElementById('quiz-setup-view').style.display = 'block'; 
  if (typeof stopSpeech === 'function') stopSpeech(); 
}
function showFeedback(isSuccess, msg) {
  const fb = document.getElementById("quiz-feedback");
  fb.className = "pop-anim";
  if (isSuccess) {
    fb.innerHTML = `<span style="color:var(--success); background:rgba(74,222,128,0.1); padding:8px 20px; border-radius:20px;">✅ ${msg}</span>`;
  } else {
    fb.innerHTML = `<span style="color:var(--error); background:rgba(248,113,113,0.1); padding:8px 20px; border-radius:20px;">❌ ${msg}</span>`;
  }
}

function evalMulti(selected) {
  if (!isQuestionActive) return;
  isQuestionActive = false;
  const btns = document.querySelectorAll(".quiz-opt-btn");
  let isCorrect = selected === currentQuizQuestion.tr;
  btns.forEach((btn) => {
    btn.disabled = true;
    if (btn.textContent === currentQuizQuestion.tr)
      btn.classList.add("correct");
    else if (btn.textContent === selected && !isCorrect)
      btn.classList.add("wrong");
  });
  if (isCorrect) {
    if (!quizMistakes.some((w) => w.gr === currentQuizQuestion.gr))
      correctCount++;
    showFeedback(true, "Harika!");
    updateQuizUI();
    currentQuizIndex++;
    setTimeout(loadNextQuizQuestion, 1000);
  } else {
    recordMistake(currentQuizQuestion, "multi");
    pushToPoolIfWrong(currentQuizQuestion);
    showFeedback(false, "Doğrusunu yeşil ile işaretledik.");
    currentQuizIndex++;
    setTimeout(loadNextQuizQuestion, 2000);
  }
}
function evalListen(selected) {
  document.getElementById("hidden-gr-word").style.filter = "none";
  document.getElementById("hidden-gr-word").textContent =
    currentQuizQuestion.gr;
  evalMulti(selected);
}
function evalWrite() {
  if (!isQuestionActive) return;
  const input = document.getElementById("quiz-write-input");
  const userText = input.value.trim().toLowerCase();
  const correctText = currentQuizQuestion.tr.trim().toLowerCase();
  if (userText === correctText) {
    isQuestionActive = false;
    input.style.borderColor = "var(--success)";
    input.style.color = "var(--success)";
    if (!quizMistakes.some((w) => w.gr === currentQuizQuestion.gr))
      correctCount++;
    showFeedback(true, "Mükemmel!");
    updateQuizUI();
    currentQuizIndex++;
    setTimeout(loadNextQuizQuestion, 1000);
  } else {
    recordMistake(currentQuizQuestion, "write");
    input.classList.remove("shake");
    void input.offsetWidth;
    input.classList.add("shake");
    showFeedback(false, "Hatalı. Tekrar dene veya ipucu al.");
  }
}
function giveWriteHint() {
  if (!isQuestionActive) return;
  recordMistake(currentQuizQuestion, "write");
  pushToPoolIfWrong(currentQuizQuestion);
  const input = document.getElementById("quiz-write-input");
  input.value = currentQuizQuestion.tr;
  input.style.borderColor = "var(--accent2)";
  const fb = document.getElementById("quiz-feedback");
  fb.className = "pop-anim";
  fb.innerHTML = `<span style="color:var(--accent2); background:rgba(232,201,109,0.1); padding:8px 20px; border-radius:20px;">💡 İpucu kullanıldı. Kelime daha sonra tekrar sorulacak.</span>`;
  isQuestionActive = false;
  currentQuizIndex++;
  setTimeout(loadNextQuizQuestion, 2500);
}
function evalFlash(knewIt) {
  if (!isQuestionActive) return;
  isQuestionActive = false;
  if (knewIt) {
    if (!quizMistakes.some((w) => w.gr === currentQuizQuestion.gr))
      correctCount++;
    updateQuizUI();
    currentQuizIndex++;
    loadNextQuizQuestion();
  } else {
    recordMistake(currentQuizQuestion, "flash");
    pushToPoolIfWrong(currentQuizQuestion);
    const fb = document.getElementById("quiz-feedback");
    fb.className = "pop-anim";
    fb.innerHTML = `<span style="color:var(--accent2); background:rgba(232,201,109,0.1); padding:8px 20px; border-radius:20px;">Daha sonra tekrar sorulacak.</span>`;
    currentQuizIndex++;
    setTimeout(loadNextQuizQuestion, 1200);
  }
}

/* === EXAM LİBRARY VE MANTIĞI === */
function renderExamLibrary() {
  const container = document.getElementById("exam-grid-container");
  if (GLOBAL_SORU_BANKASI.length === 0) return;
  const exams = [...new Set(GLOBAL_SORU_BANKASI.map((q) => q.exam))];
  let html = "";
  exams.forEach((examName, index) => {
    const safeExamId = "exam_lvl_" + index;
    const examQuestions = GLOBAL_SORU_BANKASI.filter(
      (q) => q.exam === examName,
    );
    const categories = [...new Set(examQuestions.map((q) => q.category))];
    let catHtml = "";
    categories.forEach((cat) => {
      const qCount = examQuestions.filter((q) => q.category === cat).length;
      catHtml += `<div style="display:flex; justify-content:space-between; align-items:center; padding: 15px; background:#090b10; border:1px solid var(--border); border-radius:8px; margin-bottom:10px;"><div><div style="color:var(--text); font-weight:bold; font-size:1.1rem;">${cat}</div><div style="color:var(--text-dim); font-size:0.9rem;">Toplam ${qCount} Soru</div></div><button class="main-btn" style="padding: 10px 20px;" onclick="startExamSession('${examName}', '${cat}')">Sınava Başla ➔</button></div>`;
    });
    html += `<div class="deck-section" style="margin-bottom:15px; border: 1px solid var(--border);"><div class="deck-header" onclick="toggleAccordion('${safeExamId}')" style="font-size: 1.15rem; padding: 18px 20px;"><strong>📂 ${examName}</strong><span class="deck-arrow" id="arrow-${safeExamId}">▼</span></div><div class="deck-content" id="content-${safeExamId}" style="padding: 15px;">${catHtml}</div></div>`;
  });
  container.innerHTML = html;
}

function startExamSession(examName, category) {
  if (!requireAuth(1)) return;
  examSession = GLOBAL_SORU_BANKASI.filter(
    (q) => q.exam === examName && q.category === category,
  );
  currentQIndex = 0;
  examState = {};
  examSession.forEach((q) => {
    examState[q.id] = {
      selected: null,
      eliminated: [],
      marked: false,
      qHtml: null,
      timeSpent: 0,
    };
  });
  document.body.classList.add("focus-mode");
  document.getElementById("exam-library-view").style.display = "none";
  document.getElementById("exam-result-view").style.display = "none";
  document.getElementById("exam-workspace").style.display = "block";
  examStartTime = new Date();
  if (currentUser) {
    const namePlaceholder = document.getElementById("osym-name-placeholder");
    if (namePlaceholder)
      namePlaceholder.textContent = currentUsername.toUpperCase();
  }
  startRealClock();
  startGlobalExamTimer();
  loadExamQuestion();
}

function startGlobalExamTimer() {
  clearInterval(examTimerInterval);
  document.getElementById("e-time").textContent = "00:00";
  examTimerInterval = setInterval(() => {
    const now = new Date();
    const totalElapsedSec = Math.floor((now - examStartTime) / 1000);
    document.getElementById("e-time").textContent =
      formatExamTime(totalElapsedSec);
    if (examSession.length > 0 && examSession[currentQIndex]) {
      const qId = examSession[currentQIndex].id;
      examState[qId].timeSpent++;
    }
  }, 1000);
}

function saveCurrentQuestionState() {
  const qId = examSession[currentQIndex].id;
  examState[qId].qHtml = document.getElementById("exam-q-text").innerHTML;
}

function loadExamQuestion() {
  const q = examSession[currentQIndex];
  const state = examState[q.id];
  document.getElementById("e-current-q").textContent = currentQIndex + 1;
  document.getElementById("e-total-q").textContent = examSession.length;
  const descEl = document.getElementById("osym-timer-desc");
  if (descEl) {
    descEl.textContent =
      q.description ||
      "1-80 sorularda, cümlede boş bırakılan yerlere uygun düşen sözcük ή ifadeyi bulunuz.";
  }
  const markCb = document.getElementById("osym-mark-cb");
  if (markCb) markCb.checked = state.marked === true;
  if (state.qHtml) {
    document.getElementById("exam-q-text").innerHTML = state.qHtml;
  } else {
    document.getElementById("exam-q-text").innerHTML =
      `<strong>${currentQIndex + 1}.</strong> ` +
      tokenizeForExamInteractive(q.question);
  }

  let optsHtml = "";
  for (const [key, text] of Object.entries(q.options)) {
    const isSelected = state.selected === key ? "selected" : "";
    const isEliminated = state.eliminated.includes(key) ? "eliminated" : "";
    const tokenizedOptionText = tokenizeForExamInteractive(text);
    optsHtml += `<div class="osym-option-row ${isSelected} ${isEliminated}" id="opt-row-${key}"><div class="osym-circle" onclick="selectExamOption('${key}')">${key}</div><div class="osym-option-text" style="padding: 10px; cursor: pointer; flex-grow: 1;" onclick="toggleEliminateOption('${key}')">${tokenizedOptionText}</div></div>`;
  }
  document.getElementById("exam-options-container").innerHTML = optsHtml;
}

function selectExamOption(key) {
  const qId = examSession[currentQIndex].id;
  if (examState[qId].eliminated.includes(key)) return;
  if (examState[qId].selected === key) {
    examState[qId].selected = null;
  } else {
    examState[qId].selected = key;
  }
  document
    .querySelectorAll(".osym-option-row")
    .forEach((row) => row.classList.remove("selected"));
  if (examState[qId].selected) {
    document.getElementById(`opt-row-${key}`).classList.add("selected");
  }
}

function toggleEliminateOption(key) {
  const qId = examSession[currentQIndex].id;
  const row = document.getElementById(`opt-row-${key}`);
  if (examState[qId].eliminated.includes(key)) {
    examState[qId].eliminated = examState[qId].eliminated.filter(
      (k) => k !== key,
    );
    row.classList.remove("eliminated");
  } else {
    examState[qId].eliminated.push(key);
    row.classList.add("eliminated");
    if (examState[qId].selected === key) {
      examState[qId].selected = null;
      row.classList.remove("selected");
    }
  }
}

function toggleMarkCurrentQ() {
  const qId = examSession[currentQIndex].id;
  const markCb = document.getElementById("osym-mark-cb");
  if (markCb) examState[qId].marked = markCb.checked;
}
function prevExamQ() {
  if (currentQIndex > 0) {
    saveCurrentQuestionState();
    currentQIndex--;
    loadExamQuestion();
  }
}
function nextExamQ() {
  if (currentQIndex < examSession.length - 1) {
    saveCurrentQuestionState();
    currentQIndex++;
    loadExamQuestion();
  }
}
function exitExam() {
  if (
    confirm(
      "Sınavdan çıkmak istediğinize emin misiniz? İlerlemeniz kaybolacaktır.",
    )
  ) {
    clearInterval(examTimerInterval);
    clearInterval(clockInterval);
    document.body.classList.remove("focus-mode");
    document.getElementById("exam-workspace").style.display = "none";
    document.getElementById("exam-library-view").style.display = "block";
  }
}
function setExamTool(mode) {
  examToolMode = mode;
  document
    .querySelectorAll(".exam-tool-btn")
    .forEach((b) => b.classList.remove("active"));
  document.getElementById("etool-" + mode).classList.add("active");
}

function examTokenClicked(event, word, sentence) {
  event.stopPropagation();
  if (examToolMode === "dict") {
    triggerWordPopup(event, word, sentence);
  } else if (examToolMode === "highlight") {
    event.target.classList.toggle("exam-hl");
    event.target.classList.remove("exam-strike");
  } else if (examToolMode === "strike") {
    event.target.classList.toggle("exam-strike");
    event.target.classList.remove("exam-hl");
  }
}

function tokenizeForExamInteractive(text) {
  let html = "";
  let safeSentence = text.replace(/'/g, "\\'").replace(/"/g, '\\"');
  text.split(/(\s+)/).forEach((token) => {
    if (/[\u0370-\u03FF]/.test(token)) {
      let safeWord = token.replace(/'/g, "\\'").replace(/"/g, '\\"');
      html += `<span class="tok" onclick="examTokenClicked(event, '${safeWord}', '${safeSentence}')">${token}</span>`;
    } else {
      html += token;
    }
  });
  return html;
}

function finishExam() {
  if (
    !confirm(
      "Sınavı bitirmek istediğinize emin misiniz? Sınav sonucunuz hesaplanacak.",
    )
  )
    return;
  saveCurrentQuestionState();
  clearInterval(examTimerInterval);
  clearInterval(clockInterval);
  document.body.classList.remove("focus-mode");
  let correct = 0;
  let wrong = 0;
  let empty = 0;
  let analysisHtml =
    "<tr><th>Soru</th><th>Durum</th><th>Süre</th><th>Cevabınız</th><th>Doğru Cevap</th></tr>";
  examSession.forEach((q, index) => {
    const state = examState[q.id];
    let statusHtml = "";
    if (!state.selected) {
      empty++;
      statusHtml = "<span style='color:var(--text-dim)'>Boş Bırakıldı</span>";
    } else if (state.selected === q.answer) {
      correct++;
      statusHtml = "<span style='color:var(--success)'>✅ Doğru</span>";
    } else {
      wrong++;
      statusHtml = "<span style='color:var(--error)'>❌ Yanlış</span>";
    }
    analysisHtml += `<tr><td>Soru ${index + 1}</td><td>${statusHtml}</td><td style="color:var(--accent2);">${formatExamTime(state.timeSpent)}</td><td>${state.selected || "-"}</td><td><b>${q.answer}</b></td></tr>`;
  });
  if (currentUser) {
    let score = Math.round((correct / examSession.length) * 100) || 0;
    const now = new Date();
    const totalElapsedSec = Math.floor((now - examStartTime) / 1000);
    const historyItem = {
      id: Date.now(),
      date:
        now.toLocaleDateString("tr-TR") +
        " - " +
        now.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" }),
      examName: examSession[0].exam + " (" + examSession[0].category + ")",
      total: examSession.length,
      correct: correct,
      wrong: wrong,
      empty: empty,
      score: score,
      timeSpent: formatExamTime(totalElapsedSec),
    };
    if (!dbUserData[currentUsername].examHistory) {
      dbUserData[currentUsername].examHistory = [];
    }
    dbUserData[currentUsername].examHistory.unshift(historyItem);
    syncCloudData();
  }
  document.getElementById("exam-res-total").textContent = examSession.length;
  document.getElementById("exam-res-correct").textContent = correct;
  document.getElementById("exam-res-wrong").textContent = wrong;
  document.getElementById("exam-res-empty").textContent = empty;
  document.getElementById("exam-analysis-table").innerHTML = analysisHtml;
  document.getElementById("exam-workspace").style.display = "none";
  document.getElementById("exam-result-view").style.display = "block";
}

/* === VİDEO VE CANLI MEDYA LİBRARY === */
function renderVideoLibrary() {
  const grid = document.getElementById("video-grid-container");
  const filterContainer = document.getElementById("video-category-filters");
  const uniqueCategories = [...new Set(VIDEO_KATALOGU.map((v) => v.category))];
  const allCategories = ["Tümü", ...uniqueCategories];
  filterContainer.innerHTML = allCategories
    .map(
      (cat) =>
        `<button class="cat-btn ${cat === currentVideoCategory ? "active" : ""}" onclick="filterVideoCategory('${cat}')">${cat}</button>`,
    )
    .join("");
  const filteredVideos =
    currentVideoCategory === "Tümü"
      ? VIDEO_KATALOGU
      : VIDEO_KATALOGU.filter((v) => v.category === currentVideoCategory);
  grid.innerHTML = "";
  if (filteredVideos.length === 0) {
    grid.innerHTML = `<p style="color:var(--text-dim); text-align:center; grid-column: 1 / -1; padding: 30px;">Bu kategoride henüz video bulunmuyor.</p>`;
    return;
  }
  filteredVideos.forEach((video) => {
    const card = document.createElement("div");
    card.className = "video-card";
    card.onclick = () => openVideo(video.id, video.title);
    card.innerHTML = `<div class="video-card-thumb"><span class="video-card-level">${video.level}</span><span class="video-card-category-badge">${video.category}</span><img src="https://img.youtube.com/vi/${video.id}/hqdefault.jpg" alt="${video.title}"></div><div class="video-card-content"><div class="video-card-title">${video.title}</div><div class="video-card-play">▶ Çalışmaya Başla</div></div>`;
    grid.appendChild(card);
  });
}
function filterVideoCategory(catName) {
  currentVideoCategory = catName;
  renderVideoLibrary();
}

async function openVideo(videoId, title) {
  if (!requireAuth(1)) return;
  showToastMessage("⏳ Video ve altyazılar yükleniyor...");
  try {
    const res = await fetch(`altyazilar/${videoId}.json`);
    if (!res.ok)
      throw new Error(
        `Altyazı dosyası bulunamadı ('altyazilar/${videoId}.json').`,
      );
    ytSubtitles = await res.json();
    if (!Array.isArray(ytSubtitles) || ytSubtitles.length === 0)
      throw new Error("JSON formatı hatalı veya boş.");
    document.getElementById("video-library-view").style.display = "none";
    document.getElementById("video-workspace").style.display = "block";
    document.getElementById("active-video-title").textContent = title;
    document.getElementById("hls-player").style.display = "none";
    if (hlsInstance) hlsInstance.destroy();
    document.getElementById("hls-player").pause();
    document.getElementById("youtube-player").style.display = "block";
    document.getElementById("active-subtitle-container").style.display = "flex";

    if (ytPlayer && typeof ytPlayer.loadVideoById === "function") {
      ytPlayer.loadVideoById(videoId);
    } else {
      ytPlayer = new YT.Player("youtube-player", {
        height: "100%",
        width: "100%",
        videoId: videoId,
        playerVars: {
          playsinline: 1,
          rel: 0,
          origin:
            window.location.origin === "null" ? "*" : window.location.origin,
        },
        events: { onStateChange: onPlayerStateChange },
      });
    }
    if (videoSyncInterval) clearInterval(videoSyncInterval);
    videoSyncInterval = setInterval(syncSubtitles, 200);
  } catch (err) {
    showToastMessage("❌ Hata: " + err.message);
  }
}

function closeVideoPlayer() {
  if (ytPlayer && typeof ytPlayer.pauseVideo === "function")
    ytPlayer.pauseVideo();
  if (videoSyncInterval) clearInterval(videoSyncInterval);
  document.getElementById("video-workspace").style.display = "none";
  document.getElementById("video-library-view").style.display = "block";
  document.getElementById("sub-gr").innerHTML = "...";
  document.getElementById("sub-tr").textContent =
    "Videonun başlaması bekleniyor...";
  document
    .getElementById("active-subtitle-container")
    .classList.remove("active");
  currentActiveSubIndex = -1;
}

function syncSubtitles() {
  if (!ytPlayer || typeof ytPlayer.getCurrentTime !== "function") return;
  const currentTime = ytPlayer.getCurrentTime();
  let foundIndex = -1;
  for (let i = 0; i < ytSubtitles.length; i++) {
    if (
      currentTime >= ytSubtitles[i].start &&
      currentTime <= ytSubtitles[i].end
    ) {
      foundIndex = i;
      break;
    }
  }
  if (foundIndex !== currentActiveSubIndex) {
    currentActiveSubIndex = foundIndex;
    const subGrContainer = document.getElementById("sub-gr");
    const subTrContainer = document.getElementById("sub-tr");
    const mainBox = document.getElementById("active-subtitle-container");
    if (foundIndex > -1) {
      const currentSub = ytSubtitles[foundIndex];
      subTrContainer.textContent = currentSub.tr;
      mainBox.classList.add("active");
      subGrContainer.innerHTML = "";
      currentSub.gr.split(/(\s+)/).forEach((token) => {
        if (/[\u0370-\u03FF]/.test(token)) {
          const span = document.createElement("span");
          span.className = "tok";
          span.textContent = token;
          span.onclick = (e) => triggerWordPopup(e, token, currentSub.gr);
          subGrContainer.appendChild(span);
        } else subGrContainer.appendChild(document.createTextNode(token));
      });
    } else {
      subGrContainer.innerHTML = "...";
      subTrContainer.textContent = "";
      mainBox.classList.remove("active");
    }
  }
}
function onPlayerStateChange(event) {}

function renderTVLibrary() {
  const grid = document.getElementById("tv-grid-container");
  let html = "";
  GREEK_TV_CHANNELS.forEach((tv) => {
    html += `<div class="text-card" onclick="openTVChannel('${tv.url}', '${tv.name}')" style="min-height:auto; display:flex; align-items:center; flex-direction:row; gap:15px; padding: 15px;"><span style="font-size:2rem;">🔴</span><div class="text-card-title" style="margin-bottom:0; font-size:1.15rem;">${tv.name}</div></div>`;
  });
  grid.innerHTML = html;
}
function openTVChannel(url, title) {
  if (!requireAuth(1)) return;
  document.getElementById("media-library-view").style.display = "none";
  document.getElementById("media-workspace").style.display = "block";
  document.getElementById("active-media-title").textContent =
    "CANLI YAYIN: " + title;
  const videoElem = document.getElementById("hls-player");
  try {
    if (ytPlayer && typeof ytPlayer.pauseVideo === "function")
      ytPlayer.pauseVideo();
  } catch (e) {}
  if (Hls.isSupported()) {
    if (hlsInstance) hlsInstance.destroy();
    hlsInstance = new Hls();
    hlsInstance.loadSource(url);
    hlsInstance.attachMedia(videoElem);
    hlsInstance.on(Hls.Events.MANIFEST_PARSED, function () {
      videoElem.play();
    });
  } else if (videoElem.canPlayType("application/vnd.apple.mpegurl")) {
    videoElem.src = url;
    videoElem.addEventListener("loadedmetadata", function () {
      videoElem.play();
    });
  }
}
function closeMediaWorkspace() {
  if (hlsInstance) hlsInstance.destroy();
  document.getElementById("hls-player").pause();
  document.getElementById("media-workspace").style.display = "none";
  document.getElementById("media-library-view").style.display = "block";
}

function renderRadioLibrary() {
  const grid = document.getElementById("radio-grid-container");
  let html = "";
  GREEK_RADIO_CHANNELS.forEach((radio) => {
    html += `<div class="text-card" onclick="openRadioChannel('${radio.url}', '${radio.name}')" style="min-height:auto; display:flex; align-items:center; flex-direction:row; gap:15px; padding: 15px; border-color: rgba(232, 201, 109, 0.3);"><span style="font-size:2rem;">🎵</span><div class="text-card-title" style="margin-bottom:0; font-size:1.15rem; color:var(--accent2);">${radio.name}</div></div>`;
  });
  grid.innerHTML = html;
}
function openRadioChannel(url, title) {
  if (!requireAuth(1)) return;
  if (hlsInstance) hlsInstance.destroy();
  document.getElementById("hls-player").pause();
  const radioBox = document.getElementById("radio-player-box");
  const audioElem = document.getElementById("html-audio-player");
  const titleElem = document.getElementById("active-radio-name");
  titleElem.textContent = title;
  audioElem.src = url;
  radioBox.style.display = "block";
  audioElem
    .play()
    .catch((e) =>
      showToastMessage("Radyo başlatılamadı, bağlantı sorunu olabilir."),
    );
}
function closeRadioPlayer() {
  const audioElem = document.getElementById("html-audio-player");
  audioElem.pause();
  audioElem.src = "";
  document.getElementById("radio-player-box").style.display = "none";
}

function renderNewspaperLibrary() {
  const grid = document.getElementById("news-grid-container");
  let html = "";
  GREEK_NEWSPAPERS.forEach((news) => {
    html += `<div class="text-card" onclick="openNewspaper('${news.url}')" style="min-height:auto; display:flex; align-items:center; flex-direction:row; gap:15px; padding: 15px; border-color: rgba(79, 142, 247, 0.3);"><span style="font-size:2.2rem;">📰</span><div style="flex: 1;"><div class="text-card-title" style="margin-bottom:2px; font-size:1.1rem; color:var(--text);">${news.name}</div><div style="font-size:0.85rem; color:var(--text-dim);">${news.desc}</div></div><div style="color:var(--accent); font-size:1.5rem; font-weight:bold;">➔</div></div>`;
  });
  grid.innerHTML = html;
}
function openNewspaper(url) {
  if (!requireAuth(1)) return;
  showToastMessage(
    "Haber sitesi yeni sekmede açılıyor. Okumak istediğiniz haberin linkini kopyalamayı unutmayın!",
  );
  setTimeout(() => {
    window.open(url, "_blank");
  }, 1500);
}

/** Google translate_a/single (gtx) yanıtından düz metin çıkarır */
function parseGtxTranslation(data) {
  if (!data || !Array.isArray(data[0])) return null;
  let out = "";
  for (let i = 0; i < data[0].length; i++) {
    if (data[0][i] && data[0][i][0]) out += data[0][i][0];
  }
  const t = out.trim();
  return t || null;
}

async function fetchGoogleElToTr(text) {
  const q = encodeURIComponent(text);
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=el&tl=tr&dt=t&q=${q}`;
  const res = await fetch(url, { mode: "cors", cache: "no-store" });
  if (!res.ok) throw new Error("translate http " + res.status);
  const data = await res.json();
  return parseGtxTranslation(data);
}

async function fetchMyMemoryElToTr(text) {
  const url =
    "https://api.mymemory.translated.net/get?q=" +
    encodeURIComponent(text) +
    "&langpair=el|tr";
  const res = await fetch(url, { mode: "cors", cache: "no-store" });
  if (!res.ok) throw new Error("mymemory http");
  const js = await res.json();
  if (
    js.responseStatus === 200 &&
    js.responseData &&
    js.responseData.translatedText
  ) {
    const t = String(js.responseData.translatedText).trim();
    if (t && !/^MYMEMORY WARNING/i.test(t)) return t;
  }
  return null;
}

/**
 * Kelime popup'ında kullanılır (modal.js). Yunanca → Türkçe.
 */
async function getSmartTranslation(word, contextSentence) {
  const clean = String(word || "")
    .replace(/[.,!?;():"""«»]/g, "")
    .trim();
  if (!clean) return "—";

  const lower = clean.toLowerCase();
  if (typeof MASTER_DICT_MAP !== "undefined" && MASTER_DICT_MAP.has(lower)) {
    return MASTER_DICT_MAP.get(lower);
  }
  if (
    typeof userCustomDict !== "undefined" &&
    userCustomDict instanceof Map &&
    userCustomDict.has(lower)
  ) {
    return userCustomDict.get(lower);
  }

  const withTimeout = (p, ms) =>
    Promise.race([
      p,
      new Promise((_, rej) =>
        setTimeout(() => rej(new Error("timeout")), ms),
      ),
    ]);

  try {
    const g = await withTimeout(fetchGoogleElToTr(clean), 12000);
    if (g) return g;
  } catch (e) {
    console.warn("getSmartTranslation Google:", e);
  }
  try {
    const m = await withTimeout(fetchMyMemoryElToTr(clean), 12000);
    if (m) return m;
  } catch (e) {
    console.warn("getSmartTranslation MyMemory:", e);
  }
  return null;
}

function escapeHtmlForPopup(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Yunanca cümlede tıklanan kelimenin ilk geçişini sarı <mark> ile sarar */
function highlightWordInGreekSentence(sentence, rawWord) {
  const esc = escapeHtmlForPopup(sentence);
  const clean = String(rawWord || "")
    .replace(/[.,!?;():"""«»]/g, "")
    .trim();
  const candidates = [];
  if (rawWord) candidates.push(String(rawWord));
  if (clean) candidates.push(clean);
  for (const w of candidates) {
    const we = escapeHtmlForPopup(w);
    const idx = esc.indexOf(we);
    if (idx !== -1) {
      return (
        esc.slice(0, idx) +
        '<mark class="wpop-yellow-mark">' +
        we +
        "</mark>" +
        esc.slice(idx + we.length)
      );
    }
  }
  return esc;
}

/** Popup: cümlenin tamamını Yunanca → Türkçe çevirir (anlam kutusuna yazmaz; bağlamın altında gösterir) */
async function translateFullContext() {
  const box = document.getElementById("wp-sentence-translate");
  const ctx =
    typeof activeContextSentence !== "undefined"
      ? String(activeContextSentence || "").trim()
      : "";
  const word =
    typeof activeWordString !== "undefined"
      ? String(activeWordString || "").trim()
      : "";
  if (!ctx) {
    showToastMessage("Önce metinde bir kelimeye tıklayın (bağlam gerekir).");
    return;
  }
  if (!box) return;

  box.hidden = false;
  box.innerHTML =
    '<div style="color:var(--accent2); font-size:0.9rem; padding:8px 0;">⏳ Cümle çevirisi aranıyor…</div>';

  const withTimeout = (p, ms) =>
    Promise.race([
      p,
      new Promise((_, rej) =>
        setTimeout(() => rej(new Error("timeout")), ms),
      ),
    ]);
  try {
    let t = await withTimeout(fetchGoogleElToTr(ctx), 15000);
    if (!t) t = await withTimeout(fetchMyMemoryElToTr(ctx), 15000);

    const elHtml = highlightWordInGreekSentence(ctx, word);
    const trEscaped = escapeHtmlForPopup(t || "—");

    box.innerHTML =
      '<div class="wp-sentence-label">Cümlenin tamamı (Yunanca → Türkçe)</div>' +
      '<div class="wp-sentence-el-block">' +
      elHtml +
      "</div>" +
      '<div class="wp-sentence-tr-block">' +
      trEscaped +
      "</div>";

    if (!t) showToastMessage("Cümle çevirisi alınamadı.");
  } catch (e) {
    console.error("translateFullContext", e);
    box.innerHTML =
      '<div style="color:var(--error); font-size:0.9rem;">Çeviri alınamadı. Ağı kontrol edin.</div>';
    showToastMessage("Çeviri sırasında hata oluştu.");
  }
}

async function searchDictionary() {
  const word = document.getElementById("dict-search-input").value.trim();
  if (!word) {
    showToastMessage("Lütfen aranacak bir kelime yazın.");
    return;
  }

  // gr-gr sözlüğü farklı bir sayfaya attığı için
  if (currentDictMode === "gr-gr") {
    showToastMessage("Sözlük güvenli sekmede açılıyor...");
    window.open(
      "https://www.greek-language.gr/greekLang/modern_greek/tools/lexica/search.html?lq=" +
        encodeURIComponent(word),
      "_blank",
    );
    return;
  }

  const resultsContainer = document.getElementById("dict-results");
  resultsContainer.classList.add("active");
  resultsContainer.innerHTML = `<div style="text-align:center; color:var(--accent); padding:20px;">⏳ Çevriliyor...</div>`;

  const sl = currentDictMode === "gr-tr" ? "el" : "tr";
  const tl = currentDictMode === "gr-tr" ? "tr" : "el";

  try {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${sl}&tl=${tl}&dt=t&dt=bd&q=${encodeURIComponent(word)}`;
    const res = await fetch(url);
    const data = await res.json();
    const mainTrans =
      parseGtxTranslation(data) || "Çeviri bulunamadı.";
    let dictHtml = "";
    const safeWord = word.replace(/'/g, "\\'");
    const safeTrans = mainTrans.replace(/'/g, "\\'");

    if (currentDictMode === "gr-tr") {
      dictHtml = `<div class="dict-main-word tok" onclick="triggerWordPopup(event, '${safeWord}', 'Sözlük: ${safeWord}')" style="cursor:pointer; display:inline-block;">${word}</div><div class="dict-phonetic">/${getGreekPhonetics(word)}/</div><div class="dict-main-translation">${mainTrans}</div>`;
    } else if (currentDictMode === "tr-gr") {
      dictHtml = `<div class="dict-main-word">${word}</div><div class="dict-main-translation tok" onclick="triggerWordPopup(event, '${safeTrans}', 'Sözlük: ${safeTrans}')" style="cursor:pointer; display:inline-block; color:var(--accent2); margin-bottom: 20px; padding-bottom: 15px; border-bottom: 1px solid var(--border);">${mainTrans}</div>`;
    }

    if (data[1] && data[1].length > 0) {
      data[1].forEach((posGroup) => {
        let synHtml = `<div class="dict-pos-group"><div class="dict-pos-title">${posGroup[0]}</div><div class="dict-synonyms">`;
        posGroup[1].forEach((tr) => {
          const safeTr = tr.replace(/'/g, "\\'");
          if (currentDictMode === "tr-gr") {
            synHtml += `<span class="dict-syn-item tok" onclick="triggerWordPopup(event, '${safeTr}', 'Sözlük: ${safeTr}')" style="cursor:pointer;">${tr}</span>`;
          } else {
            synHtml += `<span class="dict-syn-item">${tr}</span>`;
          }
        });
        synHtml += `</div></div>`;
        dictHtml += synHtml;
      });
    }
    resultsContainer.innerHTML = dictHtml;
  } catch (e) {
    resultsContainer.innerHTML = `<div style="text-align:center; color:var(--error); padding:20px;">❌ Çeviri sırasında bir hata oluştu.</div>`;
  }
}

/* ==========================================
 * ALIŞTIRMALAR (PRACTICE) MOTORU
 * ========================================== */

/* ==========================================
 * ALIŞTIRMALAR (PRACTICE) MOTORU
 * ========================================== */

function getMergedPracticeCatalogForView() {
  const out = [];
  const seen = new Set();
  function add(p) {
    if (!p || !p.id) return;
    if (seen.has(p.id)) return;
    seen.add(p.id);
    out.push(p);
  }
  (typeof PRACTICE_CATALOG !== "undefined" && PRACTICE_CATALOG
    ? PRACTICE_CATALOG
    : []
  ).forEach(add);
  (window.TEACHER_PUBLIC_PRACTICES_LIST || []).forEach(add);

  const uname =
    typeof currentUsername !== "undefined" && currentUsername
      ? currentUsername
      : "";
  const urole = currentUser && currentUser.role;

  if (typeof dbUserData !== "undefined" && dbUserData && uname) {
    Object.keys(dbUserData).forEach((teacherU) => {
      const priv =
        dbUserData[teacherU] && dbUserData[teacherU].teacherPrivatePractices;
      if (!Array.isArray(priv) || !priv.length) return;
      let include = false;
      if (urole === "admin") include = true;
      else if (teacherU === uname && (urole === "teacher" || urole === "admin"))
        include = true;
      else if (urole !== "teacher" && urole !== "admin") {
        priv.forEach((p) => {
          if (
            !p ||
            !p.id ||
            typeof window.kursStudentMaySeeTeacherPrivatePractice !== "function"
          ) {
            return;
          }
          if (
            window.kursStudentMaySeeTeacherPrivatePractice(
              teacherU,
              uname,
              p.id,
            )
          ) {
            add(p);
          }
        });
        include = false;
      }
      if (include) priv.forEach(add);
    });
  }
  return out;
}

function persistPracticesCatalog() {
  try {
    localStorage.setItem("y_practices_db", JSON.stringify(PRACTICE_CATALOG));
  } catch (e) { /* ignore */ }
  if (typeof useFirebase !== "undefined" && useFirebase && typeof db !== "undefined") {
    db.collection("global").doc("practices").set({ list: PRACTICE_CATALOG }).catch(function (err) {
      console.error("persistPracticesCatalog", err);
    });
  }
}

function applyArrayOrderMoveInPlace(arr, fromIdx, toIdx) {
  const n = arr.length;
  if (fromIdx < 0 || fromIdx >= n || Number.isNaN(fromIdx)) return false;
  if (toIdx === -1) {
    if (fromIdx === n - 1) return false;
    const item = arr.splice(fromIdx, 1)[0];
    arr.push(item);
    return true;
  }
  if (toIdx >= 0 && toIdx < n) {
    if (fromIdx === toIdx) return false;
    const item = arr.splice(fromIdx, 1)[0];
    let ins = toIdx;
    if (fromIdx < toIdx) ins = toIdx - 1;
    arr.splice(ins, 0, item);
    return true;
  }
  return false;
}

function applyGlobalPracticeOrderMove(fromIdx, toIdx) {
  if (!applyArrayOrderMoveInPlace(PRACTICE_CATALOG, fromIdx, toIdx)) return;
  persistPracticesCatalog();
  if (typeof renderPracticeLibrary === "function") renderPracticeLibrary();
  renderAdminPracticeList();
}

function applyTeacherPrivatePracticeOrderMove(fromIdx, toIdx) {
  if (!currentUsername || !dbUserData[currentUsername]) return;
  const arr = dbUserData[currentUsername].teacherPrivatePractices;
  if (!Array.isArray(arr)) return;
  if (!applyArrayOrderMoveInPlace(arr, fromIdx, toIdx)) return;
  if (typeof saveDb === "function") saveDb();
  if (typeof syncCloudData === "function") syncCloudData();
  if (typeof renderPracticeLibrary === "function") renderPracticeLibrary();
  renderTeacherStudioPracticeList();
  if (typeof window.renderTeacherPrivateMaterials === "function") {
    window.renderTeacherPrivateMaterials();
  }
}

function applyTeacherPublicPracticeOrderMove(fromIdx, toIdx) {
  const me = currentUsername;
  if (!me) return;
  const full = [...(window.TEACHER_PUBLIC_PRACTICES_LIST || [])];
  const mineObjs = full.filter((p) => p && p.authorUsername === me);
  if (!applyArrayOrderMoveInPlace(mineObjs, fromIdx, toIdx)) return;
  const nonMine = full.filter((p) => !(p && p.authorUsername === me));
  const firstMineIndex = full.findIndex((p) => p && p.authorUsername === me);
  const insertAt = firstMineIndex < 0 ? nonMine.length : firstMineIndex;
  const next = nonMine.slice();
  next.splice(insertAt, 0, ...mineObjs);
  window.TEACHER_PUBLIC_PRACTICES_LIST = next;
  if (typeof useFirebase !== "undefined" && useFirebase && db) {
    db.collection("global").doc("teacher_public_practices").set({ list: next }).catch(function (e) {
      console.error("teacher_public_practices", e);
    });
  }
  if (typeof renderPracticeLibrary === "function") renderPracticeLibrary();
  renderTeacherStudioPracticeList();
}

function bindPracticeAdminListDragDrop(container) {
  if (!container || container.dataset.practiceDndBound === "1") return;
  container.dataset.practiceDndBound = "1";
  container.addEventListener("dragstart", function (e) {
    const h = e.target.closest && e.target.closest(".prac-drag-handle");
    if (!h) return;
    const row = e.target.closest(".admin-prac-row");
    if (!row || !container.contains(row)) return;
    const idx = row.getAttribute("data-prac-idx");
    const kind = row.getAttribute("data-prac-kind");
    e.dataTransfer.setData("text/plain", idx + "|" + kind);
    e.dataTransfer.effectAllowed = "move";
    row.style.opacity = "0.55";
  });
  container.addEventListener("dragend", function () {
    Array.prototype.forEach.call(container.querySelectorAll(".admin-prac-row"), function (r) {
      r.style.opacity = "";
    });
  });
  container.addEventListener("dragover", function (e) {
    const row = e.target.closest && e.target.closest(".admin-prac-row");
    if (!row || !container.contains(row)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
  });
  container.addEventListener("drop", function (e) {
    e.preventDefault();
    const row = e.target.closest && e.target.closest(".admin-prac-row");
    if (!row || !container.contains(row)) return;
    const raw = e.dataTransfer.getData("text/plain");
    const pipe = raw.indexOf("|");
    if (pipe < 0) return;
    const from = parseInt(raw.slice(0, pipe), 10);
    const fromKind = raw.slice(pipe + 1);
    const to = parseInt(row.getAttribute("data-prac-idx"), 10);
    const toKind = row.getAttribute("data-prac-kind");
    if (Number.isNaN(from) || Number.isNaN(to) || fromKind !== toKind) return;
    if (toKind === "catalog") applyGlobalPracticeOrderMove(from, to);
    else if (toKind === "private") applyTeacherPrivatePracticeOrderMove(from, to);
    else if (toKind === "public") applyTeacherPublicPracticeOrderMove(from, to);
  });
}

function findPracticeInMergedCatalog(id) {
  return (
    getMergedPracticeCatalogForView().find((p) => p.id === id) || null
  );
}

function renderPracticeLibrary() {
  const container = document.getElementById("practice-grid-container");
  let html = "";

  const merged = getMergedPracticeCatalogForView();

  // 1. Mevcut Alıştırmaları Çiz (Veritabanındaki tüm Seviyeleri otomatik bul)
  const levels = [...new Set(merged.map((p) => p.level))].sort();

  levels.forEach((level) => {
    const practicesInLevel = merged.filter((p) => p.level === level);
    const safeLevel = level.replace(/[^a-zA-Z0-9]/g, "_");
    let levelContent = "";

    const categories = [
      ...new Set(practicesInLevel.map((p) => p.category)),
    ].sort();

    categories.forEach((cat) => {
      const safeCat = safeLevel + "_" + cat.replace(/[^a-zA-Z0-9]/g, "_");
      const practicesInCat = practicesInLevel.filter((p) => p.category === cat);

      let cardsHtml = `<div class="text-grid">`;
      practicesInCat.forEach((prac) => {
        cardsHtml += `
          <div class="text-card" onclick="openPractice('${prac.id}')" style="border-color: rgba(74, 222, 128, 0.4);">
            <div class="text-card-title">${prac.title}</div>
            <div class="text-card-play" style="color:var(--success);">✏️ Alıştırmaya Başla ➔</div>
          </div>`;
      });
      cardsHtml += `</div>`;

      levelContent += `
        <div class="deck-section" style="margin: 10px 15px; border-left: 3px solid var(--success); border-radius: 0 8px 8px 0; background: rgba(0,0,0,0.2);">
          <div class="deck-header" onclick="toggleAccordion('prac-cat-${safeCat}')" style="background:transparent; padding: 12px 15px;">
            <strong style="color: var(--text); font-size: 1rem;">${cat} <span style="color:var(--text-dim); font-size:0.8rem; font-weight:normal;">(${practicesInCat.length} Alıştırma)</span></strong><span class="deck-arrow" id="arrow-prac-cat-${safeCat}">▼</span>
          </div>
          <div class="deck-content" id="content-prac-cat-${safeCat}" style="background:transparent; padding-top:5px; border-top: 1px solid rgba(255,255,255,0.05);">
            ${cardsHtml}
          </div>
        </div>`;
    });

    html += `
      <div class="deck-section" style="margin-bottom:15px; border: 1px solid var(--border);">
        <div class="deck-header" onclick="toggleAccordion('prac-lvl-${safeLevel}')" style="font-size: 1.15rem; padding: 18px 20px; background: linear-gradient(90deg, #1c212d 0%, #13161e 100%);">
          <strong>🎓 ${level} Seviyesi</strong><span class="deck-arrow" id="arrow-prac-lvl-${safeLevel}">▼</span>
        </div>
        <div class="deck-content" id="content-prac-lvl-${safeLevel}" style="padding: 5px 0 15px 0;">
          ${levelContent}
        </div>
      </div>`;
  });

  // 2. YDS Soru Bankasını Buraya "Çözüm Modu" Olarak Ekle
  if (
    typeof GLOBAL_SORU_BANKASI !== "undefined" &&
    GLOBAL_SORU_BANKASI.length > 0
  ) {
    const exams = [...new Set(GLOBAL_SORU_BANKASI.map((q) => q.exam))].sort();
    let ydsContent = `<div class="text-grid" style="padding: 10px 15px;">`;

    exams.forEach((examName) => {
      ydsContent += `
        <div class="text-card" onclick="openYdsPractice('${examName}')" style="border-color: rgba(232, 201, 109, 0.4);">
          <div class="text-card-title">${examName}</div>
          <div class="text-card-play" style="color:var(--accent2);">💡 Çözümleri Gör ➔</div>
        </div>`;
    });
    ydsContent += `</div>`;

    html += `
      <div class="deck-section" style="margin-top:25px; margin-bottom:15px; border: 1px solid var(--border);">
        <div class="deck-header" onclick="toggleAccordion('prac-lvl-yds')" style="font-size: 1.15rem; padding: 18px 20px; background: linear-gradient(90deg, #2a2015 0%, #13161e 100%);">
          <strong style="color:var(--accent2);">📝 YDS / YÖKDİL Soru Çözümleri</strong><span class="deck-arrow" id="arrow-prac-lvl-yds">▼</span>
        </div>
        <div class="deck-content" id="content-prac-lvl-yds" style="padding: 5px 0 15px 0;">
          <div style="padding: 10px 20px; color:var(--text-dim); font-size:0.95rem;">Soru bankasındaki testleri süre stresi olmadan, okuyarak ve cevapları inceleyerek çözün.</div>
          ${ydsContent}
        </div>
      </div>`;
  }

  if (html === "") {
    html = `<p style="color:var(--text-dim); text-align:center; padding: 20px;">Henüz alıştırma eklenmemiş.</p>`;
  }

  container.innerHTML = html;
}

// YDS Soru Çözüm Ekranını Açan Özel Fonksiyon
// YDS Soru Çözüm Ekranını Açan Özel Fonksiyon
window.openYdsPractice = function (examName) {
  if (!requireAuth(1)) return;

  const questions = GLOBAL_SORU_BANKASI.filter((q) => q.exam === examName);
  if (!questions || questions.length === 0) return;

  document.getElementById("practice-library-view").style.display = "none";
  document.getElementById("practice-workspace").style.display = "block";
  document.getElementById("active-practice-title").textContent =
    "Soru Çözümü: " + examName;

  // Sol Metin Panelini Gizle
  const textPanel = document.querySelector(".practice-text-panel");
  if (textPanel) textPanel.style.display = "none";

  const checkBtn = document.querySelector(
    'button[onclick="checkPracticeAnswers()"]',
  );
  if (checkBtn && checkBtn.parentElement)
    checkBtn.parentElement.style.display = "none";

  const qContainer = document.getElementById("practice-questions-content");
  let qHtml = "";

  questions.forEach((q, index) => {
    let optsHtml = "";
    for (const [key, text] of Object.entries(q.options)) {
      optsHtml += `<div style="margin-bottom: 8px; padding: 10px; border: 1px solid var(--border); border-radius: 6px; background: var(--surface-alt);">
                        <strong style="color:var(--accent); margin-right: 8px;">${key})</strong> ${tokenizePracHTML(text)}
                     </div>`;
    }

    const safeAnsKey = q.answer;
    const safeAnsText = q.options[safeAnsKey];

    // Εδώ ελέγχουμε αν υπάρχει εξήγηση (q.explanation)
    let buttonText = "👁️ Cevabı Gör / Gizle";
    let detailedExplanation = `<div style="margin-top: 8px; font-size: 1.05rem;">${tokenizePracHTML(safeAnsText)}</div>`;

    if (q.explanation && q.explanation.trim() !== "") {
      buttonText = "👁️ Cevabı ve Detaylı Çözümü Gör";
      detailedExplanation = `<div style="margin-top: 15px; border-top: 1px dashed var(--border); padding-top: 15px; font-size: 1.05rem; line-height: 1.7; color: var(--text);">${q.explanation}</div>`;
    }

    qHtml += `
      <div class="prac-q-box" style="margin-bottom: 30px; border-left: 4px solid var(--accent2); background: var(--surface); padding: 20px; box-shadow: var(--shadow);">
        <div class="prac-q-title" style="font-size: 1.15rem; line-height: 1.6; margin-bottom: 20px;">
            <strong style="color:var(--text-dim);">Soru ${index + 1}:</strong><br><br>
            ${tokenizePracHTML(q.question)}
        </div>
        <div style="margin-bottom: 20px;">
            ${optsHtml}
        </div>
        <div>
            <button class="secondary-btn" style="padding:10px 20px; font-size:0.95rem; border:1px solid var(--success); color:var(--success); background:transparent; border-radius:6px; cursor:pointer;"
                    onclick="const ansDiv = document.getElementById('yds-ans-${q.id}'); ansDiv.style.display = ansDiv.style.display === 'none' ? 'block' : 'none';">
                ${buttonText}
            </button>
        </div>
        <div id="yds-ans-${q.id}" style="display: none; margin-top: 15px; padding: 20px; background: var(--surface-alt); border: 2px solid var(--success); border-radius: 8px; color: var(--text); animation: fadeIn 0.3s ease;">
            <strong style="color:var(--success); font-size: 1.2rem; display:block; margin-bottom: 10px;">Doğru Cevap: ${safeAnsKey}</strong>
            ${detailedExplanation}
        </div>
      </div>
    `;
  });

  qContainer.innerHTML = qHtml;
};

// Alıştırma Ekranını Kapatma Fonksiyonu
function closePracticeWorkspace() {
  document.getElementById("practice-workspace").style.display = "none";
  document.getElementById("practice-library-view").style.display = "block";
  activePracticeSession = null;

  // Çıkış yaparken sol paneli ve "Cevapları Kontrol Et" butonunu eski haline getir (Normal alıştırmalar bozulmasın diye)
  const textPanel = document.querySelector(".practice-text-panel");
  if (textPanel) textPanel.style.display = "block";

  const checkBtn = document.querySelector(
    'button[onclick="checkPracticeAnswers()"]',
  );
  if (checkBtn && checkBtn.parentElement)
    checkBtn.parentElement.style.display = "block";
}

// Seçim Fonksiyonları (Butonların rengini ayarlamak için)
function selectPracOpt(qId, val) {
  document.getElementById(`btn-${qId}-true`).classList.remove("selected");
  document.getElementById(`btn-${qId}-false`).classList.remove("selected");
  document.getElementById(`btn-${qId}-${val}`).classList.add("selected");
  document.getElementById(`ans-${qId}`).value = val;
}

function selectPracMCOpt(qId, optIdx) {
  document
    .querySelectorAll(`.prac-mc-grp-${qId}`)
    .forEach((b) => b.classList.remove("selected"));
  document.getElementById(`btn-${qId}-${optIdx}`).classList.add("selected");
  document.getElementById(`ans-${qId}`).value = optIdx;
}

// Kontrol Fonksiyonu
function checkPracticeAnswers() {
  if (!activePracticeSession) return;

  let correctCount = 0;
  let totalCount = activePracticeSession.questions.length;

  activePracticeSession.questions.forEach((q) => {
    let userAns = document
      .getElementById(`ans-${q.id}`)
      .value.trim()
      .toLowerCase();
    let isCorrect = false;
    let inputElem = document.getElementById(`ans-${q.id}`); // Gizli input veya gerçek input/select

    // Temizleme (Önceki renkleri kaldır)
    if (q.type === "fill-write" || q.type === "fill-select") {
      inputElem.classList.remove("prac-correct", "prac-wrong");
    }
    if (q.type === "tf") {
      document
        .getElementById(`btn-${q.id}-true`)
        .classList.remove("prac-correct", "prac-wrong");
      document
        .getElementById(`btn-${q.id}-false`)
        .classList.remove("prac-correct", "prac-wrong");
    }
    if (q.type === "mc") {
      document
        .querySelectorAll(`.prac-mc-grp-${q.id}`)
        .forEach((b) => b.classList.remove("prac-correct", "prac-wrong"));
    }

    // Değerlendirme
    if (q.type === "tf") {
      isCorrect = userAns === String(q.answer);
      if (userAns) {
        if (isCorrect)
          document
            .getElementById(`btn-${q.id}-${userAns}`)
            .classList.add("prac-correct");
        else
          document
            .getElementById(`btn-${q.id}-${userAns}`)
            .classList.add("prac-wrong");
      }
    } else if (q.type === "mc") {
      isCorrect = userAns === String(q.answer);
      if (userAns !== "") {
        if (isCorrect)
          document
            .getElementById(`btn-${q.id}-${userAns}`)
            .classList.add("prac-correct");
        else {
          document
            .getElementById(`btn-${q.id}-${userAns}`)
            .classList.add("prac-wrong");
          document
            .getElementById(`btn-${q.id}-${q.answer}`)
            .classList.add("prac-correct"); // Doğruyu göster
        }
      }
    } else if (q.type === "fill-write" || q.type === "fill-select") {
      isCorrect = userAns === q.answer.toLowerCase();
      if (userAns !== "") {
        if (isCorrect) inputElem.classList.add("prac-correct");
        else inputElem.classList.add("prac-wrong");
      }
    }

    if (isCorrect) correctCount++;
  });

  // Sonuç Gösterimi
  const fb = document.getElementById("practice-result-feedback");
  fb.style.display = "block";

  if (correctCount === totalCount) {
    fb.innerHTML = `🎉 Muazzam! Tüm soruları doğru cevapladınız (${correctCount}/${totalCount}).`;
    fb.style.color = "var(--success)";
  } else {
    fb.innerHTML = `Gelişim var! ${totalCount} sorudan ${correctCount} tanesini doğru yaptınız. Kırmızı olanları tekrar inceleyin.`;
    fb.style.color = "var(--accent2)";
  }

  // Yazmalı boşlukta "Cevabı Gör" butonu yalnızca sonuçtan sonra aktif olsun.
  document.querySelectorAll(".cloze-reveal-btn").forEach((btn) => {
    btn.style.display = "inline-flex";
    btn.disabled = false;
    btn.style.opacity = "1";
  });
}

/* ==========================================
 * YÖNETİCİ ALIŞTIRMA (PRACTICE) EKLEME MOTORU
 * ========================================== */
/* ==========================================
 * YÖNETİCİ ALIŞTIRMA FORMU (FORM TO JSON MOTORU)
 * ========================================== */
let adminQCount = 0;

// YENİ: Soru ekle butonuna basınca ekrana soru kutucuğu çizen fonksiyon
function addAdminQuestionField() {
  adminQCount++;
  const qId = adminQCount;
  const container = document.getElementById("admin-prac-questions");

  const div = document.createElement("div");
  div.className = "admin-q-block";
  div.style.cssText =
    "background: #151923; padding: 15px; border-radius: 8px; margin-bottom: 15px; border: 1px solid #252a38; position: relative;";

  div.innerHTML = `
        <button type="button" onclick="this.parentElement.remove()" style="position:absolute; top:10px; right:15px; background:none; border:none; color:var(--error); cursor:pointer; font-weight:bold;">✕ Sil</button>
        <label style="color:var(--accent); font-size:0.9rem; font-weight:bold;">Soru ${qId} Tipi:</label>
        <select class="prac-q-type auth-input" style="padding:8px; margin-bottom:15px; margin-top:5px;" onchange="changeAdminQType(this, ${qId})">
            <option value="mc">Çoktan Seçmeli (Görseldeki gibi)</option>
            <option value="tf">Doğru / Yanlış</option>
            <option value="fill-write">Yazmalı Boşluk</option>
            <option value="fill-select">Seçmeli Boşluk (Açılır Menü)</option>
        </select>
        <div id="q-fields-${qId}" class="q-dynamic-fields">
            <input type="text" class="auth-input q-text" style="padding:10px; margin-bottom:10px;" placeholder="Soru başlığı (Opsiyonel)...">
            <input type="text" class="auth-input q-opts" style="padding:10px; margin-bottom:10px;" placeholder="Şıklar (A, B, C, D için virgülle ayırın)">
            <input type="number" class="auth-input q-ans-mc" style="padding:10px; margin-bottom:0;" placeholder="Doğru şık sırası (0=A, 1=B...)">
        </div>
    `;
  container.appendChild(div);
}

// YENİ: Soru tipi seçildiğinde altındaki kutucukları ona göre değiştiren fonksiyon
/* ==========================================
 * YÖNETİCİ ALIŞTIRMA FORMU VE ÖĞRENCİ EKRANI GÜNCELLEMESİ
 * ========================================== */

// Soru Tiplerine Göre Formu Değiştirme

// Buluta Kaydetme Fonksiyonu (Hata Çözüldü)

// YENİ: Tüm kutucukları okuyup, tek bir JSON haline getirip buluta kaydeden fonksiyon
/* ==========================================
 * YÖNETİCİ ALIŞTIRMA LİSTELEME, DÜZENLEME VE SİLME
 * ========================================== */

// 1. Yönetici Paneline Alıştırmaları Çizdirme
function renderAdminPracticeList() {
  const container = document.getElementById("admin-prac-list-container");
  if (!container) return;

  if (currentUser && currentUser.role === "teacher") {
    renderTeacherStudioPracticeList();
    return;
  }

  if (PRACTICE_CATALOG.length === 0) {
    container.innerHTML =
      '<p style="color:var(--text-dim); font-size:0.85rem;">Sistemde henüz alıştırma bulunmuyor.</p>';
    return;
  }

  let html = "";
  PRACTICE_CATALOG.forEach((p, idx) => {
    html += `
        <div class="admin-prac-row" data-prac-kind="catalog" data-prac-idx="${idx}" style="display:flex; justify-content:space-between; align-items:center; padding:10px; border-bottom:1px solid var(--border); background:var(--surface-alt); margin-bottom:5px; border-radius:6px; gap:10px;">
            <span class="prac-drag-handle" draggable="true" title="Sürükle" style="cursor:grab; color:var(--text-dim); user-select:none; flex-shrink:0; padding:4px;">⋮⋮</span>
            <div style="flex:1; min-width:0; font-size:0.85rem;">
                <span style="color:var(--text-dim);">${p.id}</span><br>
                <strong style="color:var(--text);">${p.title}</strong>
            </div>
            <div style="flex-shrink:0; display:flex; gap:5px;">
                <button type="button" class="secondary-btn" style="padding:4px 8px; font-size:0.8rem; border-color:var(--accent); color:var(--accent); background:transparent;" onclick='loadPracticeToAdminForm(${JSON.stringify(p.id)})'>✏️</button>
                <button type="button" class="secondary-btn" style="padding:4px 8px; font-size:0.8rem; border-color:var(--error); color:var(--error); background:transparent;" onclick='deletePracticeFromAdmin(${JSON.stringify(p.id)})'>🗑️</button>
            </div>
        </div>`;
  });
  html += `
        <div class="admin-prac-row" data-prac-kind="catalog" data-prac-idx="-1" style="display:flex; align-items:center; padding:8px 10px; border:1px dashed var(--border); border-radius:6px; color:var(--text-dim); font-size:0.85rem; gap:10px;">
            <span style="width:28px; flex-shrink:0;"></span>
            <span>⬇ Listenin <strong>sonuna</strong> taşımak için satırı buraya bırakın</span>
        </div>`;
  container.innerHTML = html;
  bindPracticeAdminListDragDrop(container);
}

function renderTeacherStudioPracticeList() {
  const container = document.getElementById("admin-prac-list-container");
  if (!container || !currentUsername) return;

  const priv =
    typeof window.getTeacherPrivatePractices === "function"
      ? window.getTeacherPrivatePractices() || []
      : [];
  const pubAll = window.TEACHER_PUBLIC_PRACTICES_LIST || [];
  const pubOwn = pubAll.filter(
    (p) => p && p.authorUsername === currentUsername,
  );

  if (priv.length === 0 && pubOwn.length === 0) {
    container.innerHTML =
      '<p style="color:var(--text-dim); font-size:0.85rem;">Henüz özel veya genel alıştırmanız yok. Yukarıdaki formdan ekleyin.</p>';
    return;
  }

  const rowTpl = (p, idx, kind) => {
    const src = kind === "public" ? "public" : "private";
    return `
        <div class="admin-prac-row" data-prac-kind="${kind}" data-prac-idx="${idx}" style="display:flex; justify-content:space-between; align-items:center; padding:10px; border-bottom:1px solid var(--border); background:var(--surface-alt); margin-bottom:5px; border-radius:6px; gap:10px;">
            <span class="prac-drag-handle" draggable="true" title="Sürükle" style="cursor:grab; color:var(--text-dim); user-select:none; flex-shrink:0; padding:4px;">⋮⋮</span>
            <div style="flex:1; min-width:0; font-size:0.85rem;">
                <span style="color:var(--text-dim);">${p.id}</span><br>
                <strong style="color:var(--text);">${p.title}</strong>
            </div>
            <div style="flex-shrink:0; display:flex; gap:5px;">
                <button type="button" class="secondary-btn" style="padding:4px 8px; font-size:0.8rem; border-color:var(--accent); color:var(--accent); background:transparent;" onclick='loadPracticeToAdminForm(${JSON.stringify(p.id)}, ${JSON.stringify(src)})'>✏️</button>
                <button type="button" class="secondary-btn" style="padding:4px 8px; font-size:0.8rem; border-color:var(--error); color:var(--error); background:transparent;" onclick='deletePracticeFromAdmin(${JSON.stringify(p.id)}, ${JSON.stringify(src)})'>🗑️</button>
            </div>
        </div>`;
  };

  let html = "";

  if (priv.length > 0) {
    html += `<div style="color:var(--accent); font-weight:bold; margin:4px 0 8px 0; font-size:0.9rem;">🔒 Özel alıştırmalar</div>`;
    priv.forEach((p, idx) => {
      html += rowTpl(p, idx, "private");
    });
    html += `
        <div class="admin-prac-row" data-prac-kind="private" data-prac-idx="-1" style="display:flex; align-items:center; padding:8px 10px; border:1px dashed var(--border); border-radius:6px; color:var(--text-dim); font-size:0.82rem; margin-bottom:12px; gap:10px;">
            <span style="width:28px;"></span>
            <span>⬇ Özel listenin <strong>sonuna</strong> — buraya bırakın</span>
        </div>`;
  }

  if (pubOwn.length > 0) {
    html += `<div style="color:var(--accent); font-weight:bold; margin:4px 0 8px 0; font-size:0.9rem;">🌐 Genel (yayınlarım)</div>`;
    pubOwn.forEach((p, idx) => {
      html += rowTpl(p, idx, "public");
    });
    html += `
        <div class="admin-prac-row" data-prac-kind="public" data-prac-idx="-1" style="display:flex; align-items:center; padding:8px 10px; border:1px dashed var(--border); border-radius:6px; color:var(--text-dim); font-size:0.82rem; gap:10px;">
            <span style="width:28px;"></span>
            <span>⬇ Genel listenin <strong>sonuna</strong> — buraya bırakın</span>
        </div>`;
  }

  container.innerHTML = html;
  bindPracticeAdminListDragDrop(container);
}

// 2. Alıştırmayı Kalıcı Olarak Silme
function deletePracticeFromAdmin(id, source) {
  if (
    !confirm(
      `"${id}" ID'li alıştırmayı KALICI OLARAK silmek istediğinize emin misiniz?`,
    )
  ) {
    return;
  }

  if (currentUser && currentUser.role === "teacher") {
    if (source === "public") {
      const list = [...(window.TEACHER_PUBLIC_PRACTICES_LIST || [])];
      const next = list.filter(
        (p) =>
          !(
            p.id === id &&
            p.authorUsername === currentUsername
          ),
      );
      window.TEACHER_PUBLIC_PRACTICES_LIST = next;
      if (typeof useFirebase !== "undefined" && useFirebase && db) {
        db.collection("global").doc("teacher_public_practices").set({ list: next });
      }
    } else {
      if (!dbUserData[currentUsername]) return;
      const arr = dbUserData[currentUsername].teacherPrivatePractices || [];
      dbUserData[currentUsername].teacherPrivatePractices = arr.filter(
        (p) => p.id !== id,
      );
      if (typeof saveDb === "function") saveDb();
      if (typeof syncCloudData === "function") syncCloudData();
    }
    if (typeof renderPracticeLibrary === "function") renderPracticeLibrary();
    renderTeacherStudioPracticeList();
    if (typeof window.renderTeacherPrivateMaterials === "function") {
      window.renderTeacherPrivateMaterials();
    }
    showToastMessage("🗑️ Alıştırma silindi.");
    return;
  }

  PRACTICE_CATALOG = PRACTICE_CATALOG.filter((p) => p.id !== id);
  persistPracticesCatalog();
  renderPracticeLibrary();
  renderAdminPracticeList();
  showToastMessage("🗑️ Alıştırma başarıyla silindi.");
}

// 3. Düzenlemek İçin Alıştırmayı Forma Doldurma

/* ==========================================
 * ALIŞTIRMA (PRACTICE) METİN İÇİ MOTORU (CLOZE TEST)
 * ========================================== */

// 1. Metin ve boşluk motoru

/* ==========================================
 * ALIŞTIRMA (PRACTICE) METİN İÇİ MOTORU (CLOZE TEST)
 * ========================================== */

// Tek satır: \s+ ile bölününce \n kaybolduğu için satır bazlı işliyoruz.
function tokenizePracHTMLLine(line) {
  if (line == null) return "";
  let html = "";
  let safeSentence = line.replace(/'/g, "\\'").replace(/"/g, '\\"');
  const parts = line.split(/(<[^>]*>|\s+)/);
  parts.forEach((token) => {
    if (!token) return;
    if (token.startsWith("<")) {
      html += token;
    } else if (/[\u0370-\u03FF]/.test(token)) {
      let safeWord = token.replace(/'/g, "\\'").replace(/"/g, '\\"');
      html += `<span class="tok" onclick="event.stopPropagation(); triggerWordPopup(event, '${safeWord}', '${safeSentence}')">${token}</span>`;
    } else {
      html += token;
    }
  });
  return html;
}

// Düz metinleri ve şıkları tokenize etmek için
function tokenizePracHTML(text) {
  if (!text) return "";
  return String(text)
    .split(/\r?\n/)
    .map((line) => tokenizePracHTMLLine(line))
    .join("<br>");
}

// 1. Metin ve boşluk motoru (Inputlar Metin İçinde)
function tokenizePracTextLine(line, questionsArray) {
  if (line == null) return "";
  let html = "";
  let safeSentence = line.replace(/'/g, "\\'").replace(/"/g, '\\"');

  const parts = line.split(/(<[^>]*>|\s+|\[\d+\])/);

  parts.forEach((token) => {
    if (!token) return;

    let clozeMatch = token.match(/^\[(\d+)\]$/);

    if (clozeMatch) {
      let num = parseInt(clozeMatch[1]);
      let qIdx = num - 1;
      let q =
        questionsArray && questionsArray.length > qIdx
          ? questionsArray[qIdx]
          : null;

      if (q && q.type === "fill-write") {
        q.isRenderedInline = true;
        const safeAns = q.answer ? q.answer.replace(/'/g, "\\'") : "";

        html += `<span style="white-space: nowrap; display:inline-flex; align-items:center;">
                        <input type="text" class="prac-input cloze-inline-input" id="ans-${q.id}" autocomplete="off" placeholder="..." onclick="event.stopPropagation()">
                        <button class="secondary-btn cloze-reveal-btn" style="padding:2px 6px; font-size:0.9rem; border:1px solid var(--accent2); color:var(--accent2); background:transparent; border-radius:4px; cursor:pointer; margin-left:4px; display:none; opacity:0.5;" onclick="event.stopPropagation(); document.getElementById('ans-${q.id}').value = '${safeAns}'; this.style.opacity='0.5';" title="Cevabı Gör" disabled>👁️</button>
                     </span>`;
      } else if (q && q.type === "fill-select") {
        q.isRenderedInline = true;
        let opts = `<option value="" disabled selected>Seç...</option>`;
        if (q.options)
          q.options.forEach((opt) => {
            opts += `<option value="${opt}">${opt}</option>`;
          });
        html += `<select class="prac-select cloze-inline-select" id="ans-${q.id}" onclick="event.stopPropagation()">${opts}</select>`;
      } else {
        html += `<span class="cloze-number">${num}</span>`;
      }
    } else if (token.startsWith("<")) {
      html += token;
    } else if (/[\u0370-\u03FF]/.test(token)) {
      let safeWord = token.replace(/'/g, "\\'").replace(/"/g, '\\"');
      html += `<span class="tok" onclick="event.stopPropagation(); triggerWordPopup(event, '${safeWord}', '${safeSentence}')">${token}</span>`;
    } else {
      html += token;
    }
  });

  return html;
}

function tokenizePracText(text, questionsArray = null) {
  if (!text) return "";
  return String(text)
    .split(/\r?\n/)
    .map((line) => tokenizePracTextLine(line, questionsArray))
    .join("<br>");
}

// 2. Öğrenci Ekranı (Okuma ve Çözme Arayüzü)
function openPractice(id) {
  if (!requireAuth(1)) return;

  const prac = findPracticeInMergedCatalog(id);
  if (!prac) return;
  activePracticeSession = prac;

  // İnline bayraklarını sıfırla
  if (!prac.questions) prac.questions = [];
  if (prac.questions)
    prac.questions.forEach((q) => (q.isRenderedInline = false));

  document.getElementById("practice-library-view").style.display = "none";
  document.getElementById("practice-workspace").style.display = "block";
  document.getElementById("active-practice-title").textContent = prac.title;

  // METNİ VE İÇİNDEKİ BOŞLUKLARI ÇİZ
  document.getElementById("practice-text-content").innerHTML = tokenizePracText(
    prac.text,
    prac.questions,
  );

  const qContainer = document.getElementById("practice-questions-content");
  let qHtml = "";
  let hasBottomQuestions = false;

  prac.questions.forEach((q, index) => {
    // Eğer soru metnin içine gömüldüyse (Yazmalı/Seçmeli boşluk), aşağıdaki soru paneline tekrar çizme!
    if (q.isRenderedInline) return;

    hasBottomQuestions = true;
    qHtml += `<div class="prac-q-box" id="prac-box-${q.id}">`;

    if (q.type === "tf") {
      qHtml += `<div class="prac-q-title">${index + 1}. ${tokenizePracHTML(q.question)}</div>`;
      qHtml += `<button class="prac-tf-btn" id="btn-${q.id}-true" onclick="selectPracOpt('${q.id}', 'true')">🟢 Σωστό (Doğru)</button>`;
      qHtml += `<button class="prac-tf-btn" id="btn-${q.id}-false" onclick="selectPracOpt('${q.id}', 'false')">🔴 Λάθος (Yanlış)</button>`;
      qHtml += `<input type="hidden" id="ans-${q.id}" value="">`;
    } else if (q.type === "mc") {
      qHtml += `<div class="prac-q-title">${index + 1}. ${tokenizePracHTML(q.question)}</div>`;
      if (q.options) {
        q.options.forEach((opt, optIdx) => {
          qHtml += `<button class="prac-mc-btn prac-mc-grp-${q.id}" id="btn-${q.id}-${optIdx}" onclick="selectPracMCOpt('${q.id}', '${optIdx}')">${tokenizePracHTML(opt)}</button>`;
        });
      }
      qHtml += `<input type="hidden" id="ans-${q.id}" value="">`;
    }
    qHtml += `</div>`;
  });

  // Eğer tüm sorular metnin içindeyse, Sorular panelinde bilgilendirme göster
  if (!hasBottomQuestions) {
    qContainer.innerHTML = `<div style="text-align:center; color:var(--text-dim); font-style:italic; padding:20px;">Tüm sorular metnin içine yerleştirilmiştir. Lütfen boşlukları yukarıdaki metin üzerinden doldurun.</div>`;
  } else {
    qContainer.innerHTML = qHtml;
  }

  document.getElementById("practice-result-feedback").style.display = "none";
}

/* ==========================================
 * YÖNETİCİ PANELİ KONTROLLERİ (FORM VE KAYIT)
 * ========================================== */

function collectPracticeQuestionsFromAdminForm() {
  const questions = [];
  let hasError = false;
  const qBlocks = document.querySelectorAll(
    "#admin-prac-questions .admin-q-block",
  );
  qBlocks.forEach((block, idx) => {
    const type = block.querySelector(".prac-q-type").value;
    let qObj = { id: "q" + (idx + 1), type: type };

    if (type === "tf") {
      qObj.question = block.querySelector(".q-text").value.trim();
      qObj.answer = block.querySelector(".q-ans-tf").value;
      if (!qObj.question) hasError = true;
    } else if (type === "mc") {
      qObj.question = block.querySelector(".q-text").value.trim();
      const optsStr = block.querySelector(".q-opts").value.trim();
      qObj.options = optsStr
        .split(",")
        .map((s) => s.trim())
        .filter((s) => s);
      qObj.answer = block.querySelector(".q-ans-mc").value.trim();
      if (!qObj.question || qObj.options.length < 2 || qObj.answer === "")
        hasError = true;
    } else if (type === "fill-write") {
      qObj.question = "";
      qObj.answer = block.querySelector(".q-ans-fw").value.trim();
      if (!qObj.answer) hasError = true;
    } else if (type === "fill-select") {
      qObj.question = "";
      const optsStr = block.querySelector(".q-opts").value.trim();
      qObj.options = optsStr
        .split(",")
        .map((s) => s.trim())
        .filter((s) => s);
      qObj.answer = block.querySelector(".q-ans-fs").value.trim();
      if (qObj.options.length < 2 || !qObj.answer) hasError = true;
    }

    const explanationBox = block.querySelector(".q-explanation");
    if (explanationBox) {
      let expText = explanationBox.innerHTML.trim();
      if (expText === "<br>" || expText === "<div><br></div>") expText = "";
      qObj.explanation = expText;
    }

    questions.push(qObj);
  });
  return { questions, hasError };
}

function clearAdminPracticeFormFields() {
  const idEl = document.getElementById("admin-prac-id");
  const titleEl = document.getElementById("admin-prac-title");
  const textEl = document.getElementById("admin-prac-text");
  const qEl = document.getElementById("admin-prac-questions");
  if (idEl) idEl.value = "";
  if (titleEl) titleEl.value = "";
  if (textEl) textEl.innerHTML = "";
  if (qEl) qEl.innerHTML = "";
  if (typeof adminQCount !== "undefined") adminQCount = 0;
}

function escapeHtmlForEditor(text) {
  return String(text || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getAdminPracticeTextValue() {
  const el = document.getElementById("admin-prac-text");
  if (!el) return "";
  let html = (el.innerHTML || "").trim();
  if (html === "<br>" || html === "<div><br></div>") html = "";
  return html;
}

function setAdminPracticeTextValue(rawText) {
  const el = document.getElementById("admin-prac-text");
  if (!el) return;
  const text = String(rawText || "");
  // Eski düz metin kayıtlarında satır sonlarını koruyup editörde göster.
  if (!/[<>]/.test(text)) {
    el.innerHTML = escapeHtmlForEditor(text).replace(/\r?\n/g, "<br>");
    return;
  }
  el.innerHTML = text;
}

function changeAdminQType(selectElem, qId) {
  const type = selectElem.value;
  const container = document.getElementById(`q-fields-${qId}`);

  let fieldsHtml = "";

  if (type === "tf") {
    fieldsHtml = `
            <input type="text" class="auth-input q-text" style="padding:10px; margin-bottom:10px;" placeholder="Soru cümlesi...">
            <select class="auth-input q-ans-tf" style="padding:10px; margin-bottom:0;"><option value="true">Doğru (Σωστό)</option><option value="false">Yanlış (Λάθος)</option></select>
        `;
  } else if (type === "mc") {
    fieldsHtml = `
            <input type="text" class="auth-input q-text" style="padding:10px; margin-bottom:10px;" placeholder="Soru cümlesi...">
            <input type="text" class="auth-input q-opts" style="padding:10px; margin-bottom:10px;" placeholder="Şıklar (Virgülle ayırın: Elma,Armut,Muz)">
            <input type="number" class="auth-input q-ans-mc" style="padding:10px; margin-bottom:0;" placeholder="Doğru şıkkın sırası (0'dan başlar: 0, 1, 2...)">
        `;
  } else if (type === "fill-write") {
    fieldsHtml = `
            <div style="color:var(--text-dim); font-size:0.85rem; margin-bottom:10px;">💡 Bu soru doğrudan metin içindeki boşlukta gösterilecektir.</div>
            <input type="text" class="auth-input q-ans-fw" style="padding:10px; margin-bottom:0;" placeholder="Doğru Cevap (Yazılacak kelime)">
        `;
  } else if (type === "fill-select") {
    fieldsHtml = `
            <div style="color:var(--text-dim); font-size:0.85rem; margin-bottom:10px;">💡 Bu soru doğrudan metin içindeki boşlukta açılır menü olarak gösterilecektir.</div>
            <input type="text" class="auth-input q-opts" style="padding:10px; margin-bottom:10px;" placeholder="Şıklar (Virgülle ayırın: είναι, έχει, κάνει)">
            <input type="text" class="auth-input q-ans-fs" style="padding:10px; margin-bottom:0;" placeholder="Doğru Cevap (Kelimenin aynısı)">
        `;
  }

  // TIKLANABİLİR, KOPYALA-YAPIŞTIR DESTEKLİ ZENGİN METİN KUTUSU
  fieldsHtml += `
        <div style="margin-top: 15px; border-top: 1px dashed var(--border); padding-top: 15px;">
            <label style="color:var(--accent2); font-size:0.95rem; font-weight:bold; display:block; margin-bottom:5px;">📖 Detaylı Çözüm / Konu Anlatımı (İsteğe Bağlı):</label>
            <div style="font-size:0.8rem; color:var(--text-dim); margin-bottom:10px;">
                💡 Word'den veya internetten kopyaladığınız tablolu, renkli, kalın yazıları buraya <b>doğrudan yapıştırabilirsiniz</b>. Biçimlendirmeler korunur.
            </div>
            <div class="q-explanation" contenteditable="true" style="min-height: 80px; max-height: 400px; overflow-y: auto; background: var(--surface-alt); color: var(--text); border: 2px dashed var(--accent2); padding: 15px; border-radius: 8px; outline: none; cursor: text;"></div>
        </div>
    `;

  container.innerHTML = fieldsHtml;
}

function savePracticeFromForm() {
  const id = document.getElementById("admin-prac-id").value.trim();
  const title = document.getElementById("admin-prac-title").value.trim();
  const level = document.getElementById("admin-prac-level").value;
  const category = document.getElementById("admin-prac-cat").value.trim();
  const text = getAdminPracticeTextValue();

  if (!id || !title || !category || !text) {
    showToastMessage(
      "❌ Lütfen temel alanları (ID, Başlık, Kategori, Metin) doldurun.",
    );
    return;
  }

  const { questions, hasError } = collectPracticeQuestionsFromAdminForm();

  if (hasError) {
    showToastMessage("❌ Soru alanlarında eksiklik var. Lütfen kontrol edin.");
    return;
  }

  if (currentUser && currentUser.role === "teacher") {
    const scope =
      document.querySelector('input[name="teacher-prac-scope"]:checked')
        ?.value || "private";
    const privList =
      typeof window.getTeacherPrivatePractices === "function"
        ? window.getTeacherPrivatePractices() || []
        : [];
    const pubList = window.TEACHER_PUBLIC_PRACTICES_LIST || [];
    const inPriv = privList.some((p) => p.id === id);
    const inPub = pubList.some(
      (p) => p.id === id && p.authorUsername === currentUsername,
    );
    if (scope === "public" && inPriv) {
      showToastMessage(
        "❌ Bu ID özel listede var. Önce özel kaydı silin veya başka ID kullanın.",
      );
      return;
    }
    if (scope === "private" && inPub) {
      showToastMessage(
        "❌ Bu ID genel listede var. Önce genel kaydı silin veya başka ID kullanın.",
      );
      return;
    }

    const newPrac = {
      id,
      title,
      level,
      category,
      text,
      questions,
      authorUsername: currentUsername,
    };

    if (scope === "public") {
      const list = [...pubList];
      const idx = list.findIndex(
        (p) => p.id === id && p.authorUsername === currentUsername,
      );
      if (idx > -1) {
        list[idx] = newPrac;
      } else {
        const idTaken = list.some((p) => p.id === id);
        if (idTaken) {
          showToastMessage("❌ Bu ID başka bir kullanıcı tarafından kullanılıyor.");
          return;
        }
        list.push(newPrac);
      }
      window.TEACHER_PUBLIC_PRACTICES_LIST = list;
      if (typeof useFirebase !== "undefined" && useFirebase && db) {
        db.collection("global").doc("teacher_public_practices").set({ list });
      }
      showToastMessage("✅ Genel alıştırma kaydedildi (tüm kullanıcılar).");
    } else {
      if (!dbUserData[currentUsername]) dbUserData[currentUsername] = {};
      if (!Array.isArray(dbUserData[currentUsername].teacherPrivatePractices)) {
        dbUserData[currentUsername].teacherPrivatePractices = [];
      }
      const arr = dbUserData[currentUsername].teacherPrivatePractices;
      const ix = arr.findIndex((p) => p.id === id);
      if (ix > -1) arr[ix] = newPrac;
      else arr.push(newPrac);
      if (typeof saveDb === "function") saveDb();
      if (typeof syncCloudData === "function") syncCloudData();
      showToastMessage("✅ Özel alıştırma kaydedildi.");
    }

    clearAdminPracticeFormFields();
    if (typeof renderPracticeLibrary === "function") renderPracticeLibrary();
    renderTeacherStudioPracticeList();
    if (typeof window.renderTeacherPrivateMaterials === "function") {
      window.renderTeacherPrivateMaterials();
    }
    return;
  }

  const newPrac = { id, title, level, category, text, questions };
  const existsIndex = PRACTICE_CATALOG.findIndex((p) => p.id === newPrac.id);

  if (existsIndex > -1) {
    PRACTICE_CATALOG[existsIndex] = newPrac;
    showToastMessage("✅ Mevcut alıştırma güncellendi!");
  } else {
    PRACTICE_CATALOG.push(newPrac);
    showToastMessage("✅ Yeni alıştırma sisteme eklendi!");
  }

  persistPracticesCatalog();

  clearAdminPracticeFormFields();

  if (typeof renderPracticeLibrary === "function") renderPracticeLibrary();
  if (typeof renderAdminPracticeList === "function") renderAdminPracticeList();
}

function loadPracticeToAdminForm(id, source) {
  let p = null;
  if (currentUser && currentUser.role === "teacher") {
    if (source === "public") {
      p = (window.TEACHER_PUBLIC_PRACTICES_LIST || []).find(
        (x) => x.id === id && x.authorUsername === currentUsername,
      );
      const pubRadio = document.querySelector(
        'input[name="teacher-prac-scope"][value="public"]',
      );
      if (pubRadio) pubRadio.checked = true;
    } else {
      p = (window.getTeacherPrivatePractices() || []).find((x) => x.id === id);
      const privRadio = document.querySelector(
        'input[name="teacher-prac-scope"][value="private"]',
      );
      if (privRadio) privRadio.checked = true;
    }
  } else {
    p = PRACTICE_CATALOG.find((x) => x.id === id);
  }
  if (!p) return;

  document.getElementById("admin-prac-id").value = p.id;
  document.getElementById("admin-prac-title").value = p.title;
  document.getElementById("admin-prac-level").value = p.level;
  document.getElementById("admin-prac-cat").value = p.category;
  setAdminPracticeTextValue(p.text);
  document.getElementById("admin-prac-questions").innerHTML = "";
  adminQCount = 0;

  if (p.questions) {
    p.questions.forEach((q) => {
      addAdminQuestionField();
      const blocks = document.querySelectorAll(".admin-q-block");
      const currentBlock = blocks[blocks.length - 1];

      const typeSelect = currentBlock.querySelector(".prac-q-type");
      typeSelect.value = q.type;
      changeAdminQType(typeSelect, adminQCount);

      if (q.type === "tf") {
        currentBlock.querySelector(".q-text").value = q.question || "";
        currentBlock.querySelector(".q-ans-tf").value = q.answer || "true";
      } else if (q.type === "mc") {
        currentBlock.querySelector(".q-text").value = q.question || "";
        currentBlock.querySelector(".q-opts").value = (q.options || []).join(
          ", ",
        );
        currentBlock.querySelector(".q-ans-mc").value = q.answer || "0";
      } else if (q.type === "fill-write") {
        currentBlock.querySelector(".q-ans-fw").value = q.answer || "";
      } else if (q.type === "fill-select") {
        currentBlock.querySelector(".q-opts").value = (q.options || []).join(
          ", ",
        );
        currentBlock.querySelector(".q-ans-fs").value = q.answer || "";
      }

      // YENİ EKLENEN KISIM: Düzenleme modunda açıklamayı geri getir
      const explanationBox = currentBlock.querySelector(".q-explanation");
      if (explanationBox && q.explanation) {
        explanationBox.innerHTML = q.explanation;
      }
    });
  }

  showToastMessage(
    "✏️ Alıştırma düzenleme moduna alındı. Değişiklikleri yapıp Kaydet'e basın.",
  );
  document
    .getElementById("admin-modal")
    .querySelector(".modal-box")
    .scrollTo({ top: 0, behavior: "smooth" });
}

/* ==========================================
 * OKUMA PANELİ TEMİZLEME MOTORU
 * ========================================== */
function clearReader() {
  const readerDiv = document.getElementById("reader");
  if (readerDiv) {
    // Eğer o an okunan bir ses varsa anında sustur
    if (typeof stopTTS === "function") {
      stopTTS();
    } else if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }

    // Ekrana basılan metni tamamen sil
    readerDiv.innerHTML = "";

    // (İsteğe bağlı) Eğer "Kendi Metnimi Gir" kutusunu da silsin isterseniz:
    // const inputText = document.getElementById('input-text');
    // if(inputText) inputText.value = '';

    showToastMessage("🧹 Okuma alanı temizlendi.");
  }
}

/* ==========================================
 * ☀️/🌙 TEMA (DARK/LIGHT MODE) MOTORU
 * ========================================== */

// Sayfa yüklendiğinde kullanıcının tercihini hafızadan çek ve uygula
function initTheme() {
  const savedTheme = localStorage.getItem("y_theme") || "light"; // Varsayılan: aydınlık
  const themeBtn = document.getElementById("theme-toggle-btn");

  if (savedTheme === "light") {
    document.body.classList.add("light-theme");
    if (themeBtn) themeBtn.textContent = "🌙"; // Açık temadaysa Ay ikonu göster
  } else {
    document.body.classList.remove("light-theme");
    if (themeBtn) themeBtn.textContent = "☀️"; // Karanlık temadaysa Güneş ikonu göster
  }
}

// Butona tıklandığında temayı değiştir
function toggleTheme() {
  const isLight = document.body.classList.toggle("light-theme");
  const themeBtn = document.getElementById("theme-toggle-btn");

  if (isLight) {
    localStorage.setItem("y_theme", "light");
    if (themeBtn) themeBtn.textContent = "🌙";
    showToastMessage("☀️ Açık temaya geçildi.");
  } else {
    localStorage.setItem("y_theme", "dark");
    if (themeBtn) themeBtn.textContent = "☀️";
    showToastMessage("🌙 Karanlık temaya geçildi.");
  }
}

// Sistemi başlattığımızda temayı kontrol etmesini sağla
document.addEventListener("DOMContentLoaded", initTheme);
// Eğer script defer/async yükleniyorsa doğrudan da çağırabiliriz:
initTheme();
/* ==========================================
 * YDS SORU ÇÖZÜMÜ / KONU ANLATIMI YÖNETİMİ
 * ========================================== */

// 1. Soru Bankasındaki Sınavları Bulup Dropdown'a Doldurur
function populateAdminYdsExams() {
  const examSelect = document.getElementById("admin-yds-exam-select");
  if (!examSelect || typeof GLOBAL_SORU_BANKASI === "undefined") return;

  const exams = [...new Set(GLOBAL_SORU_BANKASI.map((q) => q.exam))].sort();

  examSelect.innerHTML =
    '<option value="">-- Önce Sınav Seçin --</option>' +
    exams.map((exam) => `<option value="${exam}">${exam}</option>`).join("");

  document.getElementById("admin-yds-q-select").innerHTML =
    '<option value="">-- Sonra Soru Seçin --</option>';
  document.getElementById("admin-yds-q-preview").innerHTML =
    "Soru önizlemesi burada görünecek...";
  document.getElementById("admin-yds-explanation").innerHTML = "";
}

// 2. Seçilen Sınava Ait Soruları Dropdown'a Doldurur
function loadAdminYdsQuestions() {
  const examName = document.getElementById("admin-yds-exam-select").value;
  const qSelect = document.getElementById("admin-yds-q-select");

  if (!examName) {
    qSelect.innerHTML = '<option value="">-- Sonra Soru Seçin --</option>';
    return;
  }

  const questions = GLOBAL_SORU_BANKASI.filter((q) => q.exam === examName);
  qSelect.innerHTML =
    '<option value="">-- Sonra Soru Seçin --</option>' +
    questions.map((q, index) => `<option value="${q.id}">Soru ${index + 1} - (${q.category})</option>`).join("");

  document.getElementById("admin-yds-q-preview").innerHTML =
    "Soru önizlemesi burada görünecek...";
  document.getElementById("admin-yds-explanation").innerHTML = "";
}

// 3. Soru Seçildiğinde Soruyu Önizletir ve Varsa Eski Çözümü Getirir
function loadAdminYdsExplanation() {
  const qId = document.getElementById("admin-yds-q-select").value;
  const preview = document.getElementById("admin-yds-q-preview");
  const expBox = document.getElementById("admin-yds-explanation");

  if (!qId) {
    preview.innerHTML = "Soru önizlemesi burada görünecek...";
    expBox.innerHTML = "";
    return;
  }

  const q = GLOBAL_SORU_BANKASI.find((x) => String(x.id) === String(qId));

  if (q) {
    preview.innerHTML = `<strong style="color:var(--accent);">Soru:</strong> ${q.question}<br><br><strong style="color:var(--success);">Doğru Cevap:</strong> ${q.answer} - ${q.options[q.answer]}`;
    expBox.innerHTML = q.explanation || ""; 
  } else {
    preview.innerHTML =
      '<span style="color:var(--error);">Soru veritabanında bulunamadı. ID hatası olabilir.</span>';
  }
}

// 4. Yazılan Açıklamayı Soru Bankasına Kaydeder (Zorunlu Bulut Senkronizasyonu)
function saveYdsExplanation() {
    const qId = document.getElementById('admin-yds-q-select').value;
    if (!qId) {
        showToastMessage("❌ Lütfen önce bir soru seçin!");
        return;
    }

    const expBox = document.getElementById('admin-yds-explanation');
    let expText = expBox.innerHTML.trim();
    if(expText === '<br>' || expText === '<div><br></div>') expText = '';

    const qIndex = GLOBAL_SORU_BANKASI.findIndex(x => String(x.id) === String(qId));
    
    if (qIndex > -1) {
        GLOBAL_SORU_BANKASI[qIndex].explanation = expText;
        
        let savedExplanations = JSON.parse(localStorage.getItem('y_yds_explanations')) || {};
        savedExplanations[qId] = expText;
        localStorage.setItem('y_yds_explanations', JSON.stringify(savedExplanations));
        
        if (typeof db !== 'undefined' && db !== null) {
            db.collection("global").doc("yds_explanations").set(savedExplanations, { merge: true })
              .then(() => console.log("☁️ Çözüm Firebase bulutuna başarıyla kaydedildi!"))
              .catch(err => console.error("Firebase kayıt hatası:", err));
        }
        
        showToastMessage("✅ Soru çözümü buluta ve cihaza kaydedildi!");
        
        if(typeof openYdsPractice === 'function') {
            const examName = document.getElementById('admin-yds-exam-select').value;
            if(document.getElementById('practice-workspace').style.display === 'block') {
                openYdsPractice(examName); 
            }
        }
    } else {
        showToastMessage("❌ Kayıt başarısız! Soru listede bulunamadı.");
    }
}

// 5. Başka Cihazdan (Örn: Telefondan) Girildiğinde Çözümleri ANINDA Çeken (Canlı) Fonksiyon
function listenForYdsExplanations() {
    if (typeof db !== 'undefined' && db !== null) {
        db.collection("global").doc("yds_explanations").onSnapshot((doc) => {
            if (doc.exists) {
                const cloudExplanations = doc.data();
                
                localStorage.setItem('y_yds_explanations', JSON.stringify(cloudExplanations));
                
                if (typeof GLOBAL_SORU_BANKASI !== 'undefined' && GLOBAL_SORU_BANKASI.length > 0) {
                    for (let qId in cloudExplanations) {
                        const realQ = GLOBAL_SORU_BANKASI.find(q => String(q.id) === String(qId));
                        if (realQ) {
                            realQ.explanation = cloudExplanations[qId];
                        }
                    }
                }
                console.log("☁️ 🔄 YDS Çözümleri Firebase'den CANLI olarak çekildi!");
            }
        }, (error) => {
            if (error && error.code === "permission-denied") return;
            console.warn("Firebase YDS canlı dinleme hatası:", error);
        });
    }
}

// Telefonun internet hızına bağlı kalmamak için 2 saniye sonra canlı dinlemeyi başlat
setTimeout(listenForYdsExplanations, 2000);

// 6. Sisteme "Yazılan Açıklamaları Hatırla" Mantığını Aşılayan Güçlü Tetikleyici
setInterval(() => {
    if (typeof GLOBAL_SORU_BANKASI === 'undefined' || GLOBAL_SORU_BANKASI.length === 0) return;
    
    const savedExplanations = JSON.parse(localStorage.getItem('y_yds_explanations'));
    if (savedExplanations) {
        for (let qId in savedExplanations) {
            const realQ = GLOBAL_SORU_BANKASI.find(q => String(q.id) === String(qId));
            if (realQ && realQ.explanation !== savedExplanations[qId]) {
                realQ.explanation = savedExplanations[qId];
            }
        }
    }
}, 2000);


window.GLOBAL_LESSONS = JSON.parse(localStorage.getItem('y_lessons_db')) || [];

/* ==========================================
 * YDS / SINAV SİSTEMİ VERİ ÇEKME VE ÇİZDİRME MOTORU
 * ========================================== */

window.GLOBAL_SORU_BANKASI = [];

// 1. SORULARI EKRANA KARTLAR HALİNDE ÇİZEN FONKSİYON
window.renderExamLibrary = function() {
  const container = document.getElementById("exam-grid-container");
  if (!container) return;

  // Soru yoksa ekrana uyarı bas
  if (!window.GLOBAL_SORU_BANKASI || window.GLOBAL_SORU_BANKASI.length === 0) {
      container.innerHTML = `
        <div style='text-align:center; padding:30px; background:var(--surface-alt); border-radius:12px; border:1px solid var(--border);'>
          <h3 style='color:var(--error); margin-bottom:10px;'>⚠️ Sınav Verileri Bulunamadı</h3>
          <p style='color:var(--text-dim);'>Sistem <b>sinavlar</b> klasöründeki JSON dosyalarını okuyamadı.<br><br>
          💡 <b>Not:</b> Projeyi doğrudan çift tıklayarak (file://) açtıysanız çalışmaz. VS Code üzerinden <b>Live Server</b> ile açmayı deneyin.</p>
        </div>`;
      return;
  }

  // Soruları sınav adına göre grupla ve ekrana çiz
  const exams = [...new Set(window.GLOBAL_SORU_BANKASI.map((q) => q.exam))];
  let html = "";
  
  exams.forEach((examName, index) => {
    const safeExamId = "exam_lvl_" + index;
    const examQuestions = window.GLOBAL_SORU_BANKASI.filter((q) => q.exam === examName);
    const categories = [...new Set(examQuestions.map((q) => q.category))];
    let catHtml = "";
    
    categories.forEach((cat) => {
      const qCount = examQuestions.filter((q) => q.category === cat).length;
      catHtml += `<div style="display:flex; justify-content:space-between; align-items:center; padding: 15px; background:var(--surface); border:1px solid var(--border); border-radius:8px; margin-bottom:10px;">
                    <div>
                      <div style="color:var(--text); font-weight:bold; font-size:1.1rem;">${cat}</div>
                      <div style="color:var(--text-dim); font-size:0.9rem;">Toplam ${qCount} Soru</div>
                    </div>
                    <button class="main-btn" style="padding: 10px 20px; background:var(--accent);" onclick="startExamSession('${examName}', '${cat}')">Sınava Başla ➔</button>
                  </div>`;
    });
    
    html += `<div class="deck-section" style="margin-bottom:15px; border: 1px solid var(--border);">
               <div class="deck-header" onclick="toggleAccordion('${safeExamId}')" style="font-size: 1.15rem; padding: 18px 20px; background:var(--surface-alt);">
                 <strong>📂 ${examName}</strong><span class="deck-arrow" id="arrow-${safeExamId}">▼</span>
               </div>
               <div class="deck-content" id="content-${safeExamId}" style="padding: 15px;">${catHtml}</div>
             </div>`;
  });
  
  container.innerHTML = html;
};

// 2. KLASÖRDEN JSON DOSYALARINI ÇEKEN FONKSİYON
window.fetchExamData = async function() {
  try {
    // Önce gömülü veriyi dene (file:// protokolü için)
    if (window.GLOBAL_SORU_BANKASI_EMBEDDED && window.GLOBAL_SORU_BANKASI_EMBEDDED.length > 0) {
      window.GLOBAL_SORU_BANKASI = window.GLOBAL_SORU_BANKASI_EMBEDDED;
      GLOBAL_SORU_BANKASI.length = 0;
      window.GLOBAL_SORU_BANKASI_EMBEDDED.forEach(q => GLOBAL_SORU_BANKASI.push(q));
      window.renderExamLibrary();
      if (typeof window.renderPracticeLibrary === 'function') window.renderPracticeLibrary();
      return;
    }

    const EXAM_FILES = [
      'sinavlar/yds_2007_kasım.json',
      'sinavlar/yds_2008_mayis.json',
      'sinavlar/yds_sinavlari.json'
    ];

    window.GLOBAL_SORU_BANKASI = [];

    const fetchPromises = EXAM_FILES.map(file =>
      fetch(file)
        .then(res => {
            if (!res.ok) return [];
            return res.json();
        })
        .catch(err => {
            console.error(`Hata: ${file} dosyası okunamadı (CORS / Live Server hatası olabilir)`);
            return [];
        })
    );

    const results = await Promise.all(fetchPromises);

    results.forEach(examData => {
        if(Array.isArray(examData)) {
            window.GLOBAL_SORU_BANKASI = window.GLOBAL_SORU_BANKASI.concat(examData);
        }
    });

    // let GLOBAL_SORU_BANKASI (helpers.js) da güncelle
    GLOBAL_SORU_BANKASI.length = 0;
    window.GLOBAL_SORU_BANKASI.forEach(q => GLOBAL_SORU_BANKASI.push(q));

    // Veriler çekildikten sonra ekrana çiz
    window.renderExamLibrary();
    if (typeof window.renderPracticeLibrary === 'function') window.renderPracticeLibrary();

  } catch (error) {
    console.error("Sınav sistemi çöktü:", error);
  }
};

// 3. SİSTEMİ GARANTİYE ALMAK İÇİN OTOMATİK TETİKLEYİCİ (Dosyanın en altı)
setTimeout(() => {
    window.fetchExamData();
}, 1500);

/* ==========================================
 * KONU ANLATIMI - YOUTUBE DESTEKLİ MOTOR
 * ========================================== */

window.GLOBAL_LESSONS = JSON.parse(localStorage.getItem('y_lessons_db')) || [];

window.persistLessonsDb = async function () {
    try {
        localStorage.setItem('y_lessons_db', JSON.stringify(window.GLOBAL_LESSONS));
    } catch (e) { /* ignore */ }
    const cloudEnabled = !!(window.useFirebase || (typeof useFirebase !== 'undefined' && useFirebase));
    const cloudDb = window.db || (typeof db !== 'undefined' ? db : null);
    if (window.USE_STATIC_LESSONS_DB) {
        return;
    }
    if (cloudEnabled && cloudDb) {
        try {
            const lessonsCol = cloudDb.collection('global_lessons');
            const existingSnap = await lessonsCol.get();
            const existingIds = new Set(existingSnap.docs.map(function (d) { return d.id; }));

            const ops = [];
            window.GLOBAL_LESSONS.forEach(function (lesson, idx) {
                if (!lesson || typeof lesson !== "object") return;
                const rawId = String(lesson.id || "").trim();
                const docId = rawId || ("lesson_" + idx);
                const payload = {
                    ...lesson,
                    id: docId,
                    __order: idx,
                    updatedAt: Date.now(),
                };
                ops.push({ type: "set", ref: lessonsCol.doc(docId), data: payload });
                existingIds.delete(docId);
            });

            existingIds.forEach(function (id) {
                ops.push({ type: "delete", ref: lessonsCol.doc(id) });
            });

            const CHUNK_SIZE = 450;
            for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
                const batch = cloudDb.batch();
                ops.slice(i, i + CHUNK_SIZE).forEach(function (op) {
                    if (op.type === "set") batch.set(op.ref, op.data, { merge: true });
                    else if (op.type === "delete") batch.delete(op.ref);
                });
                await batch.commit();
            }

            // Geriye uyumluluk: eski istemciler global/lessons_db belgesini okuyor.
            // Aynı veriyi oraya da yazarak farklı cihaz/sürümde görünürlüğü koru.
            await cloudDb.collection('global').doc('lessons_db').set({
                list: window.GLOBAL_LESSONS,
                updatedAt: Date.now(),
            });
        } catch (err) {
            console.error('persistLessonsDb', err);
        }
    }
};

/** fromIdx: kaynak; toIdx: hedef satırın indeksi (o satırın yerine), veya -1 = listenin sonu */
window.applyLessonOrderMove = function (fromIdx, toIdx) {
    const n = window.GLOBAL_LESSONS.length;
    if (fromIdx < 0 || fromIdx >= n || Number.isNaN(fromIdx)) return;
    if (toIdx === -1) {
        if (fromIdx === n - 1) return;
        const arr = window.GLOBAL_LESSONS.slice();
        const item = arr.splice(fromIdx, 1)[0];
        arr.push(item);
        window.GLOBAL_LESSONS = arr;
    } else if (toIdx >= 0 && toIdx < n) {
        if (fromIdx === toIdx) return;
        const arr = window.GLOBAL_LESSONS.slice();
        const item = arr.splice(fromIdx, 1)[0];
        let ins = toIdx;
        if (fromIdx < toIdx) ins = toIdx - 1;
        arr.splice(ins, 0, item);
        window.GLOBAL_LESSONS = arr;
    } else {
        return;
    }
    window.persistLessonsDb();
    if (typeof window.renderLessonLibrary === 'function') window.renderLessonLibrary();
    if (typeof window.populateAdminLessons === 'function') window.populateAdminLessons();
};

function bindLessonAdminDragDrop(list) {
    if (!list || list.dataset.lessonDndBound === '1') return;
    list.dataset.lessonDndBound = '1';
    list.addEventListener('dragstart', function (e) {
        var h = e.target.closest && e.target.closest('.lesson-drag-handle');
        if (!h) return;
        var row = h.closest('.admin-lesson-row');
        if (!row || !list.contains(row)) return;
        e.dataTransfer.setData('text/plain', row.getAttribute('data-lesson-idx'));
        e.dataTransfer.effectAllowed = 'move';
        row.style.opacity = '0.55';
    });
    list.addEventListener('dragend', function () {
        Array.prototype.forEach.call(list.querySelectorAll('.admin-lesson-row'), function (r) {
            r.style.opacity = '';
        });
    });
    list.addEventListener('dragover', function (e) {
        var row = e.target.closest && e.target.closest('.admin-lesson-row');
        if (!row || !list.contains(row)) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
    });
    list.addEventListener('drop', function (e) {
        e.preventDefault();
        var row = e.target.closest && e.target.closest('.admin-lesson-row');
        if (!row || !list.contains(row)) return;
        var from = parseInt(e.dataTransfer.getData('text/plain'), 10);
        var to = parseInt(row.getAttribute('data-lesson-idx'), 10);
        if (Number.isNaN(from) || Number.isNaN(to)) return;
        window.applyLessonOrderMove(from, to);
    });
}

// 1. KAYDETME FONKSİYONU
window.saveLesson = async function() {
    const idInput = document.getElementById('admin-lesson-id');
    const titleInput = document.getElementById('admin-lesson-title');
    const bodyInput = document.getElementById('admin-lesson-body');
    const catInput = document.getElementById('admin-lesson-cat');
    const linkInput = document.getElementById('admin-lesson-link');

    if (!idInput || !idInput.value || !titleInput.value) {
        showToastMessage("❌ ID ve Başlık zorunludur!");
        return;
    }

    const normalizeLessonLink = function(raw) {
        const val = String(raw || "").trim();
        if (!val) return "";
        if (/^(https?:)?\/\//i.test(val)) return val;
        if (/^assets\/lessons\//i.test(val)) return val;
        if (/^[^\/]+\.(pdf|docx?|xhtml?|html?)$/i.test(val)) return "assets/lessons/" + val;
        return val;
    };

    const lessonData = {
        id: idInput.value.trim(),
        title: titleInput.value.trim(),
        category: catInput.value.trim() || "Genel Gramer",
        content: bodyInput.innerHTML,
        link: linkInput ? normalizeLessonLink(linkInput.value) : "",
        date: new Date().toLocaleDateString('tr-TR'),
        updatedAt: Date.now(),
    };

    const idx = window.GLOBAL_LESSONS.findIndex(l => l.id === lessonData.id);
    if (idx > -1) window.GLOBAL_LESSONS[idx] = lessonData;
    else window.GLOBAL_LESSONS.push(lessonData);

    if (typeof window.persistLessonsDb === 'function') {
        await window.persistLessonsDb();
    }

    showToastMessage("✅ Kaydedildi!");
    idInput.value = ""; titleInput.value = ""; bodyInput.innerHTML = ""; catInput.value = ""; 
    if(linkInput) linkInput.value = "";
    
    if(typeof window.renderLessonLibrary === 'function') window.renderLessonLibrary();
    if(typeof window.populateAdminLessons === 'function') window.populateAdminLessons();
};

// 2. LİSTEYİ ÇİZDİRME (YouTube Kontrolü Eklenmiş)
// 2. KARTLARI ÇİZDİRME (Klasör / akordiyon)
// Arama kutusuna her harf yazıldığında tetiklenen fonksiyon
window.filterLessons = function() {
    const query = document.getElementById('lesson-search-input').value;
    window.renderLessonLibrary(query);
};

window.LESSON_ASSET_TEXT_INDEX = window.LESSON_ASSET_TEXT_INDEX || {};
window.__lessonAssetIndexBuildInFlight = false;
window.__lessonAssetIndexKey = window.__lessonAssetIndexKey || "";

window.getLessonAssetUrl = function(lesson) {
    if (!lesson || typeof lesson !== "object") return "";
    const link = String(lesson.link || "").trim();
    if (link && /(^|\/)assets\/lessons\//i.test(link)) return link;
    const content = String(lesson.content || "");
    const m = content.match(/\[(?:pdf|doc|embed):(.+?)\]/i);
    if (m && m[1]) {
        const url = String(m[1]).trim();
        if (/(^|\/)assets\/lessons\//i.test(url)) return url;
    }
    return "";
};

window.getLessonAssetTextPath = function(assetUrl) {
    const s = String(assetUrl || "").trim();
    if (!s) return "";
    return s.replace(/\.(pdf|docx?|PDF|DOCX?)(\?.*)?$/, ".txt");
};

window.ensureLessonAssetSearchIndex = function() {
    const lessons = Array.isArray(window.GLOBAL_LESSONS) ? window.GLOBAL_LESSONS : [];
    const keys = lessons.map(function(l) {
        return String(l && l.id || "") + "|" + window.getLessonAssetUrl(l);
    }).join("||");
    if (keys === window.__lessonAssetIndexKey) return;
    window.__lessonAssetIndexKey = keys;
    if (window.__lessonAssetIndexBuildInFlight) return;
    window.__lessonAssetIndexBuildInFlight = true;

    const jobs = lessons.map(function(l) {
        const lessonId = String(l && l.id || "");
        if (!lessonId) return Promise.resolve();
        const assetUrl = window.getLessonAssetUrl(l);
        if (!assetUrl) return Promise.resolve();
        const txtPath = window.getLessonAssetTextPath(assetUrl);
        if (!txtPath) return Promise.resolve();
        if (typeof window.LESSON_ASSET_TEXT_INDEX[lessonId] === "string") return Promise.resolve();
        return fetch(txtPath)
            .then(function(res) { return res.ok ? res.text() : ""; })
            .then(function(text) {
                window.LESSON_ASSET_TEXT_INDEX[lessonId] = String(text || "");
            })
            .catch(function() {
                window.LESSON_ASSET_TEXT_INDEX[lessonId] = "";
            });
    });

    Promise.all(jobs).finally(function() {
        window.__lessonAssetIndexBuildInFlight = false;
        if (typeof window.renderLessonLibrary === "function") {
            const qEl = document.getElementById('lesson-search-input');
            const q = qEl ? qEl.value : "";
            window.renderLessonLibrary(q);
        }
    });
};

// 2. KARTLARI ÇİZDİRME (Gelişmiş Canlı Arama Destekli)
window.renderLessonLibrary = function(searchQuery = "") {
    const container = document.getElementById('lessons-grid-container');
    if(!container) return;
    if (typeof window.ensureLessonAssetSearchIndex === "function") {
        window.ensureLessonAssetSearchIndex();
    }
    
    if(window.GLOBAL_LESSONS.length === 0) {
         container.innerHTML = '<p style="color:var(--text-dim); text-align:center; padding: 20px;">Henüz konu eklenmemiş.</p>';
         return;
    }

    // Arama için harfleri küçülten ve Yunanca/Türkçe aksanları temizleyen akıllı yardımcı
    const normalizeStr = (str) => {
        if(!str) return "";
        return str.toLocaleLowerCase('tr-TR').normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    };

    let filteredLessons = window.GLOBAL_LESSONS.map((lesson) => ({ lesson, score: 0, snippet: "" }));

    const stripHtml = (html) => String(html || "").replace(/<[^>]*>/g, " ");
    const escapeHtml = (s) => String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");

    // Eğer arama kutusuna bir şey yazılmışsa dersleri filtrele
    if (searchQuery.trim() !== "") {
        const terms = normalizeStr(searchQuery).split(/\s+/).filter(Boolean);
        filteredLessons = filteredLessons
          .map((row) => {
            const l = row.lesson;
            const titleRaw = String(l.title || "");
            const categoryRaw = String(l.category || "");
            const contentRaw = stripHtml(l.content || "");
            const assetTextRaw = String((window.LESSON_ASSET_TEXT_INDEX && window.LESSON_ASSET_TEXT_INDEX[l.id]) || "");
            const title = normalizeStr(titleRaw);
            const category = normalizeStr(categoryRaw);
            const content = normalizeStr(contentRaw);
            const assetText = normalizeStr(assetTextRaw);

            let score = 0;
            terms.forEach((t) => {
              if (!t || t.length < 2) return;
              if (title.includes(t)) score += 10;
              if (category.includes(t)) score += 6;
              if (content.includes(t)) score += 3;
              if (assetText.includes(t)) score += 4;
            });

            let snippet = "";
            if (score > 0) {
              const firstTerm = terms.find((t) => t.length >= 2) || "";
              const sourceForSnippet = contentRaw || assetTextRaw;
              const normSource = normalizeStr(sourceForSnippet);
              const idx = firstTerm ? normSource.indexOf(firstTerm) : -1;
              if (idx >= 0) {
                const start = Math.max(0, idx - 55);
                const end = Math.min(sourceForSnippet.length, idx + 115);
                snippet = (start > 0 ? "... " : "") + sourceForSnippet.slice(start, end).trim() + (end < sourceForSnippet.length ? " ..." : "");
              }
            }
            return { lesson: l, score, snippet };
          })
          .filter((row) => row.score > 0)
          .sort((a, b) => b.score - a.score);
    } else {
      filteredLessons = filteredLessons.map((row) => ({ ...row, score: 0, snippet: "" }));
    }

    // Aranan kelime hiçbir derste yoksa uyarı ver
    if(filteredLessons.length === 0) {
         container.innerHTML = '<p style="color:var(--text-dim); text-align:center; padding: 20px;">Aramanıza uygun sonuç bulunamadı.</p>';
         return;
    }

    container.className = ""; 
    const categories = [...new Set(filteredLessons.map(x => x.lesson.category || "Genel Gramer"))].sort();
    let html = "";

    categories.forEach((cat, index) => {
        const safeCatId = "lesson_cat_" + index;
        const lessonsInCat = filteredLessons.filter(x => (x.lesson.category || "Genel Gramer") === cat);

        // Eğer bu kategoride filtrelenmiş bir ders yoksa bu klasörü hiç çizme
        if(lessonsInCat.length === 0) return;

        let cardsHtml = `<div class="text-grid">`;
        lessonsInCat.forEach(row => {
            const l = row.lesson;
            const linkVal = String(l.link || "");
            const isYouTube = linkVal && (linkVal.includes('youtube.com') || linkVal.includes('youtu.be'));
            const isAssetFile = l.link && /(^|\/)assets\/lessons\//i.test(String(l.link));
            const isEmbeddableRemote = !!(linkVal && (/\.(x?html?|pdf|docx?)(\?|#|$)/i.test(linkVal)));
            const hasInlineEmbedTag = /\[(pdf|doc|html|embed):/i.test(String(l.content || ""));
            const safeLessonId = String(l.id || "").replace(/\\/g, "\\\\").replace(/'/g, "\\'");
            const clickAction = (isYouTube || !l.link || isAssetFile || isEmbeddableRemote || hasInlineEmbedTag)
                ? `openLesson('${safeLessonId}')`
                : `window.open('${l.link}', '_blank')`;
            const actionText = isYouTube
                ? "📺 Videoyu İzle ➔"
                : ((isAssetFile || isEmbeddableRemote || hasInlineEmbedTag) ? "📄 Dosyayı Aç ➔" : (l.link ? "🔗 Kaynağa Git ➔" : "📖 Dersi Oku ➔"));
            const snippetHtml = row.snippet ? `<div style="color:var(--text-dim); font-size:0.82rem; line-height:1.4; margin-bottom:8px;">${escapeHtml(row.snippet)}</div>` : "";

            cardsHtml += `
            <div class="text-card" onclick="${clickAction}" style="border-color: var(--accent);">
                <div class="text-card-title" style="margin-bottom:8px;">${l.title}</div>
                ${snippetHtml}
                <div class="text-card-play" style="color:var(--accent); font-size:0.9rem;">${actionText}</div>
            </div>
            `;
        });
        cardsHtml += `</div>`;

        // ARAMA YAPILIYORSA klasörleri otomatik "AÇIK" halde (aşağı sarkmış) bırak!
        const autoOpenClass = searchQuery.trim() !== "" ? "open" : "";
        const autoOpenStyle = searchQuery.trim() !== "" ? "display:block;" : "";

        html += `
        <div class="deck-section" style="margin-bottom:15px; border: 1px solid var(--border);">
            <div class="deck-header" onclick="toggleAccordion('${safeCatId}')" style="font-size: 1.15rem; padding: 18px 20px; background: var(--surface-alt);">
                <strong>📂 ${cat} <span style="color:var(--text-dim); font-size:0.9rem; font-weight:normal;">(${lessonsInCat.length} Konu)</span></strong>
                <span class="deck-arrow ${autoOpenClass}" id="arrow-${safeCatId}">▼</span>
            </div>
            <div class="deck-content ${autoOpenClass}" id="content-${safeCatId}" style="padding: 15px; ${autoOpenStyle}">
                ${cardsHtml}
            </div>
        </div>
        `;
    });

    container.innerHTML = html;
};

window.enableLessonPopupReading = function(containerEl) {
    if (!containerEl) return;
    globalTextForTTS = "";
    allWordSpans = [];

    const SKIP_TAGS = new Set(["SCRIPT", "STYLE", "IFRAME", "TEXTAREA", "CODE", "PRE"]);
    const greekTokenRegex = /([\u0370-\u03FF\u1F00-\u1FFF]+(?:['’\-][\u0370-\u03FF\u1F00-\u1FFF]+)*)/g;

    function splitTextToInteractiveFragment(text, sentenceText) {
        const frag = document.createDocumentFragment();
        let lastIndex = 0;
        text.replace(greekTokenRegex, function(match, _g1, offset) {
            if (offset > lastIndex) {
                const plain = text.slice(lastIndex, offset);
                frag.appendChild(document.createTextNode(plain));
                globalTextForTTS += plain;
            }
            const span = document.createElement("span");
            span.className = "tok";
            span.textContent = match;
            span.dataset.start = String(globalTextForTTS.length);
            globalTextForTTS += match;
            span.dataset.end = String(globalTextForTTS.length);
            span.addEventListener("click", function(event) {
                event.stopPropagation();
                triggerWordPopup(event, match, sentenceText || text);
            });
            allWordSpans.push(span);
            frag.appendChild(span);
            lastIndex = offset + match.length;
            return match;
        });
        if (lastIndex < text.length) {
            const tail = text.slice(lastIndex);
            frag.appendChild(document.createTextNode(tail));
            globalTextForTTS += tail;
        }
        return frag;
    }

    function processTextNode(textNode) {
        const text = textNode.nodeValue || "";
        if (!/[\u0370-\u03FF\u1F00-\u1FFF]/.test(text)) return;
        const parentEl = textNode.parentElement;
        const sentenceText = (parentEl && parentEl.textContent ? parentEl.textContent.trim() : text.trim()).slice(0, 300);
        const frag = splitTextToInteractiveFragment(text, sentenceText);
        textNode.parentNode.replaceChild(frag, textNode);
    }

    function walk(node) {
        if (!node) return;
        if (node.nodeType === Node.ELEMENT_NODE) {
            if (SKIP_TAGS.has(node.tagName)) return;
            if (node.classList && node.classList.contains("tok")) return;
            Array.from(node.childNodes).forEach(walk);
            return;
        }
        if (node.nodeType === Node.TEXT_NODE) {
            processTextNode(node);
        }
    }

    walk(containerEl);
};

// 3. DERSİ AÇMA VE VİDEO GÖMME (EKSİKTİ!)
// DERSİ GÖRÜNTÜLEME (Metin İçinde Video Desteği)
  // DERSİ GÖRÜNTÜLEME (Çoklu Video Desteği Eklendi)
window.openLesson = function(id) {
    const lesson = window.GLOBAL_LESSONS.find(l => l.id === id);
    if(!lesson) return;
    
    document.getElementById('lessons-grid-container').style.display = 'none';
    const viewArea = document.getElementById('lesson-view-area');
    viewArea.style.display = 'block';
    document.getElementById('lesson-active-title').textContent = lesson.title;
    
    let finalContent = lesson.content || "";
    const rawContent = String(lesson.content || "");
    const hadExplicitEmbedTag = /\[(pdf|doc|html|embed):/i.test(rawContent);
    const hadShortEmbedTag = /\[(pdf|doc|html)\]/i.test(rawContent);

    function isPdfUrl(url) {
        return /\.pdf(\?|#|$)/i.test(String(url || "").trim());
    }

    function isWordUrl(url) {
        return /\.(doc|docx)(\?|#|$)/i.test(String(url || "").trim());
    }

    function isHtmlUrl(url) {
        return /\.(x?html?)(\?|#|$)/i.test(String(url || "").trim());
    }

    function buildPdfEmbedHtml(url) {
        const safeUrl = String(url || "").trim();
        if (!safeUrl) return "";
        return `
            <div style="margin:25px 0; border-radius:12px; border:1px solid var(--border); box-shadow: var(--shadow); overflow:hidden; background:var(--surface-alt);">
                <iframe
                    style="display:block; width:100%; height:78vh; min-height:560px; border:0;"
                    src="${safeUrl}"
                    loading="lazy"
                    referrerpolicy="no-referrer-when-downgrade"
                    title="PDF Görüntüleyici"></iframe>
            </div>`;
    }

    function buildWordEmbedHtml(url) {
        const safeUrl = String(url || "").trim();
        if (!safeUrl) return "";
        let absoluteUrl = safeUrl;
        if (!/^(https?:)?\/\//i.test(safeUrl)) {
            try {
                absoluteUrl = new URL(safeUrl, window.location.origin + "/").toString();
            } catch (e) {
                absoluteUrl = safeUrl;
            }
        }
        const encoded = encodeURIComponent(absoluteUrl);
        return `
            <div style="margin:25px 0; border-radius:12px; border:1px solid var(--border); box-shadow: var(--shadow); overflow:hidden; background:var(--surface-alt);">
                <iframe
                    style="display:block; width:100%; height:78vh; min-height:560px; border:0;"
                    src="https://view.officeapps.live.com/op/embed.aspx?src=${encoded}"
                    loading="lazy"
                    referrerpolicy="no-referrer-when-downgrade"
                    title="Word Görüntüleyici"></iframe>
            </div>`;
    }

    function buildHtmlEmbedHtml(url) {
        const safeUrl = String(url || "").trim();
        if (!safeUrl) return "";
        return `
            <div style="margin:25px 0; border-radius:12px; border:1px solid var(--border); box-shadow: var(--shadow); overflow:hidden; background:var(--surface-alt);">
                <iframe
                    style="display:block; width:100%; height:78vh; min-height:560px; border:0; background:#fff;"
                    src="${safeUrl}"
                    loading="lazy"
                    referrerpolicy="no-referrer-when-downgrade"
                    title="Ders Dokumani"></iframe>
            </div>`;
    }

    // --- 1. ANA VİDEO MOTORU (Üstteki Link Kutusuna Yazılan Video) ---
    if (lesson.link && (lesson.link.includes('youtube.com') || lesson.link.includes('youtu.be'))) {
        const mainVideoId = extractYouTubeId(lesson.link);
        if (mainVideoId) {
            const mainVideoHtml = `
                <div style="position:relative; padding-bottom:56.25%; height:0; overflow:hidden; margin:25px 0; border-radius:12px; border:1px solid var(--border); box-shadow: var(--shadow);">
                    <iframe style="position:absolute; top:0; left:0; width:100%; height:100%; border:0;" src="https://www.youtube.com/embed/${mainVideoId}" allowfullscreen></iframe>
                </div>`;
            
            if (finalContent.includes('[video]')) {
                finalContent = finalContent.replace('[video]', mainVideoHtml);
            } else {
                finalContent = mainVideoHtml + finalContent; // Etiket yoksa en başa ekle
            }
        }
    } else {
        // Link kutusunda YouTube linki yoksa ama [video] yazılmışsa, bozuk durmaması için o yazıyı sil
        finalContent = finalContent.replace('[video]', '');
    }

    // --- 2. ÇOKLU VİDEO MOTORU (Metin İçine Yazılan Ekstra Videolar) ---
    // Metin içindeki [video:https://...] etiketlerini bulur ve videoya çevirir
    finalContent = finalContent.replace(/\[video:(.+?)\]/g, function(match, url) {
        const vidId = extractYouTubeId(url.trim());
        if (vidId) {
            return `
                <div style="position:relative; padding-bottom:56.25%; height:0; overflow:hidden; margin:25px 0; border-radius:12px; border:1px solid var(--border); box-shadow: var(--shadow);">
                    <iframe style="position:absolute; top:0; left:0; width:100%; height:100%; border:0;" src="https://www.youtube.com/embed/${vidId}" allowfullscreen></iframe>
                </div>`;
        }
        return match; // Eğer geçersiz bir linkse yazıyı bozmadan bırakır
    });

    // --- 3. DOSYA GÖMME MOTORU (PDF / WORD) ---
    // [pdf:URL], [doc:URL], [html:URL], [embed:URL]
    finalContent = finalContent.replace(/\[(pdf|doc|html|embed):(.+?)\]/gi, function(match, kind, rawUrl) {
        const url = String(rawUrl || "").trim();
        if (!url) return "";
        const k = String(kind || "").toLowerCase();
        if (k === "pdf") return buildPdfEmbedHtml(url);
        if (k === "doc") return buildWordEmbedHtml(url);
        if (k === "html") return buildHtmlEmbedHtml(url);
        if (isPdfUrl(url)) return buildPdfEmbedHtml(url);
        if (isWordUrl(url)) return buildWordEmbedHtml(url);
        if (isHtmlUrl(url)) return buildHtmlEmbedHtml(url);
        return `
            <p style="margin:16px 0;">
                <a href="${url}" target="_blank" rel="noopener noreferrer">📎 İçeriği yeni sekmede aç</a>
            </p>`;
    });

    // Link kutusu PDF/Word ise metne [pdf] / [doc] etiketleri yazılarak da gömülebilsin.
    if (!hadExplicitEmbedTag && !hadShortEmbedTag && lesson.link && isPdfUrl(lesson.link)) {
        const pdfHtml = buildPdfEmbedHtml(lesson.link);
        if (finalContent.includes('[pdf]')) finalContent = finalContent.replace('[pdf]', pdfHtml);
        else if (!/\[(pdf|doc|embed):/i.test(finalContent)) finalContent = pdfHtml + finalContent;
    } else {
        finalContent = finalContent.replace('[pdf]', '');
    }

    if (!hadExplicitEmbedTag && !hadShortEmbedTag && lesson.link && isWordUrl(lesson.link)) {
        const docHtml = buildWordEmbedHtml(lesson.link);
        if (finalContent.includes('[doc]')) finalContent = finalContent.replace('[doc]', docHtml);
        else if (!/\[(pdf|doc|embed):/i.test(finalContent)) finalContent = docHtml + finalContent;
    } else {
        finalContent = finalContent.replace('[doc]', '');
    }

    if (!hadExplicitEmbedTag && !hadShortEmbedTag && lesson.link && isHtmlUrl(lesson.link)) {
        const htmlEmbed = buildHtmlEmbedHtml(lesson.link);
        if (finalContent.includes('[html]')) finalContent = finalContent.replace('[html]', htmlEmbed);
        else if (!/\[(pdf|doc|html|embed):/i.test(finalContent)) finalContent = htmlEmbed + finalContent;
    } else {
        finalContent = finalContent.replace('[html]', '');
    }
    
    const lessonBody = document.getElementById('lesson-active-body');
    lessonBody.innerHTML = finalContent;
    if (typeof window.enableLessonPopupReading === 'function') {
        window.enableLessonPopupReading(lessonBody);
    }
    window.scrollTo({top:0, behavior:'smooth'});
};

// 4. EKRANI KAPATMA VE VİDEOYU DURDURMA (EKSİKTİ!)
window.closeLessonView = function() {
    const bodyEl = document.getElementById('lesson-active-body');
    if (bodyEl) bodyEl.innerHTML = ""; // Arkada video çalmaya devam etmesin diye içi temizlenir
    globalTextForTTS = "";
    allWordSpans = [];
    if (typeof stopSpeech === "function") stopSpeech();
    const viewArea = document.getElementById('lesson-view-area');
    const gridContainer = document.getElementById('lessons-grid-container');
    
    if (viewArea) viewArea.style.display = 'none';
    if (gridContainer) gridContainer.style.display = 'grid';
};

// YARDIMCI FONKSİYON: YouTube Linkinden ID Çıkarma
window.extractYouTubeId = function(url) {
    const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|\&v=)([^#\&\?]*).*/;
    const match = url.match(regExp);
    return (match && match[2].length === 11) ? match[2] : null;
};

// 5. YÖNETİCİ PANELİ — liste sırası = Konu Anlatımı’ndaki gösterim sırası (GLOBAL_LESSONS dizisi)
window.populateAdminLessons = function() {
    const list = document.getElementById('admin-lesson-list');
    if (!list) return;

    if (window.GLOBAL_LESSONS.length === 0) {
        list.innerHTML = '<p style="color:var(--text-dim); font-size:0.9rem;">Henüz kayıtlı konu yok.</p>';
        return;
    }

    list.innerHTML = window.GLOBAL_LESSONS.map((l, idx) => `
        <div class="admin-lesson-row" data-lesson-idx="${idx}" style="display:flex; justify-content:space-between; align-items:center; padding:10px; border-bottom:1px solid var(--border); background:var(--surface); margin-bottom:5px; border-radius:6px; gap:10px;">
            <span class="lesson-drag-handle" draggable="true" title="Sürükleyerek sırayı değiştir" style="cursor:grab; color:var(--text-dim); user-select:none; flex-shrink:0; padding:4px; line-height:1;">⋮⋮</span>
            <div style="flex:1; min-width:0;">
                <strong style="color:var(--text);">${l.title}</strong><br>
                <small style="color:var(--accent2);">${l.category || ''}</small>
            </div>
            <div style="flex-shrink:0;">
                <button type="button" onclick='editLesson(${JSON.stringify(l.id)})' style="background:none; border:none; color:var(--accent); cursor:pointer; font-size:1.2rem; margin-right:10px;" title="Düzenle">✏️</button>
                <button type="button" onclick='deleteLesson(${JSON.stringify(l.id)})' style="background:none; border:none; color:var(--error); cursor:pointer; font-size:1.2rem;" title="Sil">🗑️</button>
            </div>
        </div>
    `).join('') + `
        <div class="admin-lesson-row admin-lesson-drop-tail" data-lesson-idx="-1" style="display:flex; align-items:center; padding:10px; border:1px dashed var(--border); background:var(--surface-alt); margin-bottom:5px; border-radius:6px; color:var(--text-dim); font-size:0.88rem; gap:10px;">
            <span style="width:28px; flex-shrink:0;"></span>
            <span>⬇ Listeyin <strong>sonuna</strong> taşımak için satırı buraya bırakın</span>
        </div>`;

    bindLessonAdminDragDrop(list);
};

window.editLesson = function(id) {
    const lesson = window.GLOBAL_LESSONS.find(l => l.id === id);
    if (!lesson) return;
    document.getElementById('admin-lesson-id').value = lesson.id;
    document.getElementById('admin-lesson-title').value = lesson.title;
    document.getElementById('admin-lesson-cat').value = lesson.category;
    document.getElementById('admin-lesson-body').innerHTML = lesson.content;
    
    const linkInput = document.getElementById('admin-lesson-link');
    if(linkInput) linkInput.value = lesson.link || "";

    if (typeof showToastMessage === 'function') {
        showToastMessage("✏️ Düzenleme modu aktif. İşiniz bitince Kaydet'e basın.");
    }
    
    const modalBox = document.getElementById('admin-modal').querySelector('.modal-box');
    if (modalBox) modalBox.scrollTo({top: 0, behavior: 'smooth'});
};

window.deleteLesson = function(id) {
    if(!confirm("Bu konuyu silmek istediğinize emin misiniz?")) return;
    window.GLOBAL_LESSONS = window.GLOBAL_LESSONS.filter(l => l.id !== id);
    if (typeof window.persistLessonsDb === 'function') window.persistLessonsDb();

    window.renderLessonLibrary();
    window.populateAdminLessons();
    if (typeof showToastMessage === 'function') showToastMessage("🗑️ Ders silindi.");
};

/* ==========================================
 * SEKMELERİ GİZLE/GÖSTER MOTORU
 * ========================================== */
const MAIN_TAB_IDS = ['read', 'video', 'media', 'dict', 'exam', 'practice', 'quiz', 'chat', 'lessons', 'kurs'];
const MAIN_TAB_STORAGE_KEY = 'y_main_tab';

/** #/kurs veya #kurs biçimi */
window.parseMainTabFromHash = function () {
    try {
        let h = (location.hash || '').replace(/^#/, '');
        if (h.startsWith('/')) h = h.slice(1);
        const seg = (h.split('/')[0] || '').trim().toLowerCase();
        if (MAIN_TAB_IDS.includes(seg)) return seg;
    } catch (e) { /* ignore */ }
    return null;
};

/** /kurs, /read gibi yol (hosting tüm rotaları index.html'e yönlendirmeli) */
function parseMainTabFromPathname() {
    try {
        let path = location.pathname || '';
        const lower = path.toLowerCase();
        if (lower.endsWith('/index.html')) path = path.slice(0, -'/index.html'.length);
        const parts = path.split('/').filter(Boolean);
        const last = (parts[parts.length - 1] || '').toLowerCase();
        const slugMap = {
            read: 'read', okuma: 'read',
            quiz: 'quiz', 'ogretici-test': 'quiz',
            video: 'video',
            media: 'media',
            dict: 'dict', sozluk: 'dict',
            exam: 'exam', 'soru-bankasi': 'exam',
            practice: 'practice', alistirmalar: 'practice',
            lessons: 'lessons', 'konu-anlatimi': 'lessons',
            chat: 'chat', 'ai-sohbet': 'chat',
            kurs: 'kurs',
        };
        const tab = slugMap[last];
        if (tab && MAIN_TAB_IDS.includes(tab)) return tab;
    } catch (e) { /* ignore */ }
    return null;
}

function syncMainTabToUrl(tabName) {
    if (!MAIN_TAB_IDS.includes(tabName)) return;
    const want = '#/' + tabName;
    try {
        if (location.hash === want && !parseMainTabFromPathname()) return;
        let path = location.pathname || '/';
        if (parseMainTabFromPathname()) {
            const parts = path.split('/').filter(Boolean);
            parts.pop();
            path = '/' + (parts.length ? parts.join('/') + '/' : '');
        }
        history.replaceState(null, '', path + location.search + want);
    } catch (e) {
        try {
            location.hash = want;
        } catch (e2) { /* ignore */ }
    }
}

window.restoreLastMainTab = function () {
    try {
        const saved = localStorage.getItem(MAIN_TAB_STORAGE_KEY);
        if (!saved || !MAIN_TAB_IDS.includes(saved)) return;
        window.switchMainTab(saved);
    } catch (e) { /* ignore */ }
};

/**
 * Öncelik: URL (#/sekme veya /sekme) → yoksa localStorage.
 * home.js sonunda senkron çalışır (Firebase beklemeden); Kurs’ta F5 ile aynı sekmede kalma için gerekli.
 */
window.initMainTabFromUrlOrStorage = function () {
    try {
        const fromHash = window.parseMainTabFromHash && window.parseMainTabFromHash();
        const fromPath = parseMainTabFromPathname();
        const tab = fromHash || fromPath;
        if (tab && MAIN_TAB_IDS.includes(tab)) {
            window.switchMainTab(tab, { skipUrl: true });
            if (!fromHash && fromPath) {
                syncMainTabToUrl(tab);
            }
            return;
        }
        window.restoreLastMainTab();
    } catch (e) {
        console.error('initMainTabFromUrlOrStorage', e);
    }
};

window.switchMainTab = function (tabName, opts) {
    opts = opts || {};
    document.querySelectorAll('.main-tab-btn').forEach(btn => btn.classList.remove('active'));
    const activeBtn = document.getElementById('mtab-' + tabName);
    if (activeBtn) {
        activeBtn.classList.add('active');
        try {
            activeBtn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
        } catch (e) { /* ignore */ }
    }
    if (typeof window.syncMobileNavLabel === 'function') {
        window.syncMobileNavLabel(tabName);
    }
    if (typeof window.closeMobileNav === 'function') {
        window.closeMobileNav();
    }

    const allSections = MAIN_TAB_IDS;
    allSections.forEach(sec => {
        const el = document.getElementById('section-' + sec);
        if (el) el.style.display = 'none';
    });

    const activeSection = document.getElementById('section-' + tabName);
    if (activeSection) {
        activeSection.style.display = 'block';
        if (tabName === 'lessons') {
            const gridContainer = document.getElementById('lessons-grid-container');
            const viewArea = document.getElementById('lesson-view-area');
            if (gridContainer) gridContainer.style.display = 'grid';
            if (viewArea) viewArea.style.display = 'none';
        }
        if (tabName === 'quiz' && typeof populateDeckSelects === 'function') {
            populateDeckSelects();
        }
        if (tabName === 'practice') {
            if (typeof renderPracticeLibrary === 'function') renderPracticeLibrary();
        }
        if (tabName === 'kurs') {
            if (typeof window.checkNewKursAssignmentToasts === 'function') {
                window.checkNewKursAssignmentToasts();
            }
            if (typeof window.renderKursPanel === 'function') {
                window.renderKursPanel();
            }
        }
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    try {
        if (MAIN_TAB_IDS.includes(tabName)) {
            localStorage.setItem(MAIN_TAB_STORAGE_KEY, tabName);
        }
    } catch (e) { /* ignore */ }
    if (!opts.skipUrl) {
        syncMainTabToUrl(tabName);
    }
};

window.addEventListener('hashchange', function () {
    try {
        const t = window.parseMainTabFromHash && window.parseMainTabFromHash();
        if (t && MAIN_TAB_IDS.includes(t) && typeof window.switchMainTab === 'function') {
            window.switchMainTab(t, { skipUrl: true });
        }
    } catch (e) { /* ignore */ }
});

window.addLinkToEditor = function() {
    const url = prompt("Bağlantı adresini (URL) girin:", "https://");
    if (url) {
        // Seçili metin varsa link yapar, yoksa URL'yi link olarak ekler
        document.execCommand("createLink", false, url);
        
        // Linklerin her zaman yeni sekmede açılmasını sağla
        const links = document.getElementById('admin-lesson-body').getElementsByTagName('a');
        for (let link of links) {
            link.setAttribute('target', '_blank');
        }
    }
};
