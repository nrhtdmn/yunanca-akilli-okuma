/* ==========================================
 * KURS: sınıf, ödev, teslim ve mesaj (üyelik gerekir)
 *
 * classes/{kod}                    { name, teacherUid, teacherName, createdAt }   kod = katılım kodu
 *   members/{uid}                  { name, joinedAt }
 *   assignments/{id}               { type, title, practice | exam+category, note, dueAt, studentUids, createdAt }
 *   submissions/{ödev}_{uid}       { aid, uid, answers, timeSpent, completedAt, teacherNote, teacherGrade }
 *   threads/{öğrenciUid}/messages  { from, body, createdAt }
 *
 * Teslimde yalnız cevaplar saklanır; puanı cevaplardan her ekran kendisi hesaplar.
 * Veriler Kurs sekmesi açılınca bir kez okunur. Canlı bağlantı yalnız açık mesaj kutusunda vardır.
 * ========================================== */
let kursClasses = [];         // { id, name, teacherUid, teacherName, members: {uid: ad}, assignments: [], submissions: {} }
let kursLoadedFor = null;     // verisi yüklü üyenin uid'si
let kursLoading = null;
let kursSession = null;       // açık ödev: { cls, asgn, questions, answers, index, startTime }
let kursThreadStop = null;    // açık mesaj kutusunun canlı bağlantısı
let kursNoteTarget = null;

const KURS_CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // karışan 0/O ve 1/I yok
const kursEl = (id) => document.getElementById(id);

function kursIsTeacher() {
  return !!currentUser && (currentUser.role === "teacher" || currentUser.role === "admin");
}
function kursClassRef(id) {
  return window.db.collection("classes").doc(id);
}
function kursTime(ts) {
  return ts && typeof ts.toMillis === "function" ? ts.toMillis() : 0;
}
function kursDate(ms, withTime) {
  if (!ms) return "";
  return new Date(ms).toLocaleString("tr-TR", withTime ? { dateStyle: "short", timeStyle: "short" } : { dateStyle: "medium" });
}
function kursFail(e, text) {
  console.error(text, e);
  showToastMessage(text);
}
function kursEmpty(title, text) {
  return `<div class="empty-state"><h3 class="section-title">${title}</h3><p>${text}</p></div>`;
}

/* --- Öğretmenin kendi alıştırmaları (bu tarayıcıda) --- */
window.getTeacherPrivatePractices = function () {
  const list = dbUserData[STUDY_KEY] && dbUserData[STUDY_KEY].teacherPrivatePractices;
  return Array.isArray(list) ? list : [];
};

/* --- Veri --- */
window.resetKursData = function () {
  kursStopThread();
  kursClasses = [];
  kursLoadedFor = null;
  kursLoading = null;
  kursSession = null;
};

async function kursLoadClass(snap) {
  const uid = currentUser.uid;
  const d = snap.data();
  const mine = d.teacherUid === uid;
  const subs = snap.ref.collection("submissions");
  const [members, assignments, submissions] = await Promise.all([
    mine ? snap.ref.collection("members").get() : null,
    snap.ref.collection("assignments").get(),
    (mine ? subs : subs.where("uid", "==", uid)).get(),
  ]);
  const cls = {
    id: snap.id,
    name: String(d.name || "Sınıf"),
    teacherUid: d.teacherUid,
    teacherName: String(d.teacherName || "Öğretmen"),
    mine: mine,
    members: {},
    assignments: assignments.docs.map((x) => ({ id: x.id, ...x.data() })).sort((a, b) => kursTime(b.createdAt) - kursTime(a.createdAt)),
    submissions: {},
  };
  if (members) members.docs.forEach((m) => { cls.members[m.id] = String(m.data().name || "Öğrenci"); });
  submissions.docs.forEach((s) => { cls.submissions[s.id] = s.data(); });
  return cls;
}

function kursLoad(force) {
  const uid = currentUser.uid;
  if (!force && kursLoadedFor === uid) return Promise.resolve();
  if (kursLoading) return kursLoading;
  kursLoading = (async () => {
    const snaps = [];
    if (kursIsTeacher()) {
      const own = await window.db.collection("classes").where("teacherUid", "==", uid).get();
      snaps.push(...own.docs);
    }
    for (const code of currentUser.classes) {
      if (snaps.some((s) => s.id === code)) continue;
      const s = await kursClassRef(code).get();
      if (s.exists) snaps.push(s);
    }
    const loaded = await Promise.all(snaps.map((s) => kursLoadClass(s).catch((e) => {
      // Sınıftan çıkarılmış öğrenci bu sınıfı artık okuyamaz
      if (e && e.code === "permission-denied") return null;
      throw e;
    })));
    if (!currentUser || currentUser.uid !== uid) return;
    kursClasses = loaded.filter(Boolean);
    kursLoadedFor = uid;
  })().finally(() => { kursLoading = null; });
  return kursLoading;
}

