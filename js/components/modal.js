function openAdminPanel() {
  const modal = document.getElementById('admin-modal');
  const titleEl = modal && modal.querySelector('h2.modal-title');
  if (titleEl) titleEl.textContent = '⚙️ Yönetici Paneli';
  const visRow = document.getElementById('teacher-practice-visibility-row');
  if (visRow) visRow.style.display = 'none';
  modal.querySelectorAll('.admin-only-tab').forEach(function (btn) {
    btn.style.display = '';
  });
  if(typeof renderAdminPracticeList === 'function') renderAdminPracticeList();
  modal.style.display = 'flex';
}

/** Kurs → Özel içeriklerim: öğretmen = özel/genel stüdyo; admin = tam yönetici paneli (Alıştırmalar sekmesi) */
window.openTeacherKursStudio = function () {
  if (!currentUser || currentUser.role !== 'teacher') {
    if (typeof showToastMessage === 'function') showToastMessage('Bu stüdyo yalnızca öğretmen hesapları içindir.');
    return;
  }
  const modal = document.getElementById('admin-modal');
  if (!modal) return;
  const titleEl = modal.querySelector('h2.modal-title');
  if (titleEl) titleEl.textContent = '📁 Öğretmen içerik stüdyosu';
  const visRow = document.getElementById('teacher-practice-visibility-row');
  if (visRow) {
    visRow.style.display = 'block';
    visRow.style.visibility = 'visible';
  }
  modal.querySelectorAll('.admin-only-tab').forEach(function (btn) {
    btn.style.display = 'none';
  });
  if (typeof renderAdminPracticeList === 'function') renderAdminPracticeList();
  modal.style.display = 'flex';
  const pracBtn = Array.from(modal.querySelectorAll('.sub-tab-btn')).find((b) => /Alıştırma/i.test(b.textContent || ''));
  if (pracBtn && typeof switchAdminTab === 'function') switchAdminTab('practices', pracBtn);
};

window.openKursContentStudio = function () {
  if (!currentUser) return;
  if (currentUser.role === 'admin') {
    openAdminPanel();
    const modal = document.getElementById('admin-modal');
    const pracBtn = modal && Array.from(modal.querySelectorAll('.sub-tab-btn')).find((b) => /Alıştırma/i.test(b.textContent || ''));
    if (pracBtn && typeof switchAdminTab === 'function') switchAdminTab('practices', pracBtn);
    return;
  }
  if (currentUser.role === 'teacher' && typeof window.openTeacherKursStudio === 'function') {
    window.openTeacherKursStudio();
  }
};

function closeAdminModal() { document.getElementById('admin-modal').style.display = 'none'; }

// Diğer modal fonksiyonları (triggerWordPopup, openAnnouncementsModal vb.) aynı kalabilir...
if (!window.__popupPointerBindDone) {
  window.__popupPointerBindDone = true;
  window.__popupPointerDown = false;
  document.addEventListener("mousedown", function () { window.__popupPointerDown = true; });
  document.addEventListener("mouseup", function () { window.__popupPointerDown = false; });
  document.addEventListener("touchstart", function () { window.__popupPointerDown = true; }, { passive: true });
  document.addEventListener("touchend", function () { window.__popupPointerDown = false; }, { passive: true });
}

