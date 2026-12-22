/* ==========================================
 * ÜYELİK (Firebase Authentication)
 *
 * Şifreler Firebase'de tutulur; bu site hiçbir şifreyi görmez, saklamaz.
 * Üye kaydı: members/{uid} = { name, email, role, classes, emailNotify, createdAt }
 * Rolü yalnız yönetici değiştirebilir (firestore.rules).
 * ========================================== */
const SIGNED_IN_FLAG = "y_signed_in";
let authMode = "login";
let authBusy = false;
let authWatchStarted = false;
let pendingName = "";
let justSignedIn = false; // sayfa yenilenince karşılama tekrar çıkmasın

const AUTH_ERRORS = {
  "auth/invalid-email": "E-posta adresi geçerli değil.",
  "auth/user-disabled": "Bu hesap kapatılmış.",
  "auth/user-not-found": "E-posta veya şifre hatalı.",
  "auth/wrong-password": "E-posta veya şifre hatalı.",
  "auth/invalid-credential": "E-posta veya şifre hatalı.",
  "auth/invalid-login-credentials": "E-posta veya şifre hatalı.",
  "auth/internal-error": "E-posta veya şifre hatalı.",
  "auth/email-already-in-use": "Bu e-posta ile hesap var. Giriş yapın veya şifrenizi sıfırlayın.",
  "auth/weak-password": "Daha uzun bir şifre seçin.",
  "auth/too-many-requests": "Çok fazla deneme yapıldı. Biraz sonra yeniden deneyin.",
  "auth/network-request-failed": "İnternet bağlantısı kurulamadı.",
  "auth/popup-blocked": "Tarayıcı Google penceresini engelledi. Açılır pencereye izin verin.",
  "auth/operation-not-allowed": "Bu giriş yöntemi henüz açılmamış. Google ile deneyin.",
  "auth/unauthorized-domain": "Bu adresten giriş yapılamıyor.",
  "auth/account-exists-with-different-credential": "Bu e-posta başka bir yöntemle kayıtlı.",
};

function authErrorText(e) {
  return AUTH_ERRORS[e && e.code] || "İşlem tamamlanamadı. İnternet bağlantınızı kontrol edip yeniden deneyin.";
}

/** Giriş artık ayrı pencere değil, Profil sayfasındaki bölüm */
function showAuthModal(login = true) {
  authMode = login ? "login" : "register";
  switchMainTab("profile");
  const el = document.getElementById("auth-email");
  if (el) el.focus();
}

window.setAuthMode = function (mode) {
  authMode = mode;
  renderProfile();
  const el = document.getElementById(mode === "register" ? "auth-name" : "auth-email");
  if (el) el.focus();
};

function setAuthMessage(text, ok) {
  const box = document.getElementById("auth-message");
  if (!box) return;
  box.textContent = text || "";
  box.dataset.ok = ok ? "1" : "";
}

async function runAuth(work) {
  if (authBusy) return;
  authBusy = true;
  setAuthMessage("Bağlanıyor…", true);
  document.querySelectorAll("#auth-form button").forEach((b) => (b.disabled = true));
  try {
    await ensureCloud();
    watchAuth();
    justSignedIn = true;
    await work();
  } catch (e) {
    if (e && (e.code === "auth/popup-closed-by-user" || e.code === "auth/cancelled-popup-request")) setAuthMessage("");
    else {
      console.warn("Giriş", e && e.code, e);
      setAuthMessage(authErrorText(e));
    }
  } finally {
    authBusy = false;
    document.querySelectorAll("#auth-form button").forEach((b) => (b.disabled = false));
  }
}

window.submitAuth = function (event) {
  if (event) event.preventDefault();
  const email = document.getElementById("auth-email").value.trim();
  const password = document.getElementById("auth-password").value;
  if (!email || !password) return setAuthMessage("E-posta ve şifre yazın.");
  if (authMode === "register") {
    const name = document.getElementById("auth-name").value.trim();
    if (!name) return setAuthMessage("Adınızı yazın; öğretmeniniz sizi bu adla görür.");
    if (password.length < 8) return setAuthMessage("Şifre en az 8 karakter olmalı.");
    return runAuth(async () => {
      pendingName = name;
      const cred = await window.auth.createUserWithEmailAndPassword(email, password);
      cred.user.sendEmailVerification().catch(() => {});
    });
  }
  return runAuth(() => window.auth.signInWithEmailAndPassword(email, password));
};

