/* ==========================================
 * VİDEO DERSLER
 * Liste video-dersler/liste.json içindedir; her ünitenin kendi sayfası vardır:
 * video, çalışma kâğıdı ve test (video-dersler/<ad>/).
 * ========================================== */
(function () {
  const SEVIYE = { A1: "Başlangıç", A2: "Temel", B1: "Orta", B2: "Orta-üstü", C1: "İleri", C2: "Uzman", YDS: "Sınav hazırlığı" };
  let liste = null;

  function oge(ad, metin, sinif) {
    const e = document.createElement(ad);
    if (metin != null) e.textContent = metin;
    if (sinif) e.className = sinif;
    return e;
  }

  function kart(x) {
    const a = oge("a", null, "vders-card");
    a.href = "video-dersler/" + encodeURIComponent(x.ad) + "/";
    a.append(oge("strong", x.baslik));
    const ol = oge("ol");
    x.dersler.forEach((d) => ol.append(oge("li", d)));
    a.append(ol);
    a.append(oge("small", [x.video ? x.video + " video" : x.dersler.length + " ders (videolar yakında)", x.soru ? x.soru + " soruluk test" : "", x.pdf ? "çalışma kâğıdı" : ""].filter(Boolean).join(" · ")));
    a.append(oge("span", "Üniteyi aç", "vders-go"));
    return a;
  }

  window.renderVideoDersler = async function () {
    const kutu = document.getElementById("vders-list");
    if (!kutu || liste) return;
    kutu.replaceChildren(oge("p", "Yükleniyor…", "note"));
    try {
      const r = await fetch("video-dersler/liste.json", { cache: "no-cache" });
      if (!r.ok) throw new Error(String(r.status));
      liste = await r.json();
    } catch (e) {
      const d = oge("button", "Yeniden dene", "secondary-btn");
      d.type = "button";
      d.onclick = window.renderVideoDersler;
      kutu.replaceChildren(oge("p", "Dersler yüklenemedi. İnternet bağlantınızı denetleyin."), d);
      return;
    }
    kutu.replaceChildren();
    if (!liste.length) kutu.append(oge("p", "Henüz video ders eklenmedi."));
    [...new Set(liste.map((x) => x.seviye))].forEach((s) => {
      if (s) kutu.append(oge("h3", s + " " + (SEVIYE[s] || ""), "section-title"));
      const g = oge("div", null, "vders-grid");
      liste.filter((x) => x.seviye === s).forEach((x) => g.append(kart(x)));
      kutu.append(g);
    });
  };
})();