function triggerWordPopup(event, word, contextSentence, tokenEl) {
  if (window.__popupPointerDown) return;
  const selectedTextNow = String((window.getSelection && window.getSelection().toString()) || "").trim();
  // Kullanıcı metin seçerken tek kelime popup'ı açılmasın; seçim popup'ı ayrıca tetiklenir.
  if (event && selectedTextNow.length >= 2) return;

  // Tıklama bırakıldıktan kısa süre sonra aç (özellikle mobil/drag seçimde daha doğal his verir).
  if (event) {
    const isTouchLikeDevice =
      ("ontouchstart" in window) ||
      (typeof navigator !== "undefined" && (navigator.maxTouchPoints || 0) > 0);
    const openDelayMs = isTouchLikeDevice ? 420 : 260;
    if (window.__popupOpenDelayTimer) clearTimeout(window.__popupOpenDelayTimer);
    // Gecikme bittiğinde olay nesnesi kaybolur; vurgulama düğmesi için tıklanan kelimeyi sakla
    const clicked = event.target && event.target.closest ? event.target.closest(".tok") : null;
    window.__popupOpenDelayTimer = setTimeout(function () {
      if (window.__popupPointerDown) return;
      const selectedLate = String((window.getSelection && window.getSelection().toString()) || "").trim();
      if (selectedLate.length >= 2) return;
      triggerWordPopup(null, word, contextSentence, clicked);
    }, openDelayMs);
    return;
  }

  activeTokenElement = tokenEl || null;
  if (activeTokenElement) window.activeSelectionTokenElements = [activeTokenElement];
  activeWordString = word; activeContextSentence = contextSentence;

  try { if (ytPlayer && typeof ytPlayer.pauseVideo === 'function') ytPlayer.pauseVideo(); } catch(e) {}

  const popup = document.getElementById('wpop'), titleGr = document.getElementById('wp-gr'), meanInput = document.getElementById('wp-mean-input'), contextBox = document.getElementById('wp-context-box');
  const phoneticBox= document.getElementById('wp-phonetic'), speakBtn = document.getElementById('popup-speak-btn'), deckTools = popup.querySelector('.deck-tools'), actionBtns = popup.querySelector('.action-buttons');

  titleGr.textContent = word;
  titleGr.classList.add('wpop-word-highlight');
  const stBox = document.getElementById('wp-sentence-translate');
  if (stBox) { stBox.hidden = true; stBox.innerHTML = ''; }
  const cleanWord = String(word || "").replace(/[.,!?;():"""«»]/g, '').trim();
  if (cleanWord.length > 0) { phoneticBox.innerHTML = '<strong>Okunuşu:</strong> ' + getGreekPhonetics(cleanWord); phoneticBox.style.display = 'block'; } 
  else { phoneticBox.style.display = 'none'; }

  let ctx = String(contextSentence || '').trim();
  if (ctx.length > 80) {
    const idx = ctx.indexOf(word);
    if (idx > -1) { let s = Math.max(0, idx - 35); let e = Math.min(ctx.length, idx + word.length + 40); ctx = (s > 0 ? '... ' : '') + ctx.substring(s, e).trim() + (e < ctx.length ? ' ...' : ''); } 
    else { ctx = ctx.substring(0, 80) + '...'; }
  }
  contextBox.textContent = ctx ? '"' + ctx + '"' : ''; meanInput.value = ''; meanInput.placeholder = 'Çeviri aranıyor...';
  if (speakBtn) speakBtn.classList.remove('speaking');

  try { populateDeckSelects(); } catch(e) {}
  if (deckTools) deckTools.style.display = 'flex';
  if (actionBtns) actionBtns.style.display = 'flex';
  popup.style.display = 'block';
  // Yavaş gelen eski çeviri, sonradan açılan kelimenin anlamını ezmesin
  const requestId = (window.__popupRequestId = (window.__popupRequestId || 0) + 1);
  const setMeaning = function (text) { if (requestId !== window.__popupRequestId) return;
    meanInput.placeholder = 'Anlamı buraya yazabilirsiniz';
    if (!meanInput.value) meanInput.value = text; };
  getSmartTranslation(word, contextSentence).then(function(trans) { setMeaning(trans || ''); }).catch(function() { setMeaning(''); });
}

function closePopup() { document.getElementById('wpop').style.display = "none"; stopSpeech(); }

window.bindGlobalTokenSelectionTranslation = function () {
  if (window.__globalTokenSelectionBindingDone) return;
  window.__globalTokenSelectionBindingDone = true;

  let selectionDebounceTimer = null;
  let lastPopupSelection = "";
  const isTouchLikeDevice =
    ("ontouchstart" in window) ||
    (typeof navigator !== "undefined" && (navigator.maxTouchPoints || 0) > 0);

  const inIgnoredContainer = function (node) {
    if (!node) return false;
    const el = node.nodeType === 1 ? node : node.parentElement;
    if (!el) return false;
    return !!el.closest('input, textarea, [contenteditable="true"], #admin-modal, #wpop');
  };

  const collectTokenSelection = function () {
    const sel = window.getSelection && window.getSelection();
    if (!sel || !sel.rangeCount) return null;
    if (inIgnoredContainer(sel.anchorNode) || inIgnoredContainer(sel.focusNode)) return null;
    const text = String(sel.toString() || "").trim();
    if (!text || text.length < 2 || text.length > 260) return null;
    if (!/[\u0370-\u03FF\u1F00-\u1FFF]/.test(text)) return null;

    const range = sel.getRangeAt(0);
    const selectedTokens = Array.from(document.querySelectorAll(".tok")).filter((span) => {
      try {
        return range.intersectsNode(span);
      } catch (e) {
        return false;
      }
    });
    if (selectedTokens.length < 2) return null;

    return {
      text: text.replace(/\s+/g, " "),
      tokens: selectedTokens,
    };
  };

  const applySelection = function (openPopup) {
    if (window.__popupPointerDown) return;
    const data = collectTokenSelection();
    if (!data) return;
    window.activeSelectionTokenElements = data.tokens;
    window.lastReaderSelectionMeta = {
      text: data.text,
      tokenCount: data.tokens.length,
      createdAt: Date.now(),
    };
    if (!openPopup) return;
    const sig = `${data.text}|${data.tokens.length}`;
    if (sig === lastPopupSelection) return;
    lastPopupSelection = sig;
    triggerWordPopup(null, data.text, data.text);
  };

  document.addEventListener("selectionchange", function () {
    if (selectionDebounceTimer) clearTimeout(selectionDebounceTimer);
    // Mobilde native seçim menüsünden sonra popup erken açılmasın diye gecikme artırıldı.
    selectionDebounceTimer = setTimeout(function () {
      applySelection(true);
    }, isTouchLikeDevice ? 320 : 190);
  });

  document.addEventListener("mouseup", function () {
    setTimeout(function () {
      applySelection(true);
    }, 20);
  });

  document.addEventListener("touchend", function () {
    setTimeout(function () {
      applySelection(true);
    }, 360);
  }, { passive: true });
};

function toggleHighlightWord() {
  const selectedTokens = Array.isArray(window.activeSelectionTokenElements)
    ? window.activeSelectionTokenElements.filter((el) => el && el.classList && el.classList.contains("tok"))
    : [];
  if (selectedTokens.length > 1) {
    const willHighlight = !selectedTokens.every((el) => el.classList.contains("highlighted"));
    selectedTokens.forEach((el) => {
      if (willHighlight) el.classList.add("highlighted");
      else el.classList.remove("highlighted");
      if (typeof window.syncReadingHighlightToStorageForElement === "function") {
        window.syncReadingHighlightToStorageForElement(el, willHighlight);
      }
    });
    showToastMessage("Seçilen ifade vurgulandı.");
    return;
  }

  const lastSel = window.lastReaderSelectionMeta || {};
  const text = String(activeWordString || lastSel.text || "").trim();
  const isPhrase = /\s+/.test(text);
  if (isPhrase && typeof allWordSpans !== "undefined" && Array.isArray(allWordSpans)) {
    const normalizeWord = (s) => String(s || "").replace(/[.,!?;():"""«»]/g, "").trim();
    const phraseWords = text.split(/\s+/).map(normalizeWord).filter(Boolean);
    if (!phraseWords.length) return;
    const spans = allWordSpans;
    let startIdx = -1;
    let endIdx = -1;
    for (let i = 0; i < spans.length; i++) {
      const part = normalizeWord(spans[i].textContent || "");
      if (!part) continue;
      if (part === phraseWords[0]) {
        let ok = true;
        for (let j = 0; j < phraseWords.length; j++) {
          const s = spans[i + j];
          const t = s ? normalizeWord(s.textContent || "") : "";
          if (!s || t !== phraseWords[j]) {
            ok = false;
            break;
          }
        }
        if (ok) {
          startIdx = i;
          endIdx = i + phraseWords.length - 1;
          break;
        }
      }
    }
    if (startIdx === -1 || endIdx === -1) {
      showToastMessage("Seçilen ifade metinde bulunamadı.");
      return;
    }
    const chunk = spans.slice(startIdx, endIdx + 1);
    const willHighlight = !chunk.every((el) => el.classList.contains("highlighted"));
    chunk.forEach((el) => {
      if (willHighlight) el.classList.add("highlighted");
      else el.classList.remove("highlighted");
      if (typeof window.syncReadingHighlightToStorageForElement === "function") {
        window.syncReadingHighlightToStorageForElement(el, willHighlight);
      }
    });
    showToastMessage("İfade vurgusu güncellendi.");
    return;
  }

  if (!activeTokenElement) return;
  activeTokenElement.classList.toggle('highlighted');
  const on = activeTokenElement.classList.contains('highlighted');
  if (typeof window.syncReadingHighlightToStorage === 'function') {
    window.syncReadingHighlightToStorage(on);
  }
  showToastMessage("Kelime vurgusu değiştirildi.");
}

