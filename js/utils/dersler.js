/* ==========================================
 * ÖĞRENME YOLU: ders içerikleri (A1)
 *
 * letters: [harf, okunuş]        yalnız alfabe derslerinde
 * words:   [Yunanca, Türkçe]     ders bitince "Ders Kelimeleri" destesine girer
 * lines:   [Yunanca, Türkçe]     örnek cümleler; cümle kurma sorusu bunlardan çıkar
 * intro:   kısa anlatım paragrafları (HTML)
 * ========================================== */
const DERSLER = [
  {
    id: "alfabe-1", bolum: "Alfabe", title: "Tanıdık harfler",
    intro: [
      "Yunan alfabesinde 24 harf var. Bu ilk gruptaki sesler Türkçede de bulunur.",
      "Görünüşe aldanmayın: <b>Η η</b> h değil <b>i</b>, <b>ν</b> ise v değil <b>n</b> okunur.",
      "Harfin üstündeki çizgi (<b>ά</b>) vurguyu gösterir; o hece daha güçlü söylenir. <b>αι</b> birlikte <b>e</b> okunur.",
    ],
    letters: [["Α α", "a"], ["Ε ε", "e"], ["Η η", "i (ita)"], ["Ι ι", "i (yota)"], ["Ο ο", "o (omikron)"], ["Κ κ", "k"], ["Μ μ", "m"], ["Ν ν", "n"], ["Τ τ", "t"]],
    words: [["ναι", "evet"], ["και", "ve"], ["ένα", "bir"], ["μάτι", "göz"], ["νέο", "yeni"], ["κακό", "kötü"]],
    lines: [],
  },
  {
    id: "alfabe-2", bolum: "Alfabe", title: "Yanıltan harfler",
    intro: [
      "Bu harfler Latin harflerine benzer ama başka okunur: <b>Β β</b> v, <b>Ρ ρ</b> r, <b>Υ υ</b> i, <b>Χ χ</b> h.",
      "Küçük sigma kelime sonunda <b>ς</b>, başka yerde <b>σ</b> yazılır. Sesi aynıdır: s.",
      "<b>ου</b> birlikte <b>u</b> okunur. <b>Ω ω</b> ile <b>Ο ο</b> aynı sestir; ayrım yalnız yazımdadır.",
    ],
    letters: [["Β β", "v"], ["Ρ ρ", "r"], ["Υ υ", "i (ipsilon)"], ["Χ χ", "h"], ["Σ σ ς", "s"], ["Λ λ", "l"], ["Π π", "p"], ["Ω ω", "o (omega)"]],
    words: [["σπίτι", "ev"], ["νερό", "su"], ["καλός", "iyi"], ["χέρι", "el"], ["ώρα", "saat, zaman"], ["πού", "nerede"], ["λίγο", "biraz"]],
    lines: [],
  },
  {
    id: "alfabe-3", bolum: "Alfabe", title: "Yeni sesler",
    intro: [
      "<b>Θ θ</b> peltek s'dir (İngilizce <i>think</i>). <b>Δ δ</b> peltek z'dir (İngilizce <i>this</i>).",
      "<b>Γ γ</b> kalın ünlüden önce yumuşak bir g, <b>ε</b> ve <b>ι</b> seslerinden önce y gibidir: <b>γεια</b> = ya.",
      "Birlikte okunanlar: <b>μπ</b> b, <b>ντ</b> d, <b>γκ</b> g, <b>ει</b> ve <b>οι</b> i, <b>αυ</b> av/af, <b>ευ</b> ev/ef.",
    ],
    letters: [["Θ θ", "peltek s"], ["Δ δ", "peltek z"], ["Γ γ", "yumuşak g / y"], ["Φ φ", "f"], ["Ζ ζ", "z"], ["Ξ ξ", "ks"], ["Ψ ψ", "ps"]],
    words: [["γεια", "merhaba"], ["δύο", "iki"], ["θάλασσα", "deniz"], ["φίλος", "arkadaş"], ["ψωμί", "ekmek"], ["ξένος", "yabancı"], ["ζωή", "hayat"], ["μπαμπάς", "baba"]],
    lines: [],
  },
  {
    id: "selam", bolum: "İlk konuşma", title: "Selamlaşma",
    intro: [
      "Tek kişiye ve yakınlarınıza <b>γεια σου</b>, birden çok kişiye veya resmî konuşmada <b>γεια σας</b> denir.",
      "<b>Παρακαλώ</b> hem “lütfen” hem “rica ederim” demektir.",
      "Yunancada soru işareti noktalı virgüldür: <b>Τι κάνεις;</b>",
    ],
    words: [["καλημέρα", "günaydın"], ["καλησπέρα", "iyi akşamlar"], ["καληνύχτα", "iyi geceler"], ["ευχαριστώ", "teşekkür ederim"], ["παρακαλώ", "lütfen, rica ederim"], ["συγγνώμη", "özür dilerim"], ["αντίο", "hoşça kal"], ["όχι", "hayır"]],
    lines: [["Γεια σου, τι κάνεις;", "Merhaba, nasılsın?"], ["Καλά, ευχαριστώ. Εσύ;", "İyiyim, teşekkür ederim. Sen?"], ["Καλημέρα σας, τι κάνετε;", "Günaydın, nasılsınız?"]],
  },
  {
    id: "eimai", bolum: "İlk konuşma", title: "Kendini tanıtma: είμαι",
    intro: [
      "“Olmak” fiili: <b>είμαι</b> ben …-im, <b>είσαι</b> sen …-sin, <b>είναι</b> o …-dir, <b>είμαστε</b> biz …-iz, <b>είστε</b> siz …-siniz, <b>είναι</b> onlar …-dir.",
      "Kişi zaten fiilden anlaşılır; <b>εγώ</b> (ben), <b>εσύ</b> (sen) yalnız vurgulamak için söylenir.",
      "Olumsuz için fiilin önüne <b>δεν</b> gelir: <b>Δεν είμαι Έλληνας.</b>",
    ],
    words: [["είμαι", "ben …-im"], ["είσαι", "sen …-sin"], ["είναι", "o …-dir"], ["εγώ", "ben"], ["εσύ", "sen"], ["όνομα", "ad"], ["από", "-den, -dan"], ["Τουρκία", "Türkiye"], ["Ελλάδα", "Yunanistan"]],
    lines: [["Με λένε Ελένη.", "Benim adım Eleni."], ["Πώς σε λένε;", "Adın ne?"], ["Είμαι από την Τουρκία.", "Türkiye'denim."], ["Δεν είμαι από την Ελλάδα.", "Yunanistan'dan değilim."]],
  },
  {
    id: "sayilar", bolum: "İlk konuşma", title: "Sayılar 1–10",
    intro: [
      "Bir, üç ve dört ismin cinsine göre değişir: <b>ένας</b> άντρας (bir adam), <b>μία</b> γυναίκα (bir kadın), <b>ένα</b> παιδί (bir çocuk).",
      "Sayarken nötr biçimler söylenir: ένα, δύο, τρία, τέσσερα.",
      "Yaş sormak için: <b>Πόσων χρονών είσαι;</b>",
    ],
    words: [["τρία", "üç"], ["τέσσερα", "dört"], ["πέντε", "beş"], ["έξι", "altı"], ["εφτά", "yedi"], ["οχτώ", "sekiz"], ["εννιά", "dokuz"], ["δέκα", "on"]],
    lines: [["Πόσων χρονών είσαι;", "Kaç yaşındasın?"], ["Είμαι δέκα χρονών.", "On yaşındayım."], ["Θέλω δύο νερά, παρακαλώ.", "İki su istiyorum, lütfen."]],
  },
  {
    id: "artikel", bolum: "Temel yapı", title: "Artikeller: ο, η, το",
    intro: [
      "Her ismin cinsi vardır ve önüne artikel gelir: <b>ο</b> eril, <b>η</b> dişil, <b>το</b> nötr.",
      "Sonek ipucu verir: <b>-ος, -ας, -ης</b> çoğunlukla eril, <b>-α, -η</b> dişil, <b>-ο, -ι, -μα</b> nötrdür.",
      "Kelimeyi artikeliyle ezberleyin: “kitap” değil, <b>το βιβλίο</b>. Özel adlar da artikel alır: <b>ο Γιάννης</b>.",
    ],
    words: [["ο άντρας", "adam, erkek"], ["η γυναίκα", "kadın"], ["το παιδί", "çocuk"], ["το βιβλίο", "kitap"], ["η πόρτα", "kapı"], ["ο δρόμος", "yol"], ["το τραπέζι", "masa"], ["η καρέκλα", "sandalye"]],
    lines: [["Το βιβλίο είναι στο τραπέζι.", "Kitap masanın üstünde."], ["Η πόρτα είναι ανοιχτή.", "Kapı açık."], ["Ο Γιάννης είναι φίλος μου.", "Yannis benim arkadaşım."]],
  },
  {
    id: "aile", bolum: "Temel yapı", title: "Aile",
    intro: [
      "Sahiplik sözcüğü isimden <b>sonra</b> gelir, artikel de kalır: <b>η μητέρα μου</b> annem, <b>ο αδερφός σου</b> kardeşin.",
      "<b>μου</b> benim, <b>σου</b> senin, <b>του</b> onun (erkek), <b>της</b> onun (kadın), <b>μας</b> bizim, <b>σας</b> sizin, <b>τους</b> onların.",
    ],
    words: [["η οικογένεια", "aile"], ["η μητέρα", "anne"], ["ο πατέρας", "baba (resmî)"], ["ο αδερφός", "erkek kardeş"], ["η αδερφή", "kız kardeş"], ["ο γιος", "oğul"], ["η κόρη", "kız evlat"], ["ο παππούς", "dede"], ["η γιαγιά", "nine"]],
    lines: [["Η μητέρα μου είναι από την Αθήνα.", "Annem Atinalı."], ["Αυτός είναι ο αδερφός μου.", "Bu benim erkek kardeşim."], ["Πού είναι η αδερφή σου;", "Kız kardeşin nerede?"]],
  },
  {
    id: "exo", bolum: "Temel yapı", title: "Sahip olmak: έχω",
    intro: [
      "“Bende var” demek için <b>έχω</b> kullanılır: <b>έχω, έχεις, έχει, έχουμε, έχετε, έχουν</b>.",
      "Bu ekler (-ω, -εις, -ει, -ουμε, -ετε, -ουν) Yunanca fiillerin en yaygın çekimidir; bir kez öğrenince yüzlerce fiile yarar.",
      "Nesne olan dişil ve eril isimlerde artikel değişir: ο → <b>τον</b>, η → <b>την</b>. Nötr değişmez.",
    ],
    words: [["έχω", "sahibim, bende var"], ["ο σκύλος", "köpek"], ["η γάτα", "kedi"], ["το αυτοκίνητο", "araba"], ["το κλειδί", "anahtar"], ["το δωμάτιο", "oda"], ["ο χρόνος", "zaman, yıl"], ["μεγάλο", "büyük"], ["μικρό", "küçük"]],
    lines: [["Έχω έναν σκύλο και μία γάτα.", "Bir köpeğim ve bir kedim var."], ["Δεν έχω χρόνο σήμερα.", "Bugün zamanım yok."], ["Έχεις αδέρφια;", "Kardeşin var mı?"]],
  },
  {
    id: "yemek", bolum: "Günlük hayat", title: "Yiyecek: θέλω, μου αρέσει",
    intro: [
      "<b>Θέλω</b> istiyorum demektir, έχω gibi çekilir: θέλω, θέλεις, θέλει…",
      "Beğenmek ters kurulur: <b>μου αρέσει</b> ο καφές = kahve bana hoş gelir, yani kahveyi severim. Çoğul şeylerde <b>μου αρέσουν</b>.",
    ],
    words: [["θέλω", "istiyorum"], ["το τυρί", "peynir"], ["το κρέας", "et"], ["το ψάρι", "balık"], ["η σαλάτα", "salata"], ["το φρούτο", "meyve"], ["το μήλο", "elma"], ["το γάλα", "süt"], ["το αυγό", "yumurta"]],
    lines: [["Μου αρέσει πολύ το ψάρι.", "Balığı çok severim."], ["Θέλω ψωμί και τυρί.", "Ekmek ve peynir istiyorum."], ["Δεν μου αρέσει το γάλα.", "Sütü sevmem."]],
  },
  {
    id: "kafe", bolum: "Günlük hayat", title: "Kafede ve lokantada",
    intro: [
      "Kibar istek için <b>Θα ήθελα…</b> (isterdim) kullanın.",
      "Belirtme hâlinde -ος, -ας, -ης biten eril isimler sondaki <b>s</b>'yi atar: ο καφές → <b>έναν καφέ</b>.",
      "Hesap istemek için: <b>Τον λογαριασμό, παρακαλώ.</b>",
    ],
    words: [["ο καφές", "kahve"], ["το τσάι", "çay"], ["η ζάχαρη", "şeker"], ["ο λογαριασμός", "hesap"], ["ο κατάλογος", "menü, liste"], ["το εστιατόριο", "lokanta"], ["η μπίρα", "bira"], ["χωρίς", "-siz, olmadan"], ["με", "ile"]],
    lines: [["Θα ήθελα έναν καφέ, παρακαλώ.", "Bir kahve rica ediyorum."], ["Έναν καφέ χωρίς ζάχαρη.", "Şekersiz bir kahve."], ["Τον λογαριασμό, παρακαλώ.", "Hesap, lütfen."]],
  },
  {
    id: "fiiller", bolum: "Günlük hayat", title: "Günlük fiiller",
    intro: [
      "Düzenli fiiller έχω gibi çekilir: <b>δουλεύω, δουλεύεις, δουλεύει</b>…",
      "Vurgusu sonda olanlar biraz farklıdır: <b>μιλάω, μιλάς, μιλάει, μιλάμε, μιλάτε, μιλάνε</b>.",
      "Yunancada mastar yoktur; sözlükte fiil “ben” biçimiyle durur.",
    ],
    words: [["δουλεύω", "çalışıyorum (iş)"], ["διαβάζω", "okuyorum"], ["γράφω", "yazıyorum"], ["μιλάω", "konuşuyorum"], ["μένω", "oturuyorum, kalıyorum"], ["πηγαίνω", "gidiyorum"], ["τρώω", "yiyorum"], ["πίνω", "içiyorum"], ["μαθαίνω", "öğreniyorum"]],
    lines: [["Μαθαίνω ελληνικά.", "Yunanca öğreniyorum."], ["Μιλάω λίγο ελληνικά.", "Biraz Yunanca konuşuyorum."], ["Πού μένεις;", "Nerede oturuyorsun?"], ["Διαβάζω ένα βιβλίο κάθε μέρα.", "Her gün kitap okuyorum."]],
  },
  {
    id: "zaman", bolum: "Günlük hayat", title: "Günler ve saat",
    intro: [
      "Günler büyük harfle yazılır ve belirtme hâliyle söylenir: <b>τη Δευτέρα</b> = pazartesi günü.",
      "Saat: <b>Τι ώρα είναι;</b> <b>Είναι τρεις.</b> Buçuk <b>και μισή</b>, geçe <b>και</b>, kala <b>παρά</b>: τρεις και δέκα, τρεις παρά δέκα.",
      "“Saat …-de” için <b>στις</b>: στις πέντε. Yalnız birde <b>στη μία</b>.",
    ],
    words: [["η Δευτέρα", "pazartesi"], ["η Τρίτη", "salı"], ["η Τετάρτη", "çarşamba"], ["η Πέμπτη", "perşembe"], ["η Παρασκευή", "cuma"], ["το Σάββατο", "cumartesi"], ["η Κυριακή", "pazar günü"], ["σήμερα", "bugün"], ["αύριο", "yarın"]],
    lines: [["Τι ώρα είναι;", "Saat kaç?"], ["Είναι πέντε και μισή.", "Saat beş buçuk."], ["Τη Δευτέρα δουλεύω.", "Pazartesi günü çalışıyorum."]],
  },
  {
    id: "yon", bolum: "Dışarıda", title: "Yer ve yön",
    intro: [
      "<b>σε</b> (-de, -e) artikelle birleşir: σε + το = <b>στο</b>, σε + την = <b>στη(ν)</b>, σε + τον = <b>στον</b>.",
      "Aynı sözcük hem yeri hem yönü anlatır: <b>είμαι στο σπίτι</b> evdeyim, <b>πηγαίνω στο σπίτι</b> eve gidiyorum.",
    ],
    words: [["δεξιά", "sağa, sağda"], ["αριστερά", "sola, solda"], ["ευθεία", "düz"], ["κοντά", "yakın"], ["μακριά", "uzak"], ["εδώ", "burada"], ["εκεί", "orada"], ["ο σταθμός", "istasyon"], ["το νοσοκομείο", "hastane"], ["η στάση", "durak"]],
    lines: [["Πού είναι ο σταθμός;", "İstasyon nerede?"], ["Πηγαίνετε ευθεία και μετά δεξιά.", "Düz gidin, sonra sağa."], ["Η στάση είναι κοντά στο νοσοκομείο.", "Durak hastaneye yakın."]],
  },
  {
    id: "sifat", bolum: "Dışarıda", title: "Renkler ve sıfatlar",
    intro: [
      "Sıfat ismin cinsine uyar: <b>καλός</b> φίλος, <b>καλή</b> μέρα, <b>καλό</b> παιδί.",
      "Kalıp çoğunlukla <b>-ος, -η, -ο</b>; ünlüden sonra <b>-ος, -α, -ο</b> olur: ωραίος, ωραία, ωραίο.",
      "Aşağıdaki sıfatlar nötr biçimdedir.",
    ],
    words: [["άσπρο", "beyaz"], ["μαύρο", "siyah"], ["κόκκινο", "kırmızı"], ["πράσινο", "yeşil"], ["κίτρινο", "sarı"], ["μπλε", "mavi"], ["ωραίο", "güzel"], ["ακριβό", "pahalı"], ["φτηνό", "ucuz"]],
    lines: [["Το σπίτι είναι μικρό αλλά ωραίο.", "Ev küçük ama güzel."], ["Έχω ένα κόκκινο αυτοκίνητο.", "Kırmızı bir arabam var."], ["Η θάλασσα είναι μπλε.", "Deniz mavi."]],
  },
  {
    id: "alisveris", bolum: "Dışarıda", title: "Alışveriş",
    intro: [
      "Fiyat sormak: <b>Πόσο κάνει;</b> Birden çok şey için: <b>Πόσο κάνουν;</b>",
      "“Yapabilir miyim, var mı?” sorularında <b>μπορώ να…</b> ve <b>έχετε…;</b> çok iş görür. <b>να</b>'dan sonra çekimli fiil gelir: <b>Μπορώ να δω;</b> Bakabilir miyim?",
    ],
    words: [["πόσο", "ne kadar"], ["το κατάστημα", "mağaza"], ["η αγορά", "çarşı, pazar"], ["τα λεφτά", "para"], ["η κάρτα", "kart"], ["το πουκάμισο", "gömlek"], ["τα παπούτσια", "ayakkabı"], ["αγοράζω", "satın alıyorum"], ["μπορώ", "yapabilirim"]],
    lines: [["Πόσο κάνει αυτό;", "Bu ne kadar?"], ["Μπορώ να πληρώσω με κάρτα;", "Kartla ödeyebilir miyim?"], ["Αυτά τα παπούτσια είναι ακριβά.", "Bu ayakkabılar pahalı."]],
  },
  {
    id: "gecmis", bolum: "Zamanlar", title: "Geçmiş: dün ne yaptın?",
    intro: [
      "Bitmiş bir iş için fiilin kökü değişir ve <b>-α, -ες, -ε, -αμε, -ατε, -αν</b> ekleri gelir: διαβάζω → <b>διάβασα</b> okudum.",
      "Vurgu geriye, sondan üçüncü heceye kaçar. Kısa fiillerin başına bu yüzden <b>ε-</b> eklenir: γράφω → <b>έγραψα</b>.",
      "Sık kullanılanlar düzensizdir: πηγαίνω → <b>πήγα</b>, τρώω → <b>έφαγα</b>, πίνω → <b>ήπια</b>, βλέπω → <b>είδα</b>. “İdim” ise <b>ήμουν</b>.",
    ],
    words: [["χτες", "dün"], ["πήγα", "gittim"], ["έφαγα", "yedim"], ["ήπια", "içtim"], ["είδα", "gördüm"], ["διάβασα", "okudum"], ["έγραψα", "yazdım"], ["ήμουν", "idim"], ["μίλησα", "konuştum"]],
    lines: [["Χτες πήγα στη θάλασσα.", "Dün denize gittim."], ["Τι έφαγες σήμερα;", "Bugün ne yedin?"], ["Χτες ήμουν στο σπίτι.", "Dün evdeydim."], ["Είδα μια ωραία ταινία.", "Güzel bir film izledim."]],
  },
  {
    id: "gelecek", bolum: "Zamanlar", title: "Gelecek: θα",
    intro: [
      "Gelecek zaman <b>θα</b> + fiil ile kurulur. Tek seferlik işte geçmişteki kök kullanılır: διάβασα → <b>θα διαβάσω</b> okuyacağım.",
      "Sık kullanılanlar: <b>θα πάω</b> gideceğim, <b>θα φάω</b> yiyeceğim, <b>θα πιω</b> içeceğim, <b>θα δω</b> göreceğim, <b>θα είμαι</b> olacağım.",
      "Olumsuz: <b>δεν θα πάω</b> gitmeyeceğim.",
    ],
    words: [["θα πάω", "gideceğim"], ["θα φάω", "yiyeceğim"], ["θα δω", "göreceğim"], ["θα διαβάσω", "okuyacağım"], ["θα είμαι", "olacağım"], ["μεθαύριο", "öbür gün"], ["η εβδομάδα", "hafta"], ["το ταξίδι", "yolculuk"], ["μαζί", "birlikte"]],
    lines: [["Αύριο θα πάω στην Αθήνα.", "Yarın Atina'ya gideceğim."], ["Τι θα φάμε το βράδυ;", "Akşam ne yiyeceğiz?"], ["Δεν θα δουλέψω την Κυριακή.", "Pazar günü çalışmayacağım."], ["Θα πάμε μαζί.", "Birlikte gideceğiz."]],
  },
];