/* --- Puanlama --- */
function kursQuestions(asgn) {
  if (asgn.type === "exam") {
    return GLOBAL_SORU_BANKASI.filter((q) => q.exam === asgn.exam && q.category === asgn.category);
  }
  return (asgn.practice && Array.isArray(asgn.practice.questions) ? asgn.practice.questions : []);
}
function kursIsRight(q, answer) {
  return String(answer).trim().toLocaleLowerCase("el") === String(q.answer).trim().toLocaleLowerCase("el");
}
function kursGrade(asgn, sub) {
  const answers = (sub && sub.answers) || {};
  const r = { correct: 0, wrong: 0, empty: 0, score: 0 };
  const qs = kursQuestions(asgn);
  qs.forEach((q) => {
    const a = answers[q.id];
    if (a == null || a === "") r.empty++;
    else if (kursIsRight(q, a)) r.correct++;
    else r.wrong++;
  });
  r.score = qs.length ? Math.round((r.correct / qs.length) * 100) : 0;
  return r;
}
function kursScoreClass(score) {
  return score >= 70 ? "is-good" : score >= 50 ? "is-mid" : "is-bad";
}

/* --- Ana ekran --- */
window.renderKursPanel = async function (force) {
  const login = kursEl("kurs-login-prompt"), body = kursEl("kurs-body"), status = kursEl("kurs-status");
  if (!login || !body) return;
  login.hidden = !!currentUser;
  if (!currentUser) {
    body.hidden = true;
    status.textContent = "";
    return;
  }
  if (kursSession && !force) return; // açık ödevin üstüne yazma
  if (force || kursLoadedFor !== currentUser.uid) status.textContent = "Sınıflar yükleniyor…";
  try {
    await ensureCloud();
    await kursLoad(force);
  } catch (e) {
    kursFail(e, "Kurs bilgileri alınamadı.");
    status.innerHTML = `Kurs bilgileri alınamadı. <button type="button" class="secondary-btn" onclick="renderKursPanel(true)">Yeniden dene</button>`;
    return;
  }
  if (!currentUser) return;
  status.textContent = "";
  body.hidden = false;
  kursEl("kurs-teacher-view").hidden = !kursIsTeacher();
  if (kursIsTeacher()) {
    renderKursClasses();
    renderAssignForm();
    renderTeacherReports();
    renderTeacherPrivateMaterials();
    renderTeacherMessages();
  }
  renderStudentKurs();
};

window.refreshKurs = async function () {
  await renderKursPanel(true);
  showToastMessage("Kurs bilgileri yenilendi.");
};

window.switchKursTab = function (tab, btn) {
  document.querySelectorAll("#kurs-teacher-tabs .sub-tab-btn").forEach((b) => b.classList.toggle("active", b === btn));
  ["classes", "assign", "reports", "messages", "teacher-mats"].forEach((t) => {
    kursEl("kurs-panel-" + t).style.display = t === tab ? "block" : "none";
  });
  if (tab === "messages") renderTeacherMessages();
  else kursStopThread();
  if (tab === "assign") onAssignTypeChange();
};

function kursOwnClasses() {
  return kursClasses.filter((c) => c.mine);
}
function kursFind(classId, aid) {
  const cls = kursClasses.find((c) => c.id === classId);
  return { cls, asgn: cls && cls.assignments.find((a) => a.id === aid) };
}

/* --- Öğretmen: sınıflar --- */
function renderKursClasses() {
  const list = kursOwnClasses();
  kursEl("kurs-classes-list").innerHTML = list.length ? list.map((c) => {
    const ids = Object.keys(c.members).sort((a, b) => c.members[a].localeCompare(c.members[b], "tr"));
    return `<section class="kurs-card">
      <div class="section-head">
        <h3 class="section-title">${escHtml(c.name)}</h3>
        <button type="button" class="secondary-btn kurs-danger" onclick="deleteClass('${c.id}')">Sınıfı sil</button>
      </div>
      <p class="kurs-code">Katılım kodu <b>${c.id}</b>
        <button type="button" class="secondary-btn" onclick="copyClassCode('${c.id}')">Kopyala</button></p>
      ${ids.length
        ? `<ul class="kurs-members">${ids.map((u) => `<li>${escHtml(c.members[u])}
            <button type="button" class="icon-btn" aria-label="${escHtml(c.members[u])} adlı öğrenciyi çıkar" onclick="removeStudentFromClass('${c.id}','${jsAttr(u)}')">${icon("x")}</button></li>`).join("")}</ul>`
        : `<p class="note">Henüz öğrenci yok. Kodu öğrencilerinizle paylaşın; Kurs sekmesinde yazınca katılırlar.</p>`}
    </section>`;
  }).join("") : kursEmpty("İlk sınıfınızı oluşturun", "Sınıf açınca bir katılım kodu verilir. Öğrenciler bu kodla sınıfa katılır.");
}

function kursNewCode() {
  const n = crypto.getRandomValues(new Uint8Array(8));
  return [...n].map((v) => KURS_CODE_CHARS[v % 32]).join("");
}