window.signInWithGoogle = function () {
  return runAuth(() => {
    const provider = new firebase.auth.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });
    return window.auth.signInWithPopup(provider);
  });
};

window.resetPassword = function () {
  const email = document.getElementById("auth-email").value.trim();
  if (!email) return setAuthMessage("Önce e-posta adresinizi yazın.");
  return runAuth(async () => {
    try {
      await window.auth.sendPasswordResetEmail(email);
    } catch (e) {
      // Bir adresin kayıtlı olup olmadığını dışarıya belli etme
      if (!e || e.code !== "auth/user-not-found") throw e;
    }
    setAuthMessage("Bu adres kayıtlıysa şifre yenileme bağlantısı gönderildi.", true);
  });
};

/** Üye kaydını okur; ilk girişte oluşturur */
async function loadMember(user) {
  const ref = window.db.collection("members").doc(user.uid);
  let snap = await ref.get();
  if (!snap.exists) {
    const name = (pendingName || user.displayName || String(user.email || "").split("@")[0] || "Üye").slice(0, 80);
    await ref.set({
      name: name,
      email: user.email || "",
      role: "student",
      classes: [],
      emailNotify: true,
      createdAt: firebase.firestore.FieldValue.serverTimestamp(),
    });
    snap = await ref.get();
  }
  pendingName = "";
  const m = snap.data() || {};
  return {
    uid: user.uid,
    displayName: m.name || "Üye",
    email: user.email || "",
    emailVerified: !!user.emailVerified,
    role: ["admin", "teacher"].includes(m.role) ? m.role : "student",
    classes: Array.isArray(m.classes) ? m.classes : [],
    emailNotify: m.emailNotify !== false,
  };
}

function setSession(member) {
  currentUser = member;
  currentUsername = member ? member.uid : null;
  try {
    if (member) localStorage.setItem(SIGNED_IN_FLAG, "1");
    else localStorage.removeItem(SIGNED_IN_FLAG);
  } catch (e) { /* ignore */ }
  if (typeof window.resetKursData === "function") window.resetKursData();
  updateUserUI();
  renderProfile();
  const kurs = document.getElementById("section-kurs");
  if (kurs && kurs.style.display === "block") window.renderKursPanel();
}

function watchAuth() {
  if (authWatchStarted) return;
  authWatchStarted = true;
  window.auth.onAuthStateChanged(async (user) => {
    if (!user) {
      if (currentUser || localStorage.getItem(SIGNED_IN_FLAG)) setSession(null);
      return;
    }
    try {
      const member = await loadMember(user);
      if (!window.auth.currentUser || window.auth.currentUser.uid !== user.uid) return;
      setSession(member);
      if (justSignedIn) showToastMessage(`Hoş geldiniz, ${member.displayName}.`);
      justSignedIn = false;
    } catch (e) {
      console.error("Üye kaydı okunamadı", e);
      setAuthMessage("Giriş yapıldı ama üye kaydınız okunamadı. Sayfayı yenileyin.");
    }
  });
}

/** Daha önce giriş yapılmışsa oturumu sürdürür; yapılmamışsa Firebase'e hiç bağlanmaz */
window.resumeSession = function () {
  if (!localStorage.getItem(SIGNED_IN_FLAG)) return;
  ensureCloud().then(watchAuth).catch((e) => console.warn("Oturum sürdürülemedi", e));
};

window.logout = async function () {
  try {
    await ensureCloud();
    await window.auth.signOut();
  } catch (e) {
    console.warn("Çıkış", e);
    showToastMessage("Çıkış yapılamadı. Yeniden deneyin.");
    return;
  }
  setSession(null);
  showToastMessage("Çıkış yapıldı. Çalışmalarınız bu tarayıcıda duruyor.");
};

