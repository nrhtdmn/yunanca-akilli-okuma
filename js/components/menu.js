function switchMainTab(tabName) {
  // home.js yüklendikten sonra window.switchMainTab bu fonksiyonu geçersiz kılar.
  // Erken çağrılar için güvenli yedek (lessons / kurs dahil).
  document.querySelectorAll('.main-tab-btn').forEach(b => b.classList.remove('active'));
  const activeBtn = document.getElementById('mtab-' + tabName);
  if (activeBtn) {
    activeBtn.classList.add('active');
    try {
      activeBtn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    } catch (e) { /* ignore */ }
  }

  const sections = ['learn', 'videoders', 'profile', 'read', 'quiz', 'video', 'media', 'dict', 'exam', 'practice', 'lessons', 'chat', 'kurs', 'review'];
  sections.forEach(sec => {
    const el = document.getElementById('section-' + sec);
    if (el) el.style.display = sec === tabName ? 'block' : 'none';
  });

  if (tabName === 'quiz' && typeof populateDeckSelects === 'function') populateDeckSelects();
  if (tabName === 'practice' && typeof renderPracticeLibrary === 'function') renderPracticeLibrary();
  if (tabName === 'kurs' && typeof window.renderKursPanel === 'function') window.renderKursPanel();

  if (typeof window.syncMobileNavLabel === 'function') window.syncMobileNavLabel(tabName);
  if (typeof window.closeMobileNav === 'function') window.closeMobileNav();
}


function switchInputTab(tabName, btnElement) {
  // Tüm sayfadaki .sub-tab-btn'leri değil, yalnızca ilgili input-section içindeki sekmeleri değiştir
  const scope = (btnElement && btnElement.closest)
    ? (btnElement.closest('.input-section') || btnElement.closest('#section-read') || document)
    : document;
  scope.querySelectorAll('.sub-tab-btn').forEach(b => b.classList.remove('active'));
  if (btnElement) btnElement.classList.add('active');
  document.querySelectorAll('#section-read .input-panel').forEach(p => p.classList.remove('active'));
  const panel = document.getElementById('panel-' + tabName);
  if (panel) panel.classList.add('active');
}

function switchDictMode(mode, btnElement) {
  const tabs = document.getElementById('section-dict').querySelectorAll('.sub-tab-btn');
  tabs.forEach(btn => btn.classList.remove('active'));
  btnElement.classList.add('active'); currentDictMode = mode;
  const searchInput = document.getElementById('dict-search-input').value.trim();
  if (searchInput.length > 0) searchDictionary();
}

function toggleAccordion(safeId) {
  const content = document.getElementById('content-' + safeId);
  const arrow = document.getElementById('arrow-' + safeId);
  if (content) { content.classList.toggle('open'); arrow.classList.toggle('open'); }
}

/* === YÖNETİCİ PANELİ SEKME GEÇİŞİ === */
function switchAdminTab(tabName, btnElement) {
  const buttons = document.getElementById('admin-modal').querySelectorAll('.sub-tab-btn');
  buttons.forEach(btn => btn.classList.remove('active'));
  btnElement.classList.add('active');
  const panels = document.getElementById('admin-modal').querySelectorAll('.admin-panel');
  panels.forEach(panel => panel.style.display = 'none');
  document.getElementById('admin-panel-' + tabName).style.display = 'block';
}

/* === MOBİL HAMBURGER MENÜ === */
window.syncMobileNavLabel = function (tabName) {
  const titleEl = document.getElementById('mobile-nav-current-title');
  const btn = document.getElementById('mtab-' + tabName);
  if (titleEl && btn) {
    titleEl.textContent = ((btn.querySelector('span') || btn).textContent || '').trim();
  }
};

window.openMobileNav = function () {
  document.body.classList.add('mobile-nav-open');
  const toggle = document.getElementById('mobile-nav-toggle');
  const backdrop = document.getElementById('mobile-nav-backdrop');
  if (toggle) {
    toggle.setAttribute('aria-expanded', 'true');
    toggle.setAttribute('aria-label', 'Menüyü kapat');
    toggle.title = 'Menüyü kapat';
  }
  if (backdrop) backdrop.hidden = false;
};

window.closeMobileNav = function () {
  document.body.classList.remove('mobile-nav-open');
  const toggle = document.getElementById('mobile-nav-toggle');
  const backdrop = document.getElementById('mobile-nav-backdrop');
  if (toggle) {
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-label', 'Menüyü aç');
    toggle.title = 'Menüyü aç';
  }
  if (backdrop) backdrop.hidden = true;
};

window.toggleMobileNav = function () {
  if (document.body.classList.contains('mobile-nav-open')) {
    window.closeMobileNav();
  } else {
    window.openMobileNav();
  }
};

document.addEventListener('keydown', function (e) {
  if (e.key === 'Escape' && document.body.classList.contains('mobile-nav-open')) {
    window.closeMobileNav();
  }
});

window.addEventListener('resize', function () {
  if (window.innerWidth > 1000 && document.body.classList.contains('mobile-nav-open')) {
    window.closeMobileNav();
  }
});