window.createClass = async function () {
  const input = kursEl("new-class-name");
  const name = input.value.trim().slice(0, 80);
  if (!name) return showToastMessage("Sınıf adı yazın.");
  try {
    const code = kursNewCode();
    await kursClassRef(code).set({
      name: name,
      teacherUid: currentUser.uid,
      teacherName: currentUser.displayName,
      createdAt: firebase.firestore.FieldValue.serverTimestamp(),
    });
    input.value = "";
    kursClasses.push({ id: code, name, teacherUid: currentUser.uid, teacherName: currentUser.displayName, mine: true, members: {}, assignments: [], submissions: {} });
    renderKursClasses();
    renderAssignForm();
    showToastMessage("Sınıf oluşturuldu.");
  } catch (e) { kursFail(e, "Sınıf oluşturulamadı."); }
};

window.copyClassCode = function (code) {
  const done = () => showToastMessage("Kod kopyalandı: " + code);
  if (navigator.clipboard) navigator.clipboard.writeText(code).then(done).catch(() => prompt("Katılım kodu", code));
  else prompt("Katılım kodu", code);
};

/** Belgeleri parça parça siler */
async function kursDeleteDocs(docs) {
  for (let i = 0; i < docs.length; i += 400) {
    const batch = window.db.batch();
    docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
    await batch.commit();
  }
}

window.deleteClass = async function (id) {
  const cls = kursClasses.find((c) => c.id === id);
  if (!cls || !confirm(`"${cls.name}" sınıfı, ödevleri, teslimleri ve mesajlarıyla kalıcı olarak silinsin mi?`)) return;
  const ref = kursClassRef(id);
  try {
    const members = await ref.collection("members").get();
    const uids = new Set([...members.docs.map((d) => d.id), ...Object.values(cls.submissions).map((s) => s.uid)]);
    for (const uid of uids) await kursDeleteDocs((await ref.collection("threads").doc(uid).collection("messages").get()).docs);
    for (const sub of ["submissions", "assignments"]) await kursDeleteDocs((await ref.collection(sub).get()).docs);
    await kursDeleteDocs(members.docs);
    await ref.delete();
    kursClasses = kursClasses.filter((c) => c.id !== id);
    renderKursPanel();
    showToastMessage("Sınıf silindi.");
  } catch (e) { kursFail(e, "Sınıf tamamen silinemedi. Yeniden deneyin."); }
};

window.removeStudentFromClass = async function (id, uid) {
  const cls = kursClasses.find((c) => c.id === id);
  if (!cls || !confirm(`${cls.members[uid]} sınıftan çıkarılsın mı?`)) return;
  try {
    await kursClassRef(id).collection("members").doc(uid).delete();
    delete cls.members[uid];
    renderKursPanel();
  } catch (e) { kursFail(e, "Öğrenci çıkarılamadı."); }
};

/* --- Öğretmen: ödev ver --- */
function renderAssignForm() {
  const sel = kursEl("assign-class-select");
  const prev = sel.value;
  const list = kursOwnClasses();
  sel.innerHTML = `<option value="">Sınıf seçin</option>` + list.map((c) => `<option value="${c.id}">${escHtml(c.name)}</option>`).join("");
  sel.value = list.some((c) => c.id === prev) ? prev : list.length === 1 ? list[0].id : "";
  renderAssignStudents();
  onAssignTypeChange();
}

window.renderAssignStudents = function () {
  const cls = kursClasses.find((c) => c.id === kursEl("assign-class-select").value);
  const ids = cls ? Object.keys(cls.members) : [];
  kursEl("assign-students").innerHTML = ids.length
    ? `<legend>Yalnız bazı öğrencilere verin (boş bırakırsanız tüm sınıf)</legend>` +
      ids.map((u) => `<label><input type="checkbox" value="${escHtml(u)}"> ${escHtml(cls.members[u])}</label>`).join("")
    : "";
};

window.onAssignTypeChange = function () {
  const exam = kursEl("assign-type-select").value === "exam";
  const sel = kursEl("assign-content-select");
  kursEl("assign-exam-cat-group").hidden = !exam;
  if (exam) {
    const exams = [...new Set(GLOBAL_SORU_BANKASI.map((q) => q.exam))].sort();
    sel.innerHTML = `<option value="">Sınav seçin</option>` + exams.map((e) => `<option value="${escHtml(e)}">${escHtml(e)}</option>`).join("");
    renderExamCategoryOptions();
    return;
  }
  const plain = (h) => escHtml(new DOMParser().parseFromString(String(h || ""), "text/html").body.textContent);
  const group = (label, prefix, items) => (items.length
    ? `<optgroup label="${label}">` + items.map((p) => `<option value="${prefix}:${escHtml(p.id)}">${plain(p.title)} (${plain(p.level)})</option>`).join("") + "</optgroup>"
    : "");
  sel.innerHTML = `<option value="">Alıştırma seçin</option>` +
    group("Özel alıştırmalarım", "private", getTeacherPrivatePractices()) +
    group("Site alıştırmaları", "catalog", PRACTICE_CATALOG) +
    group("Öğretmenlerin paylaştıkları", "public", window.TEACHER_PUBLIC_PRACTICES_LIST || []);
};

window.renderExamCategoryOptions = function () {
  if (kursEl("assign-type-select").value !== "exam") return;
  const exam = kursEl("assign-content-select").value;
  const cats = [...new Set(GLOBAL_SORU_BANKASI.filter((q) => q.exam === exam).map((q) => q.category))];
  kursEl("assign-exam-cat-select").innerHTML = `<option value="">${exam ? "Bölüm seçin" : "Önce sınav seçin"}</option>` +
    cats.map((c) => `<option value="${escHtml(c)}">${escHtml(c)}</option>`).join("");
};