window.saveMyProfile = async function (event) {
  if (event) event.preventDefault();
  if (!currentUser) return;
  const name = document.getElementById("profile-name").value.trim().slice(0, 80);
  const notify = document.getElementById("profile-notify").checked;
  if (!name) return showToastMessage("Ad boş olamaz.");
  try {
    await window.db.collection("members").doc(currentUser.uid).update({ name: name, emailNotify: notify });
    currentUser.displayName = name;
    currentUser.emailNotify = notify;
    updateUserUI();
    showToastMessage("Profil kaydedildi.");
  } catch (e) {
    console.error("Profil kaydı", e);
    showToastMessage("Profil kaydedilemedi.");
  }
};

/* --- Yönetici: üyeler --- */
window.loadAdminMembers = async function () {
  const tbody = document.getElementById("admin-user-list");
  if (!tbody) return;
  tbody.innerHTML = `<tr><td colspan="3">Yükleniyor…</td></tr>`;
  try {
    const snap = await window.db.collection("members").get();
    const rows = snap.docs.map((d) => ({ uid: d.id, ...d.data() }))
      .sort((a, b) => String(a.name || "").localeCompare(String(b.name || ""), "tr"));
    const roles = { student: "Üye / öğrenci", teacher: "Öğretmen", admin: "Yönetici" };
    tbody.innerHTML = rows.map((m) => `<tr>
        <td><b>${escHtml(m.name || "Üye")}</b></td>
        <td>${escHtml(m.email || "")}</td>
        <td>${m.uid === currentUser.uid ? "Yönetici (siz)" : `<select class="action-select" aria-label="Rol" onchange="setMemberRole('${jsAttr(m.uid)}', this)">
          ${Object.keys(roles).map((r) => `<option value="${r}" ${m.role === r ? "selected" : ""}>${roles[r]}</option>`).join("")}</select>`}</td>
      </tr>`).join("") || `<tr><td colspan="3">Henüz üye yok.</td></tr>`;
  } catch (e) {
    console.error("Üye listesi", e);
    tbody.innerHTML = `<tr><td colspan="3">Üye listesi okunamadı. Güncel güvenlik kurallarının yayınlandığını kontrol edin.</td></tr>`;
  }
};

window.setMemberRole = async function (uid, select) {
  try {
    await window.db.collection("members").doc(uid).update({ role: select.value });
    showToastMessage("Rol güncellendi.");
  } catch (e) {
    console.error("Rol", e);
    showToastMessage("Rol değiştirilemedi.");
    loadAdminMembers();
  }
};

/** Eski düzenden kalan açık şifreleri siler, genel duyuruları yeni yerine taşır */
window.cleanLegacyData = async function () {
  if (!confirm("Eski sistemdeki tüm üye şifreleri veritabanından kalıcı olarak silinecek ve genel duyurular yeni düzene taşınacak. Bu işlem geri alınamaz. Devam edilsin mi?")) return;
  const status = document.getElementById("legacy-status");
  status.textContent = "Çalışıyor…";
  try {
    const col = window.db.collection("global");
    const users = await col.doc("users").get();
    let removed = 0;
    if (users.exists) {
      const patch = {};
      Object.entries(users.data()).forEach(([k, u]) => {
        if (u && typeof u === "object" && "password" in u) {
          patch[k] = { password: firebase.firestore.FieldValue.delete() };
          removed++;
        }
      });
      if (removed) await col.doc("users").set(patch, { merge: true });
    }
    const [oldAnn, newAnn] = await Promise.all([col.doc("announcements").get(), col.doc("site_announcements").get()]);
    let moved = 0;
    if (oldAnn.exists && !newAnn.exists) {
      const list = (oldAnn.data().list || []).filter((a) => a && !a.forUsername);
      moved = list.length;
      await publishContent("site_announcements", { list });
      list.forEach((a) => dbAnnouncements.push(a));
    }
    status.textContent = `Bitti: ${removed} eski şifre silindi, ${moved} duyuru taşındı.`;
  } catch (e) {
    console.error("Eski veri temizliği", e);
    status.textContent = "Tamamlanamadı. Yetkinizi ve bağlantınızı kontrol edin.";
  }
};
