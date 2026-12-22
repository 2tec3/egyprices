/* اسعار مصر — قسم «اسعار المواصلات»
   صفحة واحدة: اختيار المحافظة، وقائمة الخطوط بأجرتها ومصدر كل رقم وتاريخه. */
window.EGY_TRANSPORT_UI = (function () {
  "use strict";

  var D = window.EGY_TRANSPORT || { meta: {}, governorates: [], routes: [] };
  var MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو",
    "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
  var state = { gov: "alexandria", q: "", place: "", type: "all", view: "routes" };

  var TYPES = [
    { id: "service", name: "سرفيس داخلي" },
    { id: "bus", name: "أتوبيس نقل عام" },
    { id: "taxi", name: "تاكسي" },
    { id: "inter", name: "خطوط بين المحافظات" }
  ];

  var MODE_NAMES = { microbus: "ميكروباص / سرفيس", taxi: "تاكسي (أجرة ثابتة)",
    tuktuk: "توك توك", tanya: "تناية (٧ راكب)", bus: "أتوبيس", tram: "ترام", metro: "مترو" };
  var MODE_ORDER = ["microbus", "taxi", "tuktuk", "tanya", "bus", "tram"];

  /* الأسعار السوقية المعتمدة من البلاغات — بتتقرأ علنًا من غير أي بيانات عن اللي بلّغ. */
  var live = {};
  var liveTried = false;

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function fmtDate(iso) {
    var p = String(iso || "").slice(0, 10).split("-");
    if (p.length === 2 && MONTHS[Number(p[1]) - 1]) return MONTHS[Number(p[1]) - 1] + " " + p[0];
    if (p.length < 3) return iso || "";
    var d = Number(p[2]), m = Number(p[1]), y = p[0];
    if (!d || !m) return iso || "";
    return d + " " + (MONTHS[m - 1] || "") + " " + y;
  }

  /* تاريخ سريان التعريفة: مربوط بآخر تغيير فعلي في أسعار المحروقات في قاعدة البيانات
     (مش نص ثابت في الكود) — أي تغيير جديد في البنزين/السولار بيحرّك التاريخ معاه. */
  var FUEL_IDS = ["petrol-80", "petrol-92", "petrol-95", "diesel"];
  var fuelDate = "";
  var fuelLoading = false;

  function fuelLineHtml() {
    if (fuelDate) {
      return '<span class="tr-fuel-badge">مرتبطة بالمحروقات</span>' +
        "التعريفة دي سارية من <b>" + esc(fmtDate(fuelDate)) + "</b> — تاريخ آخر تغيير في أسعار البنزين والسولار. " +
        "أي تغيير جديد في المحروقات بيتحدّث معاه أوتوماتيك.";
    }
    return '<span class="tr-fuel-badge">مرتبطة بالمحروقات</span>' +
      "التعريفة بتتغير مع تغيير أسعار البنزين والسولار.";
  }

  function paintFuelLine() {
    var el = document.getElementById("tr-fuel-line");
    if (el) el.innerHTML = fuelLineHtml();
  }

  function loadFuelDate() {
    if (fuelDate || fuelLoading) { paintFuelLine(); return; }
    var store = window.EGY_STORE;
    var read = store && (store.pricesShared || store.loadPrices);
    if (!read) return;
    fuelLoading = true;
    read.call(store).then(function (rows) {
      var best = "";
      (rows || []).forEach(function (r) {
        if (FUEL_IDS.indexOf(r.id) < 0) return;
        var d = String(r.sourceDate || "").slice(0, 10);
        if (/^\d{4}-\d{2}-\d{2}$/.test(d) && d > best) best = d;
      });
      fuelDate = best;
    }).catch(function () {}).then(function () {
      fuelLoading = false;
      paintFuelLine();
    });
  }

  function sourcePeriod() {
    var when = new Date();
    var parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(when);
    var p = {};
    parts.forEach(function (x) { p[x.type] = x.value; });
    return "من " + fmtDate("2026-12-01") + " لـ " + fmtDate(p.year + "-" + p.month + "-" + p.day);
  }

  function money(n) {
    var v = Math.round(Number(n) * 100) / 100;
    return (v % 1 === 0) ? String(v) : v.toFixed(2);
  }

  /* كل محافظة ليها تعريفتها وجهتها وملاحظاتها. لو مفيش مدخل خاص بيها، نرجع للميتا العامة. */
  function govMeta() {
    var m = D.meta || {};
    var g = (m.byGov && m.byGov[state.gov]) || {};
    return {
      checkedAt: g.checkedAt || m.checkedAt || "",
      tariffDate: g.tariffDate || m.tariffDate || "",
      authority: g.authority || m.authority || "",
      note: g.note || m.note || "",
      gaps: g.gaps || m.gaps || [],
      typeNotes: g.typeNotes || m.typeNotes || {},
      modesNote: m.modesNote || "",
      pointsFooter: g.pointsFooter || ""
    };
  }

  function routesFor(gov) {
    return (D.routes || []).filter(function (r) { return r.gov === gov; });
  }

  /* تطبيع عربي: نشيل التشكيل والتطويل، ونوحّد الهمزات والألف والياء والتاء المربوطة
     عشان «اهناسيا» تلاقي «إهناسيا» و«منشية» تلاقي «منشأة». */
  function normAr(x) {
    return String(x == null ? "" : x)
      .replace(/[\u064B-\u0652\u0670\u0640]/g, "")
      .replace(/[\u0623\u0625\u0622\u0671]/g, "\u0627")
      .replace(/\u0649/g, "\u064A")
      .replace(/\u0629/g, "\u0647")
      .replace(/\u0624/g, "\u0648")
      .replace(/\u0626/g, "\u064A")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();
  }

  /* البحث النصي على أطراف الخط وعنوانه بس — مش على اسم المصدر أو نوع الخدمة،
     عشان «الإسكندرية» ما تمسكش 155 خط كل واحد فيهم مكتوب فيه اسم المحافظة. */
  function matches(r, q) {
    var nq = normAr(q);
    if (!nq) return true;
    var hay = normAr([r.from, r.to, r.label].join(" "));
    return hay.indexOf(nq) > -1;
  }

  /* المكان المختار من الشرائح: مطابقة تامة على طرف الخط، مش بحث نصي */
  function placeMatch(r) {
    if (!state.place) return true;
    var np = normAr(state.place);
    return normAr(r.from) === np || normAr(r.to) === np;
  }

  /* الأماكن اللي بتظهر في خطوط المحافظة نفسها — الأكثر تكرارًا الأول.
     العدّاد = عدد الخطوط اللي الفلتر هيعرضها فعلًا (كل خط مرة واحدة)،
     مش عدد مرات ظهور الاسم في الأطراف — عشان الشيب ما يوعدش برقم مش هيتعرض. */
  function placesFor(gov) {
    var seen = {}, order = [];
    /* نفس فلتر القائمة بالظبط (النوع + البحث) من غير فلتر المكان نفسه —
       فالعدّاد على الشيب = عدد الخطوط اللي هتظهر لما تدوس عليه، في أي حالة. */
    var rs = routesFor(gov).filter(function (r) {
      return (state.type === "all" || r.type === state.type) && matches(r, state.q);
    });
    rs.forEach(function (r) {
      [r.from, r.to].forEach(function (n) {
        var t = String(n == null ? "" : n).trim();
        if (!t) return;
        var k = normAr(t);
        if (!seen[k]) { seen[k] = { name: t, n: 0 }; order.push(k); }
      });
    });
    order.forEach(function (k) {
      var p = seen[k], np = normAr(p.name);
      p.n = rs.filter(function (r) { return normAr(r.from) === np || normAr(r.to) === np; }).length;
    });
    return order.map(function (k) { return seen[k]; })
      .sort(function (a, b) { return b.n - a.n || a.name.localeCompare(b.name, "ar"); });
  }

  var PLACEHOLDER = {
    alexandria: "اكتب منطقة: الورديان، المنشية، سموحة…",
    cairo: "اكتب منطقة: رمسيس، حلوان، المقطم…",
    benisuef: "اكتب منطقة: إهناسيا، ببا، الفشن…",
    fayoum: "اكتب منطقة: سنورس، إطسا، طامية…",
    minya: "اكتب منطقة: ملوي، بني مزار، سمالوط…",
    assiut: "اكتب منطقة: ديروط، أبو تيج، القوصية…",
    sohag: "اكتب منطقة: طهطا، جرجا، المنشاة…",
    qena: "اكتب منطقة: نجع حمادي، قفط، دشنا…",
    luxor: "اكتب منطقة: إسنا، أرمنت، الطود…",
    beheira: "اكتب منطقة: دمنهور، كفر الدوار، إيتاي البارود…",
    kafrelsheikh: "اكتب منطقة: كفر الشيخ، دسوق، فوه…",
    damietta: "اكتب منطقة: دمياط، رأس البر، كفر سعد…",
    portsaid: "اكتب منطقة: بورسعيد، بورفؤاد، داخل محافظة بورسعيد…",
    ismailia: "اكتب منطقة: الإسماعيلية، فايد، الفردوس…",
    suez: "اكتب منطقة: السويس، الأربعين، فيصل…",
    aswan: "اكتب منطقة: أسوان، كوم أمبو، إدفو…",
    redsea: "اكتب منطقة: الغردقة، سفاجا، القصير…",
    newvalley: "اكتب منطقة: الخارجة، الداخلة، الفرافرة…",
    matrouh: "اكتب منطقة: الحمام، مدينة مرسى مطروح، إسكندرية…",
    northsinai: "اكتب منطقة: العريش، بئر العبد، الشيخ زويد…",
    southsinai: "اكتب منطقة: شرم الشيخ، دهب، ميناء نويبع…",
    giza: "اكتب منطقة: المنيب، بولاق الدكرور، 6 أكتوبر…",
    qalyubia: "اكتب منطقة: بنها، شبين القناطر، طوخ…",
    sharqia: "اكتب منطقة: بلبيس، منيا القمح، الحسينية…",
    dakahlia: "اكتب منطقة: المنصورة، ميت غمر، طلخا…",
    gharbia: "اكتب منطقة: طنطا، المحلة الكبرى، زفتى…",
    menoufia: "اكتب منطقة: أشمون، منوف، قويسنا…"
  };

  /* كل وسيلة على الخط ليها أجرتها ومصدرها وتاريخها. */
  function marketFare(mode, x) {
    return {
      mode: mode,
      modeName: MODE_NAMES[mode] || mode,
      fare: Number(x.fare),
      unit: "جنيه",
      badge: "market",
      sourceName: "بلاغ مستخدم",
      sourceUrl: "",
      sourceDate: x.checked_on,
      checkedAt: x.checked_on,
      note: "مبني على " + (Number(x.report_count) || 1) + " بلاغ معتمد"
    };
  }

  function faresOf(r) {
    var fs = (r.fares || []).map(function (f) {
      var x = live[r.id + "|" + f.mode];
      return (x && f.badge === "market") ? marketFare(f.mode, x) : f;
    });
    var have = {};
    fs.forEach(function (f) { have[f.mode + "|" + f.badge] = true; });
    Object.keys(live).forEach(function (k) {
      var i = k.indexOf("|");
      if (i < 0 || k.slice(0, i) !== r.id) return;
      var mode = k.slice(i + 1);
      if (have[mode + "|market"]) return;
      fs.push(marketFare(mode, live[k]));
    });
    fs.sort(function (a, b) { return Number(a.fare) - Number(b.fare); });
    return fs;
  }

  function rangeHtml(fs) {
    if (!fs.length) return "—";
    var lo = Number(fs[0].fare), hi = Number(fs[fs.length - 1].fare);
    if (lo === hi) return "<b>" + money(lo) + "</b>";
    return '<span class="tr-range-word">من</span><b>' + money(lo) + '</b><span class="tr-range-word">لـ</span><b>' + money(hi) + "</b>";
  }

  function badgeOf(f) {
    return f.badge === "official"
      ? '<span class="badge badge-official">رسمي</span>'
      : '<span class="badge badge-market">سوقي</span>';
  }

  function modeLine(f, multi) {
    var src = f.sourceUrl
      ? '<a href="' + esc(f.sourceUrl) + '" target="_blank" rel="noopener">' + esc(shortName(f.sourceName)) + " ↗</a>"
      : '<span class="tr-src-plain">' + esc(f.sourceName) + "</span>";
    return '<li class="tr-mode">' +
      '<div class="tr-mode-head">' +
      '<span class="tr-mode-name">' + esc(f.modeName || f.mode || "") + "</span>" +
      (multi ? '<b class="tr-mode-fare" data-num-anim>' + money(f.fare) + '</b><span class="tr-mode-unit">جنيه</span>' : "") +
      badgeOf(f) +
      "</div>" +
      '<div class="tr-mode-src' + (f.sourceDateNote || f.extraSources ? " tr-dated-src" : "") + '">' + src +
      '<span class="tr-dates">' + (f.sourceDateNote ? "فترة العرض: " + sourcePeriod() : fmtDate(f.sourceDate)) + " · تحقق " + fmtDate(f.checkedAt) + "</span></div>" +
      (f.sourceDateNote ? '<p class="tr-date-expl">' + (f.sourceDecisionUrl
        ? '<a href="' + esc(f.sourceDecisionUrl) + '" target="_blank" rel="noopener">' + esc(f.sourceDateNote) + ' ↗</a>'
        : esc(f.sourceDateNote)) + '</p>' : '') +
      (f.extraSources ? '<div class="tr-mode-src tr-dated-src">' + f.extraSources.map(function (src) {
        if (!/^https:\/\//.test(src.url)) return '';
        return '<a href="' + esc(src.url) + '" target="_blank" rel="noopener">' + esc(src.name) + ' ↗</a>';
      }).join('') + '</div>' : '') +
      (f.note ? '<div class="tr-mode-note">' + esc(f.note) + "</div>" : "") +
      "</li>";
  }

  function reportRegion(gov, id) {
    return gov === "alexandria" || gov === "cairo" || gov === "giza" ||
      (/^point-/.test(id || "") && !!(D.points && D.points[gov]));
  }

  function reportSlot(id, low, high) {
    var a = Number(low), b = Number(high);
    if (!id || !isFinite(a) || !isFinite(b) || a <= 0 || b < a) return "";
    return '<span class="tr-rider-report" hidden data-report-id="' + esc(id) + '" data-low="' + a + '" data-high="' + b + '"></span>';
  }

  var overlayIO = null, overlayVisible = new Set(), overlayTimer = null, overlaySoon = null;
  var overlayBusy = false, overlayAgain = false, overlayBound = false;
  var overlayKey = "", overlayKeyAt = 0, overlayForce = false;
  function overlayActive() { return !document.hidden && /^#\/transport(?:\?|$)/.test(location.hash); }

  function reportSummary(node, values) {
    var a = Number(node.getAttribute('data-low')), b = Number(node.getAttribute('data-high'));
    var n = 0;
    var lo = a, hi = b;
    (values || []).forEach(function (value) {
      var x = Number(value);
      /* بلاغ بنفس السعر المعروض أصلًا (بلاغ اتعمد وبقى هو سعر الصف) مش «معلّق» */
      if (!isFinite(x) || x < a / 2 || x > b * 3 || x > 200 || x === a) return;
      n++; lo = Math.min(lo, x); hi = Math.max(hi, x);
    });
    if (!n) { node.hidden = true; node.textContent = ''; return; }
    /* بلاغ لسه ما اتعمدش: بنقول إن فيه بلاغ مستني المراجعة، من غير رقم —
       الرقم بيظهر للزوار بعد اعتماد المشرف بس (ساعتها بقى سعر الصف نفسه). */
    var text = n === 1 ? 'فيه بلاغ مستني المراجعة'
      : (n === 2 ? 'فيه بلاغين مستنيين المراجعة'
                 : 'فيه ' + n + ' بلاغات مستنية المراجعة');
    if (node.getAttribute('data-rendered-report') !== text || node.hidden) {
      node.innerHTML = '<span class="rep-pending">' + esc(text) + '</span>';
      node.setAttribute('data-rendered-report', text);
    }
    node.hidden = false;
  }

  function queueOverlay(force) {
    if (!overlayActive()) return;
    if (force) overlayForce = true;
    clearTimeout(overlaySoon);
    overlaySoon = setTimeout(refreshReportOverlay, 120);
  }

  function refreshReportOverlay() {
    if (!overlayActive()) return;
    if (overlayBusy) { overlayAgain = true; return; }
    var store = window.EGY_STORE;
    if (!store || !store.configured() || !store.publicTransportReports) return;
    var nodes = Array.from(overlayVisible).filter(function (el) { return el.isConnected; });
    var ids = Array.from(new Set(nodes.map(function (n) { return n.getAttribute('data-report-id'); })));
    if (!ids.length) return;
    /* نفس الصفوف اتسأل عنها دلوقتي حالًا (الرسمة بتحصل أكتر من مرة) — مفيش داعي لطلب تاني */
    var key = ids.slice().sort().join(",");
    if (!overlayForce && key === overlayKey && Date.now() - overlayKeyAt < 2500) return;
    overlayForce = false;
    overlayKey = key;
    overlayKeyAt = Date.now();
    overlayBusy = true;
    var requests = [];
    for (var i = 0; i < ids.length; i += 80) requests.push(store.publicTransportReports(ids.slice(i, i + 80)));
    Promise.all(requests).then(function (groups) {
      var byId = Object.create(null);
      groups.forEach(function (group) {
        (Array.isArray(group) ? group : []).forEach(function (r) {
          if (!Array.isArray(r) || typeof r[0] !== 'string') return;
          (byId[r[0]] || (byId[r[0]] = [])).push(r[1]);
        });
      });
      nodes.forEach(function (n) { if (overlayActive() && n.isConnected) reportSummary(n, byId[n.getAttribute('data-report-id')]); });
    }, function () {
      nodes.forEach(function (n) { if (n.isConnected) reportSummary(n, []); });
    }).then(function () {
      overlayBusy = false;
      if (overlayAgain) { overlayAgain = false; queueOverlay(); }
    });
  }

  function watchReportSlots(host) {
    overlayVisible.clear();
    if (overlayIO) overlayIO.disconnect();
    if (overlayTimer) clearInterval(overlayTimer);
    var slots = host.querySelectorAll('.tr-rider-report');
    if (!slots.length) return;
    if (typeof IntersectionObserver === 'function') {
      overlayIO = new IntersectionObserver(function (entries) {
        var changed = false;
        entries.forEach(function (e) {
          var node = e.target.querySelector('.tr-rider-report');
          if (!node || !node.isConnected) return;
          if (e.isIntersecting && !overlayVisible.has(node)) { overlayVisible.add(node); changed = true; }
          if (!e.isIntersecting) overlayVisible.delete(node);
        });
        if (changed) queueOverlay();
      }, { rootMargin: '550px 0px' });
      Array.prototype.forEach.call(slots, function (n) { overlayIO.observe(n.closest('.tr-row, .point-card')); });
    } else Array.prototype.forEach.call(slots, function (n) { overlayVisible.add(n); });
    if (!overlayBound) {
      overlayBound = true;
      document.addEventListener('visibilitychange', function () { queueOverlay(true); });
      window.addEventListener('online', function () { queueOverlay(true); });
      window.addEventListener('hashchange', function () {
        if (!/^#\/transport(?:\?|$)/.test(location.hash)) {
          clearInterval(overlayTimer);
          if (overlayIO) overlayIO.disconnect();
          overlayVisible.clear();
        }
      });
    }
    overlayTimer = setInterval(refreshReportOverlay, 12000);
    queueOverlay();
  }

  function reportHtml(r, fs, label) {
    var modes = [];
    fs.forEach(function (f) { if (modes.indexOf(f.mode) < 0) modes.push(f.mode); });
    MODE_ORDER.forEach(function (m) { if (modes.indexOf(m) < 0) modes.push(m); });
    var first = fs[0] ? fs[0].mode : "microbus";
    var opts = modes.map(function (m) {
      return '<option value="' + esc(m) + '"' + (m === first ? " selected" : "") + ">" +
        esc(MODE_NAMES[m] || m) + "</option>";
    }).join("");
    return '<div class="tr-report">' +
      '<button type="button" class="tr-report-open">' +
      '<span class="tr-report-q">' + esc(label || "دفعت كام؟") + '</span>' +
      '<span class="tr-report-cta">اضغط هنا</span></button>' +
      '<div class="tr-report-bd" data-tr-close hidden></div>' +
      '<form class="tr-report-form" hidden novalidate data-track="' + (reportRegion(r.gov, r.id) ? 'yes' : 'no') + '" data-route="' + esc(r.id) +
      '" data-from="' + esc(r.from || "") + '" data-to="' + esc(r.to || r.label || "") + '">' +
      '<div class="tr-report-fields">' +
      '<label class="tr-report-fare">الأجرة <span class="tr-report-unit">جنيه</span>' +
      '<input name="fare" type="number" inputmode="decimal" step="0.25" min="1" max="500" required></label>' +
      '<label class="tr-report-mode">الوسيلة<select name="mode">' + opts + "</select></label>" +
      "</div>" +
      '<label class="tr-report-note"><span class="tr-report-note-l">اكتب ملاحظتك بكلامك <span class="tr-report-opt">(اختياري)</span></span>' +
      '<textarea name="comment" rows="2" maxlength="200" placeholder="مثال: دفعت 10 جنيه للسواق النهاردة الصبح ومفيش وصل"></textarea></label>' +
      '<input class="tr-report-hp" name="website" type="text" tabindex="-1" autocomplete="off" aria-hidden="true">' +
      '<div class="tr-report-actions">' +
      '<button type="submit" class="btn btn-primary tr-report-send">ابعت البلاغ</button>' +
      '<button type="button" class="tr-report-cancel">إلغاء</button>' +
      "</div>" +
      '<p class="tr-report-msg" role="status" aria-live="polite"></p>' +
      "</form></div>";
  }

  /* نجمة المفضلة: نفس لغة نجمة الأسعار، بمعرّف مسبوق بـ t: عشان مفيش تصادم */
  /* نجمة المفضلة: تفويض على مستوى الصفحة مرة واحدة بس، مش على عنصر بيتعاد رسمه */
  /* النجمة بيتصرف فيها معالج واحد بس في app.js (المستند كله).
     كان هنا معالج تاني على المستند، والاتنين كانوا بيشتغلوا في نفس الضغطة:
     واحد يحفظ وواحد يشيل — فبقت النجمة تترعش وما بتثبتش. */
  function wireStarOnce() {
    window.__egyTrStarWired = true;
  }

  function starFor(r) {
    var id = "t:" + r.id;
    if (window.EGY_FAVS) return window.EGY_FAVS.star(id);
    return "";
  }

  function rowHtml(r) {
    var fs = faresOf(r);
    var multi = fs.length > 1;
    var pair = r.label
      ? '<span class="tr-pair-label">' + esc(r.label) + "</span>"
      : '<span class="tr-from">' + esc(r.from) + '</span><span class="tr-arrow" aria-hidden="true">←</span><span class="tr-to">' + esc(r.to) + "</span>";
    return '<li class="tr-row' + (multi ? " is-multi" : "") + '" data-route="' + esc(r.id) + '">' +
      '<div class="tr-route">' + pair + "</div>" +
      '<div class="tr-fare" data-num-anim>' + rangeHtml(fs) + "<span>جنيه</span></div>" +
      (reportRegion(r.gov) && fs.length ? reportSlot(r.id, fs[0].fare, fs[fs.length - 1].fare) : '') +
      '<ul class="tr-modes">' + fs.map(function (f) { return modeLine(f, multi); }).join("") + "</ul>" +
      '<div class="tr-foot">' +
      reportHtml(r, fs) +
      starFor(r) +
      "</div></li>";
  }

  function shortName(n) {
    var s = String(n || "");
    var i = s.indexOf("—");
    return i > -1 ? s.slice(0, i).trim() : s;
  }

  function placesHtml() {
    var all = placesFor(state.gov);
    /* الشيبس للأماكن المتكررة بس (المراكز والمدن)، مش كل قرية مرة واحدة */
    var ps = all.filter(function (p) { return p.n >= 2; }).slice(0, 10);
    if (ps.length < 2) ps = all.slice(0, 6);
    if (ps.length < 2) return "";
    var np = normAr(state.place);
    var chips = ps.map(function (p) {
      var on = !!np && normAr(p.name) === np;
      return '<button type="button" class="tr-place' + (on ? " is-on" : "") + '" data-place="' + esc(p.name) +
        '" aria-pressed="' + (on ? "true" : "false") + '">' +
        esc(p.name) + '<span class="n">' + p.n + "</span></button>";
    }).join("");
    return '<div class="tr-places" role="group" aria-label="الأماكن">' +
      '<span class="tr-places-lbl">الأماكن</span>' + chips + "</div>";
  }

  function listHtml() {
    var all = routesFor(state.gov);
    var items = all.filter(function (r) {
      return (state.type === "all" || r.type === state.type) && placeMatch(r) && matches(r, state.q);
    });
    var head = '<p class="tr-count">بيعرض <b>' + items.length + "</b> من " + all.length + " خط" +
      (state.place ? ' · المكان: <b>' + esc(state.place) + "</b>" : "") + "</p>";
    if (!items.length) {
      var hasQ = !!normAr(state.q);
      return head + '<div class="card tr-empty"><b>' +
        (state.place && hasQ ? "مفيش خط في «" + esc(state.place) + "» فيه «" + esc(state.q) + "»"
          : state.place ? "مفيش خطوط للمكان ده" : "مفيش خط بالاسم ده") + "</b><span>" +
        (state.place ? "شيل فلتر المكان أو جرّب مكان تاني." : "جرّب اسم منطقة تانية، أو شيل الفلتر.") +
        "</span></div>";
    }
    var out = "";
    TYPES.forEach(function (t) {
      var group = items.filter(function (r) { return r.type === t.id; });
      if (!group.length) return;
      out += '<h2 class="tr-group">' + esc(t.name) + '<span class="n">' + group.length + " خط</span></h2>";
      var tn = (govMeta().typeNotes || {})[t.id] || "";
      if (tn) out += '<p class="tr-group-note">' + esc(tn) + "</p>";
      out += '<ul class="tr-list">' + group.map(rowHtml).join("") + "</ul>";
    });
    return head + out;
  }

  var root = null;

  /* فتح صفحة المواصلات على خط محفوظ: نغيّر المحافظة لو لازم، نمسح الفلاتر، نرسم، وننزل عليه */
  function focusRoute(id) {
    var all = D.routes || [];
    var r = null;
    for (var i = 0; i < all.length; i++) { if (all[i].id === id) { r = all[i]; break; } }
    if (!r || !root) return false;
    if (state.view !== "routes" || state.gov !== r.gov || state.q || state.type !== "all") {
      state.view = "routes";
      state.gov = r.gov;
      state.q = "";
      state.type = "all";
      writeTransportLocation();
      render(root);
    }
    var el = root.querySelector('li[data-route="' + id + '"]');
    if (!el) return false;
    if (el.scrollIntoView) el.scrollIntoView({ block: "center" });
    el.classList.add("is-flash");
    setTimeout(function () { el.classList.remove("is-flash"); }, 1800);
    return true;
  }

  function viewButtons() {
    return '<div class="tr-views" role="group" aria-label="عرض أسعار المواصلات">' +
      '<button type="button" data-tr-view="routes" aria-pressed="' + (state.view === "routes") + '">الخطوط</button>' +
      '<button type="button" data-tr-view="points" aria-pressed="' + (state.view === "points") + '">بين المناطق</button>' +
      '<button type="button" data-tr-view="lines" aria-pressed="' + (state.view === "lines") + '">خطوط الأتوبيس</button></div>';
  }

  function sourceLabel(url) {
    var labels = { "anzelfein.com": "أنزل فين", "www.sba7egypt.com": "صباح مصر · صورة الجدول",
      "ezayarooh.com": "إزاي أروح", "www.youm7.com": "اليوم السابع", "shbabbek.com": "شبابيك",
      "www.cairo.gov.eg": "محافظة القاهرة", "www.mobilitycairo.com": "مشغّل الخط التالت",
      "www.almasryalyoum.com": "المصري اليوم", "mwaslaa.com": "مواصلة", "gem.eg": "المتحف المصري الكبير",
      "akhbarelyom.com": "أخبار اليوم", "images.akhbarelyom.com": "أخبار اليوم · صورة الجدول",
      "egmaps.com": "خرائط مصر", "almalnews.com": "المال", "www.elbalad.news": "صدى البلد",
      "cairometro.gov.eg": "مترو القاهرة", "maps.apple.com": "خرائط Apple", "banha.net": "بنها نت",
      "img.youm7.com": "اليوم السابع · صورة الجدول", "sharkia.gov.eg": "محافظة الشرقية",
      "www.cairo24.com": "القاهرة 24", "www.vetogate.com": "فيتو", "cdn.vetogate.com": "فيتو · صورة الجدول",
      "www.cairomubasher.com": "القاهرة مباشر", "www.alwafd.news": "الوفد", "www.elwatannews.com": "الوطن",
      "alqararalmasry.com": "القرار المصري", "www.gomhuriaonline.com": "الجمهورية",
      "cdn.gomhuriaonline.com": "الجمهورية · صورة الجدول", "www.egypttelegraph.com": "تليجراف مصر" };
    var h = /^https?:\/\/([^/]+)/.exec(url);
    return h && labels[h[1]] || "صفحة المصدر";
  }

  /* مفتاح الوسيلة اللي البلاغ بيتخزن بيه (نفس مفاتيح الخطوط) */
  function pointModeKey(r) {
    return r.kind === "official" && r.mode === "مترو" ? "metro" : ((r.mode || "").indexOf("أتوبيس") === 0 ? "bus" : "microbus");
  }

  /* بلاغات معتمدة: صيغة العدد بالعربي */
  function reportsNote(n) {
    if (n <= 1) return "مبني على بلاغ واحد معتمد";
    if (n === 2) return "مبني على بلاغين معتمدين";
    if (n <= 10) return "مبني على " + n + " بلاغات معتمدة";
    return "مبني على " + n + " بلاغ معتمد";
  }

  function pointReportHtml(r) {
    if (!r.reportId) return "";
    var mode = pointModeKey(r);
    var label = r.kind === "hold" ? "تعرف الأجرة؟ اكتبها" : "";
    return reportHtml({ id: r.reportId, from: r.from, to: r.to, gov: state.gov }, [{ mode: mode }], label);
  }

  function pointCard(r) {
    var held = r.kind === "hold";
    var two = r.kind === "two_leg";
    var official = r.kind === "official";
    var owner = r.kind === "owner";
    var reported = r.kind === "reported";
    var fromTo = '<span class="point-pair"><span>' + esc(r.from) + '</span><span aria-label="إلى">←</span><span>' + esc(r.to) + '</span></span>';
    var amount = !held ? '<span class="point-price">' + (r.min === r.max
      ? '<bdi dir="ltr">' + (official || owner || reported ? '' : '≈ ') + esc(r.min) + '</bdi>'
      : 'من <bdi>' + esc(r.min) + '</bdi> لـ <bdi>' + esc(r.max) + '</bdi>') + ' جنيه</span>' : '';
    var mark = held ? '<span class="point-hold">السعر لسه مش موثوق</span>' : (official
      ? '<span class="badge badge-official">رسمي</span>'
      : (owner ? '<span class="badge badge-owner">بيانات المالك</span>'
        : (reported ? '<span class="badge badge-reported">سعر بلغ عنه المستخدم</span>'
                 : '<span class="badge badge-market">تقديري</span>')));
    var details = '<div class="point-details">' + (r.mode ? '<p><b>الوسيلة:</b> ' + esc(r.mode) + '</p>' : '') +
      '<p><b>' + (held ? 'المسار:' : (official ? 'أساس التعريفة:' : (owner || reported ? 'مصدر الرقم:' : 'طريقة التقدير:'))) + '</b> ' + esc(r.basis) + '</p>' +
      (r.sourceName ? '<p><b>المصدر:</b> ' + esc(r.sourceName) + '</p>' : '') +
      (r.date ? '<p><b>' + (reported ? 'تاريخ اعتماد البلاغ:' : (r.sourceName ? 'تاريخ الجدول السابق (مش تاريخ البلاغ):' : (official ? 'تاريخ التعريفة الرسمية:' : 'تاريخ أساس السعر:'))) + '</b> ' + esc(fmtDate(r.date)) + '</p>' : '') +
      (reported && r.reportCount > 1 ? '<p class="point-reports">' + esc(reportsNote(r.reportCount)) + '</p>' : '') +
      '<div class="point-sources">' + r.sources.map(function (u) {
        if (!/^https?:\/\//.test(u)) return '';
        return '<a href="' + esc(u) + '" target="_blank" rel="noopener">' + esc(sourceLabel(u)) + ' ↗</a>';
      }).join('') + '</div>' + pointReportHtml(r) + '</div>';
    return '<li data-key="' + esc([r.from, r.to, r.mode, r.basis].join(' ')) + '"><details class="point-card' + (held ? ' is-hold' : '') + '"><summary class="point-summary">' + fromTo +
      '<span class="point-meta">' + amount + mark + (two ? '<span class="point-two">ركوبتان · الإجمالي</span>' : '') + '</span>' +
      (held ? ((r.line || '').trim() ? '<span class="point-line">' + esc(r.line) + '</span>' : '') + '<span class="point-ask">تعرف الأجرة؟ اكتبها</span>' : reportSlot(r.reportId, r.min, r.max)) +
      '</summary>' + details + '</details></li>';
  }

  /* كل صف محجوز لازم يكون ليه زرار بلاغ، حتى الصفوف القديمة اللي اتولدت قبل
     ما نضيف reportId في البيانات. المعرّف هنا مشتق من (من + إلى) عشان يفضل
     ثابت مهما اتغير ترتيب الصفوف، ومش بيتكرر بين محافظتين. */
  function pointHoldId(r) {
    var key = state.gov + '|' + (r.from || '') + '|' + (r.to || '');
    var h = 0;
    for (var i = 0; i < key.length; i++) { h = (h * 31 + key.charCodeAt(i)) % 0x7fffffff; }
    return 'point-' + state.gov + '-h' + h.toString(36);
  }

  function pointCardWithId(r) {
    if (!r.reportId && r.kind === 'hold') r.reportId = pointHoldId(r);
    /* بلاغ معتمد للمشرف (market_fares) بيغلب حالة الانتظار: الصف بياخد الرقم
       اللي الزوار بلّغوا عنه، بشارة صريحة إنه مش تعريفة رسمية. */
    var x = r.reportId ? live[r.reportId + '|' + pointModeKey(r)] : null;
    if (x && Number(x.fare) > 0) {
      var merged = {};
      for (var k in r) { if (Object.prototype.hasOwnProperty.call(r, k)) merged[k] = r[k]; }
      merged.kind = 'reported';
      merged.min = Number(x.fare);
      merged.max = Number(x.fare);
      merged.reportCount = Number(x.report_count) || 1;
      merged.date = x.checked_on || '';
      merged.sourceName = 'سعر بلغ عنه المستخدم';
      merged.basis = 'أجرة بلّغ عنها زوار الموقع، والمشرف راجع البلاغ واعتمده. مش تعريفة رسمية.';
      return pointCard(merged);
    }
    return pointCard(r);
  }

  function pointGovName(id) {
    var g = (D.governorates || []).filter(function (item) { return item.id === id; })[0];
    return g ? g.name : "المحافظة";
  }

  function writeTransportLocation() {
    if (!/^#\/transport(?:\?|$)/.test(location.hash)) return;
    var params = new URLSearchParams(location.hash.split('?')[1] || '');
    params.set('gov', state.gov);
    params.set('view', state.view);
    history.replaceState(history.state, '', '#/transport?' + params.toString());
  }

  function readTransportLocation() {
    if (!/^#\/transport\?/.test(location.hash)) return;
    var q = new URLSearchParams(location.hash.split('?')[1]);
    var g = q.get('gov'), v = q.get('view');
    if (g && g !== state.gov && (D.governorates || []).some(function (item) { return item.id === g && item.status === 'live'; })) {
      state.gov = g;
      state.q = '';
      state.type = 'all';
    }
    if (v === 'routes' || v === 'points' || v === 'lines') state.view = v;
  }

  function centerActiveArea(host) {
    var box = host.querySelector('.point-areas');
    if (!box) return;
    var on = box.querySelector('[aria-pressed="true"]');
    if (!on || box.scrollWidth <= box.clientWidth + 1) return;
    var r = box.getBoundingClientRect();
    var vh = window.innerHeight || document.documentElement.clientHeight || 0;
    if (r.top < 0 || r.bottom > vh) return;
    if (on.scrollIntoView) on.scrollIntoView({ block: 'nearest', inline: 'center' });
  }


  /* بحث «بين المناطق»: بيتحمّل الغلط الإملائي البسيط والاسم المقطوع */
  function arNorm(t) {
    return String(t || "")
      .replace(/[\u064B-\u0652\u0670\u0640]/g, "")
      .replace(/[\u0623\u0625\u0622\u0671]/g, "ا")
      .replace(/\u0649/g, "ي")
      .replace(/\u0629/g, "ه")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();
  }

  function closeEnough(word, token) {
    if (word.indexOf(token) >= 0) return true;
    if (token.length < 4 || Math.abs(word.length - token.length) > 2) return false;
    var a = word, b = token, prev = [];
    for (var j = 0; j <= b.length; j++) prev[j] = j;
    for (var i = 1; i <= a.length; i++) {
      var cur = [i];
      for (var k = 1; k <= b.length; k++) {
        cur[k] = Math.min(prev[k] + 1, cur[k - 1] + 1, prev[k - 1] + (a[i - 1] === b[k - 1] ? 0 : 1));
      }
      prev = cur;
    }
    return prev[b.length] <= 1;
  }

  function pointMatch(key, q) {
    if (!q) return true;
    var k = arNorm(key), tokens = arNorm(q).split(" ").filter(Boolean);
    if (k.indexOf(arNorm(q)) >= 0) return true;
    var words = k.split(" ");
    return tokens.every(function (t) {
      return words.some(function (w) { return closeEnough(w, t); });
    });
  }

  function wirePointSearch(host) {
    var input = host.querySelector("#tr-q-points");
    if (!input) return;
    var list = host.querySelector(".point-list");
    var none = host.querySelector(".point-noresult");
    function apply() {
      state.q = input.value;
      var shown = 0;
      Array.prototype.forEach.call(host.querySelectorAll(".point-list > li"), function (li) {
        var ok = pointMatch(li.getAttribute("data-key") || li.textContent, state.q);
        li.hidden = !ok;
        if (ok) shown++;
      });
      if (none) none.hidden = shown > 0 || !state.q;
      if (list) list.hidden = shown === 0;
    }
    input.addEventListener("input", apply);
    if (state.q) apply();
  }

  function renderPoints(host) {
    var options = Object.keys(D.points || {});
    if (options.indexOf(state.gov) === -1) options.push(state.gov);
    var points = D.points && D.points[state.gov] || [];
    var pointGovs = '<div class="tr-views point-areas" role="group" aria-label="المحافظة في بين المناطق">' +
      options.map(function (id) {
        return '<button type="button" data-point-gov="' + id + '" aria-pressed="' + (id === state.gov) + '">' + esc(pointGovName(id)) + '</button>';
      }).join('') + '</div>';
    host.innerHTML = '<section class="tr-hero point-hero"><h1>اسعار المواصلات</h1>' + viewButtons() +
      '<p class="tr-meta"><b>' + esc(pointGovName(state.gov)) + '</b> · داخل المحافظة</p></section>' +
      '<section class="point-panel" aria-labelledby="point-title"><h2 id="point-title">بين المناطق</h2>' +
      pointGovs +
      '<label class="tr-search"><span class="s-icon" aria-hidden="true">' +
      '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2">' +
      '<circle cx="11" cy="11" r="7"></circle><path d="M16.5 16.5 21 21"></path></svg>' +
      '</span><input id="tr-q-points" type="search" autocomplete="off" placeholder="ابحث بمنطقة: سيدي جابر، الإبراهيمية…" aria-label="بحث بين المناطق" value="' + esc(state.q) + '"></label>' +
      '<p class="point-intro">الأجرة لشخص واحد في اتجاه واحد. الشارة بتوضح لو السعر رسمي أو من سوق أو من بيانات المالك.</p>' +
      '<p class="point-intro">فترة عرض الأسعار: ' + esc(sourcePeriod()) + '</p>' +
      (points.length ? '<ul class="point-list">' + points.map(pointCardWithId).join('') + '</ul>'
        : '<div class="card tr-empty"><b>مفيش مسارات لسه في المحافظة دي</b></div>') +
      '<div class="card tr-empty point-noresult" hidden><b>مفيش نتيجة للبحث ده</b>' +
      '<p class="muted">جرّب اسم أقصر أو جزء من الاسم.</p></div></section>';
    wirePointSearch(host);
    centerActiveArea(host);
    wireViews(host);
    wireReports(host);
    watchReportSlots(host);
    Array.prototype.forEach.call(host.querySelectorAll('[data-point-gov]'), function (b) {
      b.addEventListener('click', function () {
        var next = b.getAttribute('data-point-gov');
        if (next === state.gov) return;
        state.gov = next;
        state.q = '';
        state.type = 'all';
        writeTransportLocation();
        render(host);
        var tab = host.querySelector('[data-point-gov="' + next + '"]');
        if (tab) tab.focus({ preventScroll: true });
      });
    });
  }

  function wireViews(host) {
    Array.prototype.forEach.call(host.querySelectorAll('[data-tr-view]'), function (b) {
      b.addEventListener('click', function () {
        var next = b.getAttribute('data-tr-view');
        if (state.view === next) return;
        state.view = next;
        writeTransportLocation();
        render(host);
        window.scrollTo(0, 0);
        var tab = host.querySelector('[data-tr-view="' + next + '"]');
        if (tab) tab.focus({ preventScroll: true });
      });
    });
  }

  /* ---------- خطوط الأتوبيس: الجدول الرسمي لهيئة النقل العام ---------- */

  var B = null;
  function busData() {
    if (!B && window.EGY_BUSLINES) B = window.EGY_BUSLINES;
    return B || { meta: {}, lines: [] };
  }

  function busUrl() {
    var b = busData();
    return (b.meta && b.meta.source && b.meta.source.url) || "https://alexapta.gov.eg/";
  }

  function busSourceName() {
    var b = busData();
    return (b.meta && b.meta.source && b.meta.source.name) || "الهيئة العامة لنقل الركاب بمحافظة الإسكندرية";
  }

  /* المصدر بينشر المسار في سطر واحد بيفصل بين المناطق بشرطة (–)، وبعض الصفوف
     فيها شرطة عادية (-) كمان. بنفصل على الاتنين؛ مفيش تصحيح إملائي ولا دمج مناطق. */
  function busStops(path) {
    return String(path || "").split(/[\u2013\u2014-]/).map(function (s) { return s.trim(); })
      .filter(function (s) { return !!s; });
  }

  /* أرقام عربية-هندية في البحث بتتحول لأرقام عادية عشان «٣٢» تلاقي الخط 32 */
  function busNorm(x) {
    return arNorm(String(x == null ? "" : x)
      .replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); })
      .replace(/[\u06F0-\u06F9]/g, function (d) { return String(d.charCodeAt(0) - 0x06F0); }));
  }

  function busMetaLine(l) {
    var models = [], types = [], garages = [];
    (l.variants || []).forEach(function (v) {
      if (v[0] && models.indexOf(v[0]) < 0) models.push(v[0]);
      if (v[1] && types.indexOf(v[1]) < 0) types.push(v[1]);
      if (v[2] && garages.indexOf(v[2]) < 0) garages.push(v[2]);
    });
    var parts = [];
    if (models.length) parts.push("الموديل: " + models.join("، "));
    if (types.length) parts.push("النوع: " + types.join("، "));
    if (garages.length) parts.push("الجراج: " + garages.join("، "));
    if (l.rows > 1) parts.push(l.rows + " صف في الجدول لنفس المسار");
    return parts.join(" · ");
  }

  function busRowHtml(l) {
    var stops = busStops(l.path);
    var key = busNorm([l.line, l.name].concat(l.altNames || [], stops).join(" "));
    var pathHtml = stops.length
      ? '<ol class="bus-path" aria-label="مناطق المسار بالترتيب">' + stops.map(function (s, i) {
          return '<li><span class="n">' + (i + 1) + "</span>" + esc(s) + "</li>";
        }).join("") + "</ol>"
      : '<p class="bus-nopath">الجدول الرسمي مش ناشر مسار للخط ده (خدمة خاصة).</p>';
    return '<li class="bus-row" data-line="' + esc(l.line) + '" data-key="' + esc(key) + '">' +
      '<div class="bus-head"><span class="bus-no">' + esc(l.line) + "</span>" +
      '<span class="bus-name">' + esc(l.name) + "</span></div>" +
      pathHtml +
      '<p class="bus-meta">' + esc(busMetaLine(l)) + "</p>" +
      '<p class="bus-revnote" hidden>معروض من الآخر: نفس المسار بالعكس للقراءة بس، مش اتجاه منشور من الهيئة.</p>' +
      '<div class="bus-src">' +
      (stops.length ? '<button type="button" class="bus-rev" data-bus-rev aria-pressed="false">اعرض من الآخر</button>' : "") +
      '<a href="' + esc(busUrl()) + '" target="_blank" rel="noopener" title="' + esc(busSourceName()) + '">المصدر: الهيئة العامة لنقل الركاب ↗</a></div>' +
      (l.path ? '<details class="bus-raw"><summary>نص المسار كما نشره المصدر</summary><p>' + esc(l.path) + "</p>" +
        ((l.altNames || []).length ? "<p>اسم الخط في صفوف تانية من نفس الجدول: " + esc(l.altNames.join(" · ")) + "</p>" : "") +
        "</details>" : "") +
      "</li>";
  }

  function busGovsHtml() {
    return (D.governorates || []).map(function (g) {
      var on = g.status === "live";
      return '<button type="button" class="tr-gov' + (on ? "" : " is-soon") + (state.gov === g.id ? " is-on" : "") +
        '" data-gov="' + esc(g.id) + '"' + (on ? "" : ' disabled aria-disabled="true"') + ">" +
        esc(g.name) + (on ? "" : '<span class="tr-soon">قريبًا</span>') + "</button>";
    }).join("");
  }

  function wireBusSearch(host) {
    var input = host.querySelector("#bus-q");
    if (!input) return;
    var list = host.querySelector(".bus-list");
    var count = host.querySelector(".bus-count b");
    var none = host.querySelector(".bus-none");
    if (!list) return;
    var rows = list.querySelectorAll(".bus-row");
    function apply() {
      var tokens = busNorm(input.value).split(" ").filter(Boolean);
      var shown = 0;
      Array.prototype.forEach.call(rows, function (li) {
        var key = li.getAttribute("data-key") || "";
        var line = li.getAttribute("data-line") || "";
        var ok = true;
        for (var i = 0; i < tokens.length; i++) {
          var t = tokens[i];
          /* رقم صحيح في البحث = رقم الخط بالظبط (أو كلمة في المسار)، مش أي جزء من رقم
             عشان «32» ما ترجّعش 232 و732 */
          var hit = /^[0-9]+$/.test(t)
            ? (line === t || (" " + key + " ").indexOf(" " + t + " ") > -1)
            : key.indexOf(t) > -1;
          if (!hit) { ok = false; break; }
        }
        li.hidden = !ok;
        if (ok) shown++;
      });
      if (count) count.textContent = String(shown);
      if (none) none.hidden = shown > 0;
      list.hidden = shown === 0;
    }
    input.addEventListener("input", apply);
  }

  function wireBusReverse(host) {
    Array.prototype.forEach.call(host.querySelectorAll("[data-bus-rev]"), function (b) {
      b.addEventListener("click", function () {
        var li = b.closest ? b.closest(".bus-row") : null;
        if (!li) return;
        var ol = li.querySelector(".bus-path");
        if (!ol) return;
        var reversed = b.getAttribute("aria-pressed") === "true";
        Array.prototype.slice.call(ol.children).reverse().forEach(function (it) { ol.appendChild(it); });
        Array.prototype.forEach.call(ol.children, function (it, i) {
          var n = it.querySelector(".n");
          if (n) n.textContent = String(i + 1);
        });
        b.setAttribute("aria-pressed", reversed ? "false" : "true");
        b.textContent = reversed ? "اعرض من الآخر" : "رجّع الترتيب المنشور";
        var note = li.querySelector(".bus-revnote");
        if (note) note.hidden = reversed;
      });
    });
  }

  function renderLines(host) {
    var b = busData();
    var all = b.lines || [];
    var meta = b.meta || {};
    var counts = meta.counts || {};
    var here = state.gov === "alexandria" ? all : [];
    var searchBox = '<label class="tr-search"><span class="s-icon" aria-hidden="true">' +
      '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2">' +
      '<circle cx="11" cy="11" r="7"></circle><path d="M16.5 16.5 21 21"></path></svg></span>' +
      '<input id="bus-q" type="search" autocomplete="off" placeholder="ابحث برقم الخط أو بمنطقة: 32، محطة الرمل…" aria-label="بحث في خطوط الأتوبيس"></label>';
    host.innerHTML =
      '<section class="tr-hero"><h1>اسعار المواصلات</h1>' + viewButtons() +
      '<p class="tr-meta"><b>' + esc(busSourceName()) + "</b> · جدول رسمي · سحب " +
      esc(fmtDate(meta.source && meta.source.retrievedAt)) + "</p></section>" +
      '<section class="bus-panel" aria-labelledby="bus-title">' +
      '<h2 id="bus-title">خطوط الأتوبيس</h2>' +
      '<p class="bus-intro">المناطق بالترتيب من أول الخط لآخره، زي ما الجدول الرسمي نشرها. مفيش أجرة هنا: التعريفة بالفئة في تبويب «الخطوط».</p>' +
      (here.length
        ? searchBox +
          '<p class="bus-count">بيعرض <b>' + here.length + "</b> من " + here.length + " خط/مسار · الجدول: " +
            esc(String(counts.rows || 0)) + " صف و" + esc(String(counts.lineNumbers || 0)) + " رقم خط</p>" +
          '<ul class="bus-list">' + here.map(busRowHtml).join("") + "</ul>" +
          '<div class="card tr-empty bus-none" hidden><b>مفيش خط بالبحث ده</b><span>جرّب رقم خط أو اسم منطقة أقصر.</span></div>'
        : '<div class="card tr-empty"><b>خطوط الأتوبيس منشورة للإسكندرية بس لحد دلوقتي</b>' +
          "<span>المصدر الرسمي المتاح هو جدول هيئة النقل العام بالإسكندرية.</span>" +
          '<button type="button" class="bus-rev" data-bus-alex>اعرض خطوط الإسكندرية</button></div>') +
      '<p class="bus-foot">المسارات منقولة كما هي، بما فيها الأخطاء المطبعية في الأصل (زي «االكورنيش» و«عما نويل»)، وما اتصحّحتش وما اتدمجتش. ' +
      "فصلنا المناطق على الشرطة (–) والشرطة العادية (-) زي ما وردت في الجدول. " +
      "الهيئة بتنشر اتجاه واحد لكل خط؛ زرار «اعرض من الآخر» بيعرض نفس المسار بالعكس للقراءة بس، مش اتجاه منشور.</p>" +
      "</section>";
    wireViews(host);
    wireBusSearch(host);
    wireBusReverse(host);
    var alex = host.querySelector("[data-bus-alex]");
    if (alex) alex.addEventListener("click", function () {
      state.gov = "alexandria";
      state.q = "";
      writeTransportLocation();
      render(host);
    });
  }

  function render(host) {
    if (window.EGY_TRANSPORT && window.EGY_TRANSPORT.routes && !(D.routes || []).length) D = window.EGY_TRANSPORT;
    if (!host) return;
    root = host;
    readTransportLocation();
    /* البحث وفلتر المكان مش بيتورّثوا: كانوا بيفضلوا من «الخطوط» ويفلتروا صفوف
       «بين المناطق» كلها، فالصفحة تظهر فاضية لحد ما الزائر يعمل تحديث. */
    state.q = "";
    state.place = "";
    /* الأجور المعتمدة من بلاغات الزوار بتتحمّل في الوضعين — كانت بتتحمّل في «الخطوط» بس */
    loadLive();
    loadFuelDate();
    if (state.view === "points") { renderPoints(host); return; }
    if (state.view === "lines") { renderLines(host); return; }
    var m = govMeta();
    /* أنواع الخطوط اللي ليها صفوف في المحافظة دي بس — عشان مفيش فلتر بيرجّع صفر */
    var typesHere = {};
    routesFor(state.gov).forEach(function (r) { typesHere[r.type] = 1; });
    var govs = D.governorates || [];
    var gov = govs.filter(function (g) { return g.id === state.gov; })[0] || govs[0] || { id: "alexandria", name: "الإسكندرية" };

    var govButtons = govs.map(function (g) {
      var on = g.status === "live";
      return '<button type="button" class="tr-gov' + (on ? "" : " is-soon") + (state.gov === g.id ? " is-on" : "") +
        '" data-gov="' + esc(g.id) + '"' + (on ? "" : ' disabled aria-disabled="true"') + ">" +
        esc(g.name) + (on ? "" : '<span class="tr-soon">قريبًا</span>') + "</button>";
    }).join("");

    host.innerHTML =
      '<section class="tr-hero">' +
      "<h1>اسعار المواصلات</h1>" +
      viewButtons() +
      '<p class="tr-meta"><b>آخر تحقق ' + esc(fmtDate(m.checkedAt)) + "</b> · تعريفة " + esc(fmtDate(m.tariffDate)) +
      " · " + esc(m.authority || "") + "</p>" +
      '<p class="tr-fuel" id="tr-fuel-line">' + fuelLineHtml() + "</p>" +
      (m.note ? '<p class="tr-note">' + esc(m.note) + (state.gov === 'alexandria' ? ' فترة العرض: ' + esc(sourcePeriod()) + '.' : '') + "</p>" : "") +
      "</section>" +

      '<div class="tr-govs" role="group" aria-label="اختار المحافظة">' + govButtons + "</div>" +

      '<div class="card tr-body">' +
      '<div class="tr-toolbar">' +
      '<label class="tr-search"><span class="s-icon" aria-hidden="true">' +
      '<svg viewBox="0 0 20 20" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="9" cy="9" r="6"></circle><path d="M13.5 13.5 17 17"></path></svg>' +
      '</span><input id="tr-q" type="search" placeholder="' + esc(PLACEHOLDER[state.gov] || "اكتب اسم منطقة…") + '" aria-label="بحث بالمنطقة" value="' + esc(state.q) + '"></label>' +
      placesHtml() +
      '<div class="tr-filters" role="group" aria-label="نوع الخط">' +
      '<button type="button" class="tr-filter' + (state.type === "all" ? " is-on" : "") + '" data-type="all" aria-pressed="' + (state.type === "all") + '">الكل</button>' +
      TYPES.filter(function (t) { return typesHere[t.id]; }).map(function (t) {
        return '<button type="button" class="tr-filter' + (state.type === t.id ? " is-on" : "") + '" data-type="' + t.id + '" aria-pressed="' + (state.type === t.id) + '">' + esc(t.name) + "</button>";
      }).join("") +
      "</div></div>" +
      '<div id="tr-list">' + listHtml() + "</div>" +
      "</div>" +
      gapsHtml(m.gaps) +
      '<p class="tr-foot">' +
      (m.pointsFooter ? esc(m.pointsFooter + " فترة العرض: " + sourcePeriod() + ".") : esc(state.gov === "cairo"
        ? "الأرقام من تعريفة محافظة القاهرة المعتمدة في 10 ديسمبر 2026، منقولة من نشر جريدة المال في نفس اليوم لأن جدول المحافظة نفسه مش منشور. "
        : state.gov === "benisuef"
        ? "الأرقام من تعريفة محافظة بني سويف المعتمدة في 10 ديسمبر 2026، منقولة من نص خبر بوابة الجمهورية ومن صور جدول التعريفة المطبوع المنشور على مصراوي. "
        : "الأرقام من جدول تعريفة محافظة الإسكندرية المعتمد في 10 ديسمبر 2026 (16 صفحة)، منقول من نشر صباح مصر لأن ملف المحافظة نفسه مش شغال. ") +
      "لو لقيت فرق بين الرقم اللي بتدفعه والمكتوب هنا، بلّغ عنه.") + "</p>";

    wireViews(host);
    wire(host);
    afterList();
    loadLive();
    loadOverrides();
  }

  function gapsHtml(g) {
    if (!g.length) return "";
    return '<div class="tr-gaps"><h2>اللي مش موجود</h2><ul>' +
      g.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul></div>";
  }

  function refreshList(host) {
    closeSheet();
    var box = document.getElementById("tr-list");
    if (box) box.innerHTML = listHtml();
    afterList();
  }

  /* ---------- بلاغ «دفعت كام؟» ---------- */

  var THROTTLE_MS = 45000, THROTTLE_MAX = 8, THROTTLE_WINDOW = 3600000;
  var TS_KEY = "egyprices-report-ts";

  function readTs() {
    try {
      var a = JSON.parse(localStorage.getItem(TS_KEY) || "[]");
      if (!Array.isArray(a)) return [];
      var now = Date.now();
      return a.filter(function (t) { return typeof t === "number" && now - t < THROTTLE_WINDOW; });
    } catch (e) { return []; }
  }

  function throttleLeft() {
    var a = readTs();
    if (a.length >= THROTTLE_MAX) {
      var oldest = Math.min.apply(null, a);
      return Math.max(1, Math.ceil((THROTTLE_WINDOW - (Date.now() - oldest)) / 1000));
    }
    if (!a.length) return 0;
    var left = THROTTLE_MS - (Date.now() - Math.max.apply(null, a));
    return left > 0 ? Math.ceil(left / 1000) : 0;
  }

  function markSent() {
    var a = readTs();
    a.push(Date.now());
    try { localStorage.setItem(TS_KEY, JSON.stringify(a)); } catch (e) {}
  }

  function say(box, text, kind) {
    var m = box.querySelector(".tr-report-msg");
    if (!m) return;
    m.textContent = text;
    m.className = "tr-report-msg" + (kind ? " is-" + kind : "");
  }

  var sheet = null; /* الشيت المفتوح دلوقتي: {box, form, bd} */

  /* الشيت لازم يطلع مثبّت في الشاشة، ولازم يبقى بره أي أب فيه transform
     (main.page-in عليه transform من أنيميشن دخول الصفحة)، فبننقله لجسم الصفحة
     وقت الفتح ونرجّعه لمكانه وقت القفل. */
  function openSheet(box, form, bd) {
    if (sheet && sheet.form !== form) closeSheet();
    form.hidden = false;
    form.classList.add("is-sheet");
    form.__home = box;
    document.body.appendChild(form);
    if (bd) { bd.__home = box; bd.hidden = false; document.body.appendChild(bd); }
    var btn = box.querySelector(".tr-report-open");
    if (btn) btn.hidden = true;
    box.classList.add("is-open");
    document.documentElement.classList.add("pr-open");
    sheet = { box: box, form: form, bd: bd || null };
    try { form.fare.focus(); } catch (e) {}
  }

  function closeSheet() {
    var s = sheet;
    sheet = null;
    if (s) {
      var box = s.box, form = s.form, bd = s.bd;
      if (box && box.classList) box.classList.remove("is-open");
      if (form) {
        form.hidden = true;
        form.classList.remove("is-sheet");
        if (form.__home && form.__home.isConnected) form.__home.appendChild(form);
        else if (form.parentNode) form.parentNode.removeChild(form);
        form.__home = null;
      }
      if (bd) {
        bd.hidden = true;
        if (bd.__home && bd.__home.isConnected) bd.__home.appendChild(bd);
        else if (bd.parentNode) bd.parentNode.removeChild(bd);
        bd.__home = null;
      }
      if (box) {
        var btn = box.querySelector(".tr-report-open");
        if (btn) btn.hidden = false;
      }
    }
    if (!document.querySelector(".tr-report.is-open") && !document.querySelector(".pr-sheet:not([hidden])")) {
      document.documentElement.classList.remove("pr-open");
    }
  }

  function closeForm(box) { closeSheet(); }

  var sheetHashBound = false;
  /* أي تنقل بين الصفحات يقفل شيت البلاغ، وإلا يفضل معلّق فوق الصفحة الجديدة */
  function bindSheetAutoClose() {
    if (sheetHashBound) return;
    sheetHashBound = true;
    window.addEventListener("hashchange", closeSheet);
  }

  function sendReport(box, form) {
    form = form || box.querySelector(".tr-report-form");
    if (!form) return;
    var send = form.querySelector(".tr-report-send");
    var fareRaw = String(form.fare.value || "").replace(",", ".").trim();
    var fare = Number(fareRaw);
    if (!fareRaw || !(fare >= 1 && fare <= 500)) {
      say(form, "اكتب أجرة بين 1 و 500 جنيه.", "err");
      form.fare.focus();
      return;
    }
    if (String(form.website.value || "") !== "") { say(form, "مش قادر أستقبل البلاغ.", "err"); return; }
    var wait = throttleLeft();
    if (wait > 0) {
      say(form, "استنى " + wait + " ثانية قبل ما تبعت بلاغ تاني.", "err");
      return;
    }
    var S = window.EGY_STORE;
    if (!S || typeof S.reportFare !== "function" || !S.configured()) {
      say(form, "البلاغات مش متاحة دلوقتي، جرّب تاني بعدين.", "err");
      return;
    }
    send.disabled = true;
    say(form, "بيبعت…", "wait");
    /* لو الرد ما وصلش في 15 ثانية، بنقول للزائر صريح إن البلاغ ما اتبعتش */
    var settled = false;
    var guard = setTimeout(function () {
      if (settled) return;
      settled = true;
      send.disabled = false;
      say(form, "السيرفر مش بيرد. البلاغ ما اتبعتش — اتأكد من النت وجرّب تاني.", "err");
    }, 15000);
    S.reportFare({
      routeId: form.getAttribute("data-route"),
      from: form.getAttribute("data-from"),
      to: form.getAttribute("data-to"),
      mode: form.mode.value,
      fare: Math.round(fare * 100) / 100,
      trackReport: form.getAttribute("data-track") === "yes",
      comment: String(form.comment.value || "").trim().slice(0, 200),
      hp: ""
    }).then(function () {
      if (settled) return;
      settled = true;
      clearTimeout(guard);
      markSent();
      queueOverlay(true);
      send.disabled = false;
      send.textContent = "اتبعت ✓";
      send.disabled = true;
      say(form, "تم استلام بلاغك ✓ هيظهر للمشرف في لوحة التحكم للمراجعة.", "ok");
      var fields = form.querySelectorAll("input, select");
      Array.prototype.forEach.call(fields, function (el) { el.disabled = true; });
    }, function (e) {
      if (settled) return;
      settled = true;
      clearTimeout(guard);
      send.disabled = false;
      send.textContent = "ابعت البلاغ";
      if (e && e.code === "23505") {
        say(form, "إنت بعت بلاغ للمسار ده من الجهاز ده النهارده.", "err");
        return;
      }
      say(form, e && e.offline
        ? "البلاغ ما اتبعتش — مش قادر أوصل. اتأكد من النت وجرّب تاني."
        : "البلاغ ما اتبعتش. جرّب تاني بعد شوية، ولو فضل مش بيتبعت ابعتلنا من صفحة «الدعم».", "err");
    });
  }

  function wireReports(root) {
    bindSheetAutoClose();
    var host = root || document;
    Array.prototype.forEach.call(host.querySelectorAll(".tr-report"), function (box) {
      var open = box.querySelector(".tr-report-open");
      var form = box.querySelector(".tr-report-form");
      if (open && open.getAttribute("data-wired") !== "1") {
        open.setAttribute("data-wired", "1");
        open.addEventListener("click", function () {
          openSheet(box, form, box.querySelector(".tr-report-bd"));
        });
      }
      var bd = box.querySelector(".tr-report-bd");
      if (bd && bd.getAttribute("data-wired") !== "1") {
        bd.setAttribute("data-wired", "1");
        bd.addEventListener("click", function () { closeForm(box); });
      }
      var cancel = box.querySelector(".tr-report-cancel");
      if (cancel && cancel.getAttribute("data-wired") !== "1") {
        cancel.setAttribute("data-wired", "1");
        cancel.addEventListener("click", function () { closeForm(box); });
      }
      if (form && form.getAttribute("data-wired") !== "1") {
        form.setAttribute("data-wired", "1");
        form.addEventListener("submit", function (e) { e.preventDefault(); sendReport(box, form); });
      }
    });
  }

  /* الشيبس بتتبني من نفس الفلتر الحالي، فبتتبني من جديد لما البحث أو النوع يتغير
     (أسماء وعدّادات) بدل ما تفضل أرقام قديمة مكتوبة. */
  function syncPlaces(host) {
    var box = host.querySelector(".tr-places");
    var html = placesHtml();
    if (!html) { if (box) box.parentNode.removeChild(box); return; }
    var tmp = document.createElement("div");
    tmp.innerHTML = html;
    var fresh = tmp.firstChild;
    if (box) box.parentNode.replaceChild(fresh, box);
    else {
      var filters = host.querySelector(".tr-filters");
      if (filters && filters.parentNode) filters.parentNode.insertBefore(fresh, filters);
    }
    bindPlaceChips(host);
  }

  function bindPlaceChips(host) {
    Array.prototype.forEach.call(host.querySelectorAll(".tr-place"), function (b) {
      if (b.getAttribute("data-wired") === "1") return;
      b.setAttribute("data-wired", "1");
      b.addEventListener("click", function () {
        var name = b.getAttribute("data-place");
        state.place = (normAr(state.place) === normAr(name)) ? "" : name;
        syncPlaces(host);
        refreshList(host);
      });
    });
  }

  function afterList() { wireReports(root); if (root) watchReportSlots(root); }

  /* تعديلات المشرف على الخطوط (إضافة / تعديل / حذف) بتيجي من قاعدة البيانات وبتتدمج فوق الملف المدمج. */
  var ovTried = false;

  function applyOverrides(rows) {
    var base = D.routes || [];
    var byId = {};
    base.forEach(function (r) { byId[r.id] = r; });
    var order = base.map(function (r) { return r.id; });
    var changed = false;
    (rows || []).forEach(function (row) {
      if (!row || !row.id) return;
      if (row.deleted) {
        if (byId[row.id]) { delete byId[row.id]; changed = true; }
        return;
      }
      if (row.body && row.body.id) { byId[row.id] = row.body; changed = true; }
    });
    if (!changed) return;
    var out = [];
    order.forEach(function (id) { if (byId[id]) out.push(byId[id]); });
    Object.keys(byId).forEach(function (id) { if (order.indexOf(id) < 0) out.push(byId[id]); });
    D.routes = out;
    if (document.getElementById("tr-list")) refreshList(null);
  }

  function loadOverrides() {
    if (ovTried) return;
    var S = window.EGY_STORE;
    if (!S || typeof S.transportOverrides !== "function" || !S.configured()) { ovTried = true; return; }
    ovTried = true;
    S.transportOverrides().then(applyOverrides, function () {});
  }

  function loadLive() {
    if (liveTried) return;
    var S = window.EGY_STORE;
    if (!S || typeof S.loadMarketFares !== "function" || !S.configured()) { liveTried = true; return; }
    liveTried = true;
    S.loadMarketFares().then(function (rows) {
      var m = {};
      (rows || []).forEach(function (x) {
        if (x && x.route_id && x.mode) m[x.route_id + "|" + x.mode] = x;
      });
      live = m;
      if (document.getElementById("tr-list")) refreshList(null);
      if (state.view === "points" && root && root.isConnected) render(root);
    }, function () {});
  }

  function wire(host) {
    var q = document.getElementById("tr-q");
    if (q) {
      q.addEventListener("input", function () {
        state.q = q.value.trim();
        syncPlaces(host);
        refreshList(host);
      });
    }
    bindPlaceChips(host);
    Array.prototype.forEach.call(host.querySelectorAll(".tr-filter"), function (b) {
      b.addEventListener("click", function () {
        state.type = b.getAttribute("data-type");
        Array.prototype.forEach.call(host.querySelectorAll(".tr-filter"), function (x) {
          x.classList.toggle("is-on", x === b);
          x.setAttribute("aria-pressed", x === b ? "true" : "false");
        });
        syncPlaces(host);
        refreshList(host);
      });
    });
    wireStarOnce();

    Array.prototype.forEach.call(host.querySelectorAll(".tr-gov"), function (b) {
      b.addEventListener("click", function () {
        if (b.disabled) return;
        state.gov = b.getAttribute("data-gov");
        writeTransportLocation();
        /* تغيير المحافظة بيبدأ من الأول: بنمسح البحث والفلتر عشان المحافظة الجديدة تفتح على كل خطوطها */
        state.q = "";
        state.place = "";
        state.type = "all";
        var inp = document.getElementById("tr-q");
        if (inp) inp.value = "";
        Array.prototype.forEach.call(host.querySelectorAll(".tr-place"), function (x) {
          x.classList.remove("is-on");
        });
        render(host);
      });
    });
  }

  return { render: render, sourcePeriod: sourcePeriod, focusRoute: focusRoute, applyOverrides: applyOverrides, reload: function () { ovTried = false; loadOverrides(); } };
})();