window.submitAssignment = async function (event) {
  event.preventDefault();
  const cls = kursClasses.find((c) => c.id === kursEl("assign-class-select").value);
  const value = kursEl("assign-content-select").value;
  if (!cls) return showToastMessage("Sınıf seçin.");
  if (!value) return showToastMessage("İçerik seçin.");
  const due = kursEl("assign-due-date").value;
  const doc = {
    type: kursEl("assign-type-select").value,
    note: kursEl("assign-teacher-message").value.trim().slice(0, 2000),
    // Teslim günü gece yarısına kadar geçerli
    dueAt: due ? firebase.firestore.Timestamp.fromDate(new Date(due + "T23:59:59")) : null,
    studentUids: [...document.querySelectorAll("#assign-students input:checked")].map((i) => i.value),
    createdAt: firebase.firestore.FieldValue.serverTimestamp(),
  };
  if (doc.type === "exam") {
    doc.exam = value;
    doc.category = kursEl("assign-exam-cat-select").value;
    if (!doc.category) return showToastMessage("Sınav bölümünü seçin.");
    doc.title = `${doc.exam}: ${doc.category}`;
  } else {
    const [source, ...rest] = value.split(":");
    const pool = source === "private" ? getTeacherPrivatePractices() : source === "public" ? window.TEACHER_PUBLIC_PRACTICES_LIST : PRACTICE_CATALOG;
    const p = pool.find((x) => String(x.id) === rest.join(":"));
    if (!p || !(p.questions || []).length) return showToastMessage("Bu alıştırmada soru yok.");
    doc.practice = JSON.parse(JSON.stringify(p));
    doc.title = new DOMParser().parseFromString(String(p.title || ""), "text/html").body.textContent || "Alıştırma";
  }
  doc.title = doc.title.slice(0, 200);
  const btn = kursEl("assign-submit");
  btn.disabled = true;
  try {
    await kursClassRef(cls.id).collection("assignments").add(doc);
    event.target.reset();
    showToastMessage("Ödev verildi.");
    await renderKursPanel(true);
  } catch (e) { kursFail(e, "Ödev verilemedi."); } finally { btn.disabled = false; }
};

window.deleteAssignment = async function (classId, aid) {
  const { cls, asgn } = kursFind(classId, aid);
  if (!asgn || !confirm(`"${asgn.title}" ödevi ve teslimleri silinsin mi?`)) return;
  try {
    const ref = kursClassRef(classId);
    await kursDeleteDocs((await ref.collection("submissions").where("aid", "==", aid).get()).docs);
    await ref.collection("assignments").doc(aid).delete();
    cls.assignments = cls.assignments.filter((a) => a.id !== aid);
    renderTeacherReports();
    renderStudentKurs();
  } catch (e) { kursFail(e, "Ödev silinemedi."); }
};

/* --- Öğretmen: teslimler --- */
window.renderTeacherReports = function () {
  const rows = kursOwnClasses().flatMap((c) => c.assignments.map((a) => ({ c, a })))
    .sort((x, y) => kursTime(y.a.createdAt) - kursTime(x.a.createdAt));
  kursEl("kurs-reports-container").innerHTML = rows.length ? rows.map(({ c, a }) => {
    const targets = a.studentUids && a.studentUids.length ? a.studentUids : Object.keys(c.members);
    const late = a.dueAt && kursTime(a.dueAt) < Date.now();
    const graded = targets.map((u) => {
      const sub = c.submissions[a.id + "_" + u];
      return { u, sub, r: sub && kursGrade(a, sub) };
    });
    const done = graded.filter((g) => g.sub);
    const avg = done.length ? Math.round(done.reduce((s, g) => s + g.r.score, 0) / done.length) : null;
    return `<details class="kurs-card kurs-report">
      <summary><span><b>${escHtml(a.title)}</b><small>${escHtml(c.name)}${a.dueAt ? ", son teslim " + kursDate(kursTime(a.dueAt)) : ""}</small></span>
        <span>${done.length} / ${targets.length} teslim${avg == null ? "" : `, ortalama %${avg}`}</span></summary>
      <div class="kurs-table"><table>
        <thead><tr><th>Öğrenci</th><th>Puan</th><th>Doğru / yanlış / boş</th><th>Süre</th><th>Teslim</th><th></th></tr></thead>
        <tbody>${graded.map(({ u, sub, r }) => {
          const name = escHtml(c.members[u] || "Ayrılmış öğrenci");
          if (!sub) return `<tr><td>${name}</td><td colspan="5" class="note">${late ? "Teslim etmedi" : "Bekleniyor"}</td></tr>`;
          const args = `'${c.id}','${a.id}','${jsAttr(u)}'`;
          return `<tr><td>${name}</td><td class="${kursScoreClass(r.score)}"><b>%${r.score}</b></td><td>${r.correct} / ${r.wrong} / ${r.empty}</td>
            <td>${formatExamTime(Number(sub.timeSpent) || 0)}</td><td>${kursDate(kursTime(sub.completedAt), true)}</td>
            <td><button type="button" class="secondary-btn" onclick="kursOpenSubmission(${args})">Cevaplar</button>
              <button type="button" class="secondary-btn" onclick="kursOpenNote(${args})">${sub.teacherNote || sub.teacherGrade != null ? "Notu düzenle" : "Not ver"}</button></td></tr>`;
        }).join("")}</tbody></table></div>
      <button type="button" class="secondary-btn kurs-danger" onclick="deleteAssignment('${c.id}','${a.id}')">Ödevi sil</button>
    </details>`;
  }).join("") : kursEmpty("Henüz ödev yok", "Ödev Ver bölümünden ilk ödevi verin; teslimler burada görünür.");
};