function closeOsymModal(id) { document.getElementById(id).style.display = 'none'; }
function openStatusModal() {
  const totalQ = examSession.length; const answeredQ = examSession.filter(q => examState[q.id].selected !== null).length; const remainingQ = totalQ - answeredQ;
  const now = new Date(); const elapsedSec = Math.floor((now - examStartTime) / 1000);
  
  document.getElementById('st-total-q').textContent = totalQ; document.getElementById('st-ans-q').textContent = answeredQ; document.getElementById('st-rem-q').textContent = remainingQ; document.getElementById('st-start-time').textContent = examStartTime.toLocaleTimeString('tr-TR');
  const mins = Math.floor(elapsedSec / 60); const secs = elapsedSec % 60;
  document.getElementById('st-elapsed').textContent = `${mins} dk ${secs} sn`;
  document.getElementById('osym-status-modal').style.display = 'flex';
}

function openReviewModal(filter = 'all') {
  document.querySelectorAll('.osym-tab').forEach(t => t.classList.remove('active'));
  document.getElementById('tab-' + filter).classList.add('active'); let gridHtml = '';
  examSession.forEach((q, i) => {
      let state = examState[q.id]; let isAns = state.selected !== null; let isMarked = state.marked === true; let show = false;
      if(filter === 'all') show = true; if(filter === 'answered' && isAns) show = true; if(filter === 'marked' && isMarked) show = true; if(filter === 'empty' && !isAns) show = true;
      if(show) { let classes = "osym-q-btn"; if(isAns) classes += " answered"; if(isMarked) classes += " marked"; gridHtml += `<button class="${classes}" onclick="jumpToExamQ(${i})">${i+1}</button>`; }
  });
  document.getElementById('osym-review-grid').innerHTML = gridHtml;
  document.getElementById('osym-review-modal').style.display = 'flex';
}

