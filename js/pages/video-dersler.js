/* ==========================================
 * VİDEO DERSLER
 * Liste video-dersler/liste.json içindedir; her ünitenin kendi sayfası vardır:
 * video, çalışma kâğıdı ve test (video-dersler/<ad>/).
 * YouTube dersleri video-dersler/youtube.json içindedir (seviye seviye).
 * ========================================== */
(function () {
  const SEVIYE = { A1: "Başlangıç", A2: "Temel", B1: "Orta", B2: "Orta-üstü", C1: "İleri", C2: "Uzman", YDS: "Sınav hazırlığı" };
  let liste = null, yt = [];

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

  // Bir seviyenin YouTube dersleri: tek oynatıcı, yanında ders listesi. Video tıklanınca yüklenir.
  function youtube(l) {
    const kutu = oge("div", null, "yders"), ekran = oge("div", null, "yders-ekran"), ol = oge("ol", null, "yders-liste");
    const dugmeler = l.videolar.map((v) => {
      const b = oge("button");
      b.type = "button";
      b.append(oge("span", v.no, "yders-no"), oge("span", v.ad));
      b.onclick = () => { sec(v, b); oynat(v); };
      const li = oge("li");
      li.append(b);
      ol.append(li);
      return b;
    });
    function oynat(v) {
      const f = oge("iframe");
      f.src = "https://www.youtube-nocookie.com/embed/" + encodeURIComponent(v.id) + "?autoplay=1&rel=0";
      f.title = v.ad;
      f.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
      f.allowFullscreen = true;
      f.referrerPolicy = "strict-origin-when-cross-origin";
      ekran.replaceChildren(f);
    }
    function sec(v, b) { dugmeler.forEach((x) => x.setAttribute("aria-current", x === b)); }
    const ilk = l.videolar[0], kapak = oge("button", null, "yders-kapak"), resim = oge("img");
    kapak.type = "button";
    kapak.setAttribute("aria-label", "Oynat: " + ilk.ad);
    resim.src = "https://i.ytimg.com/vi/" + encodeURIComponent(ilk.id) + "/hqdefault.jpg";
    resim.alt = "";
    kapak.append(resim, oge("span", "▶", "yders-oynat"));
    kapak.onclick = () => oynat(ilk);
    ekran.append(kapak);
    sec(ilk, dugmeler[0]);
    const yan = oge("div", null, "yders-yan"), a = oge("a", "Listeyi YouTube'da aç", "yders-dis");
    a.href = "https://www.youtube.com/playlist?list=" + encodeURIComponent(l.liste);
    a.target = "_blank";
    a.rel = "noopener";
    yan.append(ol, a);
    kutu.append(ekran, yan);
    return kutu;
  }

  window.renderVideoDersler = async function () {
    const kutu = document.getElementById("vders-list");
    if (!kutu || liste) return;
    kutu.replaceChildren(oge("p", "Yükleniyor…", "note"));
    const bekle = fetch("video-dersler/youtube.json", { cache: "no-cache" }).then((x) => (x.ok ? x.json() : null)).catch(() => null);
    try {
      const r = await fetch("video-dersler/liste.json", { cache: "no-cache" });
      if (!r.ok) throw new Error(String(r.status));
      const y = await bekle;
      yt = (y?.listeler || []).filter((l) => l.videolar.length);
      liste = await r.json();
    } catch (e) {
      const d = oge("button", "Yeniden dene", "secondary-btn");
      d.type = "button";
      d.onclick = window.renderVideoDersler;
      kutu.replaceChildren(oge("p", "Dersler yüklenemedi. İnternet bağlantınızı denetleyin."), d);
      return;
    }
    kutu.replaceChildren();
    if (!liste.length && !yt.length) kutu.append(oge("p", "Henüz video ders eklenmedi."));
    const sira = Object.keys(SEVIYE);
    [...new Set([...yt, ...liste].map((x) => x.seviye))].sort((a, b) => sira.indexOf(a) - sira.indexOf(b)).forEach((s) => {
      if (s) kutu.append(oge("h3", s + " " + (SEVIYE[s] || ""), "section-title"));
      const l = yt.find((x) => x.seviye === s);
      if (l) kutu.append(youtube(l));
      if (!liste.some((x) => x.seviye === s)) return;
      const g = oge("div", null, "vders-grid");
      liste.filter((x) => x.seviye === s).forEach((x) => g.append(kart(x)));
      kutu.append(g);
    });
  };
})();