/** Cevap anahtarındaki değeri okunur metne çevirir */
function kursAnswerText(asgn, q, value) {
  if (value == null || value === "") return "Boş";
  if (asgn.type === "exam") return `${value}) ${(q.options && q.options[value]) || ""}`;
  if (q.type === "tf") return value === "true" ? "Doğru" : "Yanlış";
  if (q.type === "mc") return (q.options && q.options[Number(value)]) || String(value);
  return String(value);
}

window.kursOpenSubmission = function (classId, aid, uid) {
  const { cls, asgn } = kursFind(classId, aid);
  const sub = cls && cls.submissions[aid + "_" + uid];
  if (!asgn || !sub) return;
  kursEl("kurs-detail-modal-body").innerHTML = kursQuestions(asgn).map((q, i) => {
    const a = (sub.answers || {})[q.id];
    const ok = a != null && a !== "" && kursIsRight(q, a);
    return `<div class="kurs-answer ${ok ? "is-good" : "is-bad"}">
      <p>${i + 1}. ${cleanHtml(q.question || [q.before, "…", q.after].filter(Boolean).join(" "))}</p>
      <p>Cevap: <b>${escHtml(kursAnswerText(asgn, q, a))}</b>${ok ? "" : `<br>Doğrusu: <b>${escHtml(kursAnswerText(asgn, q, q.answer))}</b>`}</p>
    </div>`;
  }).join("");
  kursEl("kurs-detail-modal").style.display = "flex";
};
window.kursCloseDetailModal = function () { kursEl("kurs-detail-modal").style.display = "none"; };

window.kursOpenNote = function (classId, aid, uid) {
  const { cls } = kursFind(classId, aid);
  const sub = cls && cls.submissions[aid + "_" + uid];
  if (!sub) return;
  kursNoteTarget = { classId, id: aid + "_" + uid };
  kursEl("kurs-teacher-grade-input").value = sub.teacherGrade != null ? sub.teacherGrade : "";
  kursEl("kurs-teacher-note-input").value = sub.teacherNote || "";
  kursEl("kurs-note-modal").style.display = "flex";
};
window.kursCloseNoteModal = function () { kursEl("kurs-note-modal").style.display = "none"; };

window.kursSaveTeacherNote = async function () {
  const raw = kursEl("kurs-teacher-grade-input").value;
  const grade = raw === "" ? null : Number(raw);
  if (grade != null && !(grade >= 0 && grade <= 100)) return showToastMessage("Puan 0 ile 100 arasında olmalı.");
  const patch = { teacherGrade: grade, teacherNote: kursEl("kurs-teacher-note-input").value.trim().slice(0, 4000) };
  try {
    await kursClassRef(kursNoteTarget.classId).collection("submissions").doc(kursNoteTarget.id).update(patch);
    const cls = kursClasses.find((c) => c.id === kursNoteTarget.classId);
    Object.assign(cls.submissions[kursNoteTarget.id], patch);
    kursCloseNoteModal();
    renderTeacherReports();
    showToastMessage("Not kaydedildi.");
  } catch (e) { kursFail(e, "Not kaydedilemedi."); }
};

window.renderTeacherPrivateMaterials = function () {
  const box = kursEl("kurs-teacher-mats-list");
  if (!box) return;
  const list = getTeacherPrivatePractices();
  box.innerHTML = list.length
    ? `<ul class="kurs-members">${list.map((p) => `<li>${cleanHtml(p.title)} <button type="button" class="icon-btn" aria-label="Sil" onclick="deleteTeacherPrivatePractice('${jsAttr(p.id)}')">${icon("trash")}</button></li>`).join("")}</ul>`
    : `<p class="note">Henüz özel alıştırmanız yok.</p>`;
};
window.deleteTeacherPrivatePractice = function (id) {
  if (!confirm("Bu alıştırma silinsin mi? Daha önce verdiğiniz ödevler etkilenmez.")) return;
  dbUserData[STUDY_KEY].teacherPrivatePractices = getTeacherPrivatePractices().filter((p) => p.id !== id);
  saveStudyData();
  renderTeacherPrivateMaterials();
  onAssignTypeChange();
};

/* --- Mesajlar --- */
function kursStopThread() {
  if (kursThreadStop) kursThreadStop();
  kursThreadStop = null;
}