function jumpToExamQ(index) {
  if (!Array.isArray(examSession) || examSession.length === 0) return;
  if (typeof index !== "number" || index < 0 || index >= examSession.length) return;
  if (typeof saveCurrentQuestionState === "function") saveCurrentQuestionState();
  currentQIndex = index;
  if (typeof loadExamQuestion === "function") loadExamQuestion();
  closeOsymModal("osym-review-modal");
  closeOsymModal("osym-status-modal");
  closeOsymModal("osym-settings-modal");
}

function openOsymSettingsModal() {
  if (!Array.isArray(examSession) || examSession.length === 0) return;
  const jumpInput = document.getElementById("osym-jump-input");
  const jumpMax = document.getElementById("osym-jump-max");
  if (jumpInput) {
    jumpInput.min = "1";
    jumpInput.max = String(examSession.length);
    jumpInput.value = String((currentQIndex || 0) + 1);
  }
  if (jumpMax) jumpMax.textContent = String(examSession.length);
  syncOsymSettingsButtons();
  document.getElementById("osym-settings-modal").style.display = "flex";
}

function jumpToExamQFromInput() {
  const jumpInput = document.getElementById("osym-jump-input");
  if (!jumpInput) return;
  const requested = Number(jumpInput.value);
  if (!requested || requested < 1 || requested > examSession.length) return;
  jumpToExamQ(requested - 1);
}