function kursOpenThread(classId, studentUid, boxId) {
  kursStopThread();
  const box = kursEl(boxId);
  if (!classId || !studentUid) {
    box.innerHTML = `<p class="note">Yazışmak için kişi seçin.</p>`;
    return;
  }
  box.innerHTML = `<p class="note">Yükleniyor…</p>`;
  kursThreadStop = kursClassRef(classId).collection("threads").doc(studentUid).collection("messages")
    .orderBy("createdAt").limitToLast(100)
    .onSnapshot((snap) => {
      box.innerHTML = snap.docs.map((d) => {
        const m = d.data({ serverTimestamps: "estimate" });
        return `<div class="kurs-msg ${m.from === (currentUser && currentUser.uid) ? "is-mine" : ""}"><p>${escHtml(m.body)}</p><small>${kursDate(kursTime(m.createdAt), true)}</small></div>`;
      }).join("") || `<p class="note">Henüz mesaj yok.</p>`;
      box.scrollTop = box.scrollHeight;
    }, (e) => {
      console.warn("Mesajlar", e);
      box.innerHTML = `<p class="note">Mesajlar alınamadı.</p>`;
    });
}

async function kursSend(classId, studentUid, inputId) {
  const input = kursEl(inputId);
  const body = input.value.trim().slice(0, 4000);
  if (!classId || !studentUid) return showToastMessage("Kişi seçin.");
  if (!body) return showToastMessage("Mesaj yazın.");
  input.value = "";
  try {
    await kursClassRef(classId).collection("threads").doc(studentUid).collection("messages").add({
      from: currentUser.uid,
      body: body,
      createdAt: firebase.firestore.FieldValue.serverTimestamp(),
    });
  } catch (e) {
    input.value = body;
    kursFail(e, "Mesaj gönderilemedi.");
  }
}

function renderTeacherMessages() {
  const sel = kursEl("kurs-msg-student-select");
  const prev = sel.value;
  sel.innerHTML = `<option value="">Öğrenci seçin</option>` + kursOwnClasses().map((c) =>
    `<optgroup label="${escHtml(c.name)}">` + Object.keys(c.members).map((u) => `<option value="${c.id}/${escHtml(u)}">${escHtml(c.members[u])}</option>`).join("") + "</optgroup>").join("");
  sel.value = prev;
  if (sel.selectedIndex < 0) sel.value = "";
  if (kursEl("kurs-panel-messages").style.display === "block") openTeacherThread();
}
window.openTeacherThread = function () {
  const [classId, uid] = kursEl("kurs-msg-student-select").value.split("/");
  kursOpenThread(classId, uid, "kurs-msg-thread");
};
window.sendKursMessageFromTeacher = function () {
  const [classId, uid] = kursEl("kurs-msg-student-select").value.split("/");
  kursSend(classId, uid, "kurs-msg-input-teacher");
};
window.toggleStudentThread = function (open) {
  if (open) openStudentThread();
  else kursStopThread();
};
window.openStudentThread = function () {
  kursOpenThread(kursEl("kurs-msg-class-select").value, currentUser.uid, "kurs-msg-thread-student");
};
window.sendKursMessageFromStudent = function () {
  kursSend(kursEl("kurs-msg-class-select").value, currentUser.uid, "kurs-msg-input-student");
};

/* --- Öğrenci --- */
window.joinClass = async function (event) {
  event.preventDefault();
  const input = kursEl("kurs-join-code");
  const code = input.value.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (code.length !== 8) return showToastMessage("Kod 8 karakter olmalı.");
  if (kursClasses.some((c) => c.id === code)) return showToastMessage("Bu sınıftasınız.");
  try {
    const snap = await kursClassRef(code).get();
    if (!snap.exists) return showToastMessage("Bu kodla bir sınıf bulunamadı.");
    const ref = kursClassRef(code).collection("members").doc(currentUser.uid);
    if (!(await ref.get()).exists) {
      await ref.set({ name: currentUser.displayName, joinedAt: firebase.firestore.FieldValue.serverTimestamp() });
    }
    await window.db.collection("members").doc(currentUser.uid).update({ classes: firebase.firestore.FieldValue.arrayUnion(code) });
    if (!currentUser.classes.includes(code)) currentUser.classes.push(code);
    input.value = "";
    await renderKursPanel(true);
    showToastMessage("Sınıfa katıldınız.");
  } catch (e) { kursFail(e, "Sınıfa katılınamadı."); }
};

window.leaveClass = async function (id) {
  const cls = kursClasses.find((c) => c.id === id);
  if (!cls || !confirm(`"${cls.name}" sınıfından ayrılmak istiyor musunuz?`)) return;
  try {
    await kursClassRef(id).collection("members").doc(currentUser.uid).delete();
    await window.db.collection("members").doc(currentUser.uid).update({ classes: firebase.firestore.FieldValue.arrayRemove(id) });
    currentUser.classes = currentUser.classes.filter((c) => c !== id);
    kursClasses = kursClasses.filter((c) => c.id !== id);
    renderKursPanel();
  } catch (e) { kursFail(e, "Sınıftan ayrılınamadı."); }
};

function kursMyAssignments() {
  const uid = currentUser.uid;
  return kursClasses.filter((c) => !c.mine).flatMap((c) => c.assignments
    .filter((a) => !a.studentUids || !a.studentUids.length || a.studentUids.includes(uid))
    .map((a) => {
      const sub = c.submissions[a.id + "_" + uid];
      return { c, a, sub, state: sub ? "done" : a.dueAt && kursTime(a.dueAt) < Date.now() ? "late" : "open" };
    }));
}

function renderStudentKurs() {
  const joined = kursClasses.filter((c) => !c.mine);
  kursEl("kurs-task-workspace").hidden = true;
  kursEl("kurs-overview").hidden = false;
  kursEl("kurs-student-title").textContent = kursIsTeacher() ? "Öğrenci olarak katıldığım sınıflar" : "Ödevlerim";
  kursEl("kurs-joined").innerHTML = joined.map((c) => `<li>${escHtml(c.name)} <small>${escHtml(c.teacherName)}</small>
    <button type="button" class="icon-btn" aria-label="${escHtml(c.name)} sınıfından ayrıl" onclick="leaveClass('${c.id}')">${icon("x")}</button></li>`).join("");
  const all = kursMyAssignments();
  const groups = [["open", "Bekleyen ödevler"], ["late", "Süresi geçenler"], ["done", "Tamamlananlar"]];
  kursEl("kurs-student-assignments").innerHTML = all.length
    ? groups.map(([k, label]) => {
        const items = all.filter((x) => x.state === k);
        return items.length ? `<h3 class="section-title">${label}</h3>` + items.map(kursStudentCard).join("") : "";
      }).join("")
    : joined.length
      ? kursEmpty("Şu an ödeviniz yok", "Öğretmeniniz ödev verince burada görünür.")
      : kursIsTeacher() ? "" : kursEmpty("Bir sınıfa katılın", "Öğretmeninizin verdiği 8 karakterli kodu yukarıya yazın.");
  const msg = kursEl("kurs-student-messages");
  msg.hidden = !joined.length;
  const sel = kursEl("kurs-msg-class-select");
  const prev = sel.value;
  sel.innerHTML = joined.map((c) => `<option value="${c.id}">${escHtml(c.teacherName)}, ${escHtml(c.name)}</option>`).join("");
  if (joined.some((c) => c.id === prev)) sel.value = prev;
  if (joined.length && msg.open) openStudentThread();
}

function kursStudentCard({ c, a, sub, state }) {
  let side = `<span class="note">Süre doldu</span>`;
  if (state === "open") side = `<button type="button" class="main-btn" onclick="startKursTask('${c.id}','${a.id}')">Başla</button>`;
  if (state === "done") {
    const r = kursGrade(a, sub);
    side = `<span class="kurs-score ${kursScoreClass(r.score)}">%${r.score}<small>${r.correct} doğru, ${r.wrong} yanlış, ${r.empty} boş</small></span>`;
  }
  const feedback = state === "done" && (sub.teacherNote || sub.teacherGrade != null)
    ? `<p class="kurs-note"><b>Öğretmenin notu${sub.teacherGrade != null ? ": " + escHtml(sub.teacherGrade) : ""}</b> ${escHtml(sub.teacherNote || "")}</p>` : "";
  return `<article class="kurs-card kurs-task"><div>
      <h4>${escHtml(a.title)}</h4>
      <p class="note">${escHtml(c.name)}${a.dueAt ? ", son teslim " + kursDate(kursTime(a.dueAt)) : ""}</p>
      ${a.note ? `<p class="kurs-note">${escHtml(a.note)}</p>` : ""}${feedback}
    </div>${side}</article>`;
}

/* --- Ödev çözme --- */
window.startKursTask = function (classId, aid) {
  const { cls, asgn } = kursFind(classId, aid);
  const questions = asgn ? kursQuestions(asgn) : [];
  if (!questions.length) return showToastMessage("Bu ödevin soruları bulunamadı.");
  kursStopThread();
  kursSession = { cls, asgn, questions, answers: {}, index: 0, startTime: Date.now() };
  kursEl("kurs-overview").hidden = true;
  kursEl("kurs-task-workspace").hidden = false;
  if (asgn.type === "exam") renderKursExam();
  else renderKursPractice();
  window.scrollTo({ top: 0 });
};

window.cancelKursTask = function (ask) {
  if (ask && !confirm("Ödevden çıkılsın mı? Cevaplarınız silinir.")) return;
  kursSession = null;
  renderKursPanel();
};

function kursTaskHead() {
  return `<div class="player-header"><button type="button" class="secondary-btn" onclick="cancelKursTask(true)">Ödevden çık</button>
    <h2 class="active-video-title">${escHtml(kursSession.asgn.title)}</h2></div>`;
}

function kursFillInput(q, i) {
  if (q.type === "fill-select") {
    return `<select class="cloze-inline-select" data-q="${i}" aria-label="${i + 1}. boşluk"><option value="">Seçin</option>${(q.options || [])
      .map((o) => `<option value="${escHtml(o)}">${escHtml(o)}</option>`).join("")}</select>`;
  }
  return `<input type="text" class="cloze-inline-input" data-q="${i}" autocomplete="off" aria-label="${i + 1}. boşluk">`;
}