function setOsymFontSize(size) {
  const workspace = document.getElementById("exam-workspace");
  if (!workspace) return;
  workspace.classList.remove("osym-font-small", "osym-font-normal", "osym-font-large");
  workspace.classList.add(`osym-font-${size}`);
  localStorage.setItem("osym_font_size", size);
  syncOsymSettingsButtons();
}

function syncOsymSettingsButtons() {
  const selected = localStorage.getItem("osym_font_size") || "normal";
  document.querySelectorAll(".osym-setting-btn").forEach((btn) => {
    btn.classList.remove("active");
    const isMatch = btn.getAttribute("onclick") === `setOsymFontSize('${selected}')`;
    if (isMatch) btn.classList.add("active");
  });
}

document.addEventListener("DOMContentLoaded", function () {
  const savedSize = localStorage.getItem("osym_font_size") || "normal";
  setOsymFontSize(savedSize);
});

function openExamHistoryModal() {
  const history = dbUserData[STUDY_KEY]?.examHistory || []; const listEl = document.getElementById('exam-history-list'); listEl.innerHTML = "";
  if (history.length === 0) {
      listEl.innerHTML = "<tr><td colspan='5' style='text-align:center; padding:30px; color:var(--text-dim);'>Henüz çözülmüş bir sınavınız bulunmuyor.</td></tr>";
      document.getElementById('hist-total-exams').textContent = "0"; document.getElementById('hist-avg-score').textContent = "%0"; document.getElementById('hist-total-q').textContent = "0";
  } else {
      let totalScore = 0; let totalQuestions = 0;
      history.forEach(item => {
          totalScore += item.score; totalQuestions += item.total;
          let scoreColor = item.score >= 70 ? 'var(--success)' : (item.score >= 50 ? 'var(--accent2)' : 'var(--error)');
          listEl.innerHTML += `<tr style="border-bottom:1px solid rgba(255,255,255,0.05);"><td style="padding:15px 12px; font-size:0.9rem; color:var(--text-dim);">${item.date}</td><td style="padding:15px 12px; color:var(--text); font-weight:bold;">${item.examName}</td><td style="padding:15px 12px;"><span style="color:var(--success); font-weight:bold;" title="Doğru">${item.correct}</span> / <span style="color:var(--error); font-weight:bold;" title="Yanlış">${item.wrong}</span> / <span style="color:var(--text-dim);" title="Boş">${item.empty}</span></td><td style="padding:15px 12px; color:var(--accent2);">${item.timeSpent}</td><td style="padding:15px 12px; font-weight:bold; font-size: 1.1rem; color:${scoreColor};">%${item.score}</td></tr>`;
      });
      let avgScore = Math.round(totalScore / history.length);
      document.getElementById('hist-total-exams').textContent = history.length; document.getElementById('hist-avg-score').textContent = "%" + avgScore; document.getElementById('hist-total-q').textContent = totalQuestions;
  }
  document.getElementById('exam-history-modal').style.display = 'flex';
}

function closeExamResult() { document.getElementById('exam-result-view').style.display = 'none'; document.getElementById('exam-library-view').style.display = 'block'; }