function renderKursPractice() {
  const { asgn, questions } = kursSession;
  const inText = new Set();
  const isFill = (q) => q && String(q.type).startsWith("fill");
  // Metindeki [1], [2] işaretleri boşluk kutusuna dönüşür
  const text = cleanHtml(String(asgn.practice.text || "")).replace(/\r?\n/g, "<br>").replace(/\[(\d+)\]/g, (m, n) => {
    const i = n - 1;
    if (!isFill(questions[i]) || questions[i].before || questions[i].after || inText.has(i)) return m;
    inText.add(i);
    return kursFillInput(questions[i], i);
  });
  const list = questions.map((q, i) => {
    if (inText.has(i)) return "";
    let body;
    if (isFill(q)) body = `<p>${i + 1}. ${cleanHtml(q.before || q.question || "")} ${kursFillInput(q, i)} ${cleanHtml(q.after || "")}</p>`;
    else {
      const opts = q.type === "tf" ? [["true", "Doğru"], ["false", "Yanlış"]] : (q.options || []).map((o, k) => [String(k), cleanHtml(o)]);
      body = `<p>${i + 1}. ${cleanHtml(q.question || "")}</p>` + opts.map(([v, label]) =>
        `<label class="kurs-option"><input type="radio" name="kq${i}" data-q="${i}" value="${v}"> <span>${label}</span></label>`).join("");
    }
    return `<div class="kurs-question">${body}</div>`;
  }).join("");
  kursEl("kurs-task-workspace").innerHTML = `${kursTaskHead()}
    <div class="practice-split-layout">
      <div class="practice-text-panel"><div class="kurs-text">${text}</div></div>
      <div class="practice-questions-panel">${list}
        <button type="button" class="main-btn" onclick="submitKursTask()">Teslim et</button></div>
    </div>`;
  kursEl("kurs-task-workspace").onchange = (e) => {
    const i = e.target.dataset && e.target.dataset.q;
    if (i != null && kursSession) kursSession.answers[questions[i].id] = e.target.value.trim();
  };
}

function renderKursExam() {
  const { questions, index, answers } = kursSession;
  const q = questions[index];
  const box = kursEl("kurs-task-workspace");
  box.onchange = null;
  box.innerHTML = `${kursTaskHead()}
    <p class="note">Soru ${index + 1} / ${questions.length}, cevaplanan ${Object.keys(answers).length}</p>
    <div class="kurs-question">${q.description ? `<p class="note">${cleanHtml(q.description)}</p>` : ""}<p class="kurs-text">${cleanHtml(q.question)}</p></div>
    ${Object.entries(q.options).map(([k, v]) => `<button type="button" class="kurs-option" aria-pressed="${answers[q.id] === k}" onclick="pickKursAnswer('${jsAttr(k)}')"><b>${escHtml(k)}</b> <span>${cleanHtml(v)}</span></button>`).join("")}
    <div class="kurs-nav">
      <button type="button" class="secondary-btn" onclick="goKursExam(${index - 1})" ${index ? "" : "disabled"}>Önceki</button>
      ${index < questions.length - 1
        ? `<button type="button" class="main-btn" onclick="goKursExam(${index + 1})">Sonraki</button>`
        : `<button type="button" class="main-btn" onclick="submitKursTask()">Teslim et</button>`}
    </div>
    <div class="kurs-palette">${questions.map((x, i) => `<button type="button" class="${answers[x.id] ? "is-answered" : ""}" ${i === index ? 'aria-current="true"' : ""} aria-label="${i + 1}. soru" onclick="goKursExam(${i})">${i + 1}</button>`).join("")}</div>`;
}
window.pickKursAnswer = function (k) {
  kursSession.answers[kursSession.questions[kursSession.index].id] = k;
  renderKursExam();
};
window.goKursExam = function (i) {
  kursSession.index = i;
  renderKursExam();
};

window.submitKursTask = async function () {
  const s = kursSession;
  const empty = s.questions.filter((q) => !s.answers[q.id]).length;
  if (empty && !confirm(`${empty} soru boş. Yine de teslim edilsin mi?`)) return;
  const id = s.asgn.id + "_" + currentUser.uid;
  const sub = {
    aid: s.asgn.id,
    uid: currentUser.uid,
    answers: s.answers,
    timeSpent: Math.min(86400, Math.floor((Date.now() - s.startTime) / 1000)),
    completedAt: firebase.firestore.FieldValue.serverTimestamp(),
  };
  try {
    await kursClassRef(s.cls.id).collection("submissions").doc(id).set(sub);
  } catch (e) { return kursFail(e, "Teslim edilemedi. Cevaplarınız ekranda duruyor, yeniden deneyin."); }
  s.cls.submissions[id] = { ...sub, completedAt: firebase.firestore.Timestamp.now() };
  const r = kursGrade(s.asgn, sub);
  kursSession = null;
  kursEl("kurs-task-workspace").innerHTML = `<div class="empty-state"><h2 class="kurs-score ${kursScoreClass(r.score)}">%${r.score}</h2>
    <p>${r.correct} doğru, ${r.wrong} yanlış, ${r.empty} boş. Cevaplarınız öğretmeninize iletildi.</p>
    <button type="button" class="main-btn" onclick="renderKursPanel()">Ödevlerime dön</button></div>`;
};
