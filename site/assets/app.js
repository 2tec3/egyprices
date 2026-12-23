/* اسعار مصر - Egy Prices — تطبيق الصفحة الواحدة */
(function () {
  "use strict";

  var D = window.EGY_PRICES || { meta: { categories: [] }, prices: [] };
  /* رقم بناء الموقع — بيتعرض في الفوتر عشان تعرف الجهاز شغال على أي نسخة من غير أدوات مطورين */
  var BUILD = "v188";
  var app = document.getElementById("app");
  var stamp = document.getElementById("footer-stamp");

  var MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو",
    "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];

  var CATS = D.meta.categories || [];
  var CAT_NAME = {};
  CATS.forEach(function (c) { CAT_NAME[c.id] = c.name; });

  var BY_ID = {};
  D.prices.forEach(function (p) { BY_ID[p.id] = p; });

  var state = { q: "", cat: "all", badge: "all" };

  var store = window.EGY_STORE || null;
  var BUNDLED_NOTICES = (D && D.notices) || [];
  var LS_FAVS = "egyprices-favs";
  var LS_DISMISS = "egyprices-dismissed";

  /* القائمة الجانبية: زوّد عليها سطر واحد وهتظهر لوحدها، بدون أي تعديل تاني */
  var MENU = [
    { href: "#/", label: "الصفحة الرئيسية", nav: "home", icon: "home" },
    { href: "#/prices", label: "الأسعار", nav: "prices", icon: "list" },
    { href: "#/transport", label: "اسعار المواصلات", nav: "transport", icon: "bus" },
    { href: "#/trains", label: "اسعار تذاكر القطارات", nav: "trains", icon: "train" },
    { href: "#/news", label: "اخبار ومقالات", nav: "news", icon: "news" },
    { href: "#/favs", label: "المفضلة", nav: "favs", icon: "star", count: "favs" },
    { href: "#/about", label: "المنهجية", nav: "about", icon: "doc" },
    { href: "#/sources", label: "المصادر", nav: "sources", icon: "link" },
    { href: "#/support", label: "الدعم", nav: "support", icon: "doc" },
    { href: "#/settings", label: "إعدادات", nav: "settings", icon: "gear" }
  ];

  var ICONS = {
    train: '<rect x="5" y="4" width="14" height="12" rx="2"></rect><path d="M9 16l-2 4M15 16l2 4M7 8h10M9 12h.01M15 12h.01"></path>',
    home: '<path d="M4 11.5 12 4l8 7.5"></path><path d="M6.5 10.5V20h11v-9.5"></path>',
    gear: '<circle cx="12" cy="12" r="3.1"></circle><path d="M12 2.8v2.4M12 18.8v2.4M4.6 12H2.2M21.8 12h-2.4M6.8 6.8L5.1 5.1M18.9 18.9l-1.7-1.7M17.2 6.8l1.7-1.7M5.1 18.9l1.7-1.7"></path>',
    bus: '<path d="M4 16V6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5V16"></path><path d="M4 16h16"></path><path d="M4 11h16"></path><circle cx="7.5" cy="19" r="1.6"></circle><circle cx="16.5" cy="19" r="1.6"></circle>',
    list: '<path d="M8 6h12M8 12h12M8 18h12"></path><circle cx="4" cy="6" r="1.3"></circle><circle cx="4" cy="12" r="1.3"></circle><circle cx="4" cy="18" r="1.3"></circle>',
    star: '<path d="M12 3.6l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8L3.5 9.8l5.9-.9z"></path>',
    doc: '<path d="M6 3h8l4 4v14H6z"></path><path d="M9 12h6M9 16h6"></path>',
    news: '<path d="M4 5h11v14H4z"></path><path d="M15 9h5v10h-5z"></path><path d="M7 9h5M7 13h5M7 17h3"></path>',
    link: '<path d="M10 13a4 4 0 0 0 5.7 0l2.3-2.3a4 4 0 0 0-5.7-5.7L11 6.3"></path><path d="M14 11a4 4 0 0 0-5.7 0L6 13.3a4 4 0 0 0 5.7 5.7l1.3-1.3"></path>'
  };

  /* ---------- helpers ---------- */

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function fmtNum(n) {
    return new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(n);
  }

  function fmtDate(s) {
    if (!s) return "";
    var monthOnly = /^(\d{4})-(\d{2})$/.exec(s);
    if (monthOnly) return MONTHS[parseInt(monthOnly[2], 10) - 1] + " " + monthOnly[1];
    var d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (!d) return s;
    return parseInt(d[3], 10) + " " + MONTHS[parseInt(d[2], 10) - 1] + " " + d[1];
  }

  var SHORT_SOURCE = {
    "petroleum.gov.eg": "قرار لجنة تسعير البترول",
    "egyptera.org": "جهاز تنظيم الكهرباء",
    "gasreg.org.eg": "جهاز تنظيم سوق الغاز",
    "msit.gov.eg": "وزارة التموين",
    "mhuc.gov.eg": "نشرة وزارة الإسكان",
    "agriprice.gov.eg": "بوابة الأسعار — IDSC"
  };

  function hostOf(url) {
    var m = /^https?:\/\/([^\/]+)/i.exec(url || "");
    return m ? m[1].replace(/^www\./, "") : "";
  }

  function shortSource(p) {
    return SHORT_SOURCE[hostOf(p.sourceUrl)] || p.sourceName;
  }

  function isRange(p) {
    return p && p.valueMin != null && p.valueMax != null;
  }

  /* السعر ممكن يكون ناقص: السلعة مسجلة وبانتظار رقم موثق */
  function hasPrice(p) {
    return !!(p && (isRange(p) || (p.value != null && p.value !== "")));
  }

  /* لما البوابة تكون هي السعر المعروض نفسه، بلوك «آخر رقم رسمي من البوابة» بيتكرر
     فوق الرقم اللي هو أصلاً رقم البوابة، وبيقول غلط إن اللي فوق من السوق — فيتخفى.
     لما السوق هو السعر المعروض، البلوك بيفضل زي ما هو لأنه بيبقى صح ومفيد. */
  function officialIsShown(p) {
    if (!p || p.officialValue == null || p.officialValue === "") return false;
    var o = Number(p.officialValue);
    if (!isFinite(o)) return false;
    var shown = isRange(p) ? [p.valueMin, p.valueMax] : [p.value];
    for (var i = 0; i < shown.length; i++) {
      var v = shown[i];
      if (v == null || v === "") continue;
      var n = Number(v);
      if (isFinite(n) && Math.abs(n - o) < 0.005) return true;
    }
    return false;
  }

  function priceText(p) {
    if (!hasPrice(p)) return "بانتظار السعر";
    if (isRange(p)) return "من " + fmtNum(p.valueMin) + " لـ " + fmtNum(p.valueMax);
    return fmtNum(p.value);
  }

  /* مصادر تأكيد إضافية للرقم: لينكات مباشرة جنب المصدر الأساسي.
     قاعدة البيانات ماعندهاش عمود لمصادر التأكيد، فالثابت هنا في الواجهة بمفاتيح id. */
  var TAMWEEN_CONFIRM = [
    { name: "بوابة أخبار اليوم — نفس أرقام المقررات", date: "2026-12-10",
      url: "https://akhbarelyom.com/news/newdetails/4921323/1/" },
    { name: "بيان وزارة التموين — الأسعار دون تغيير",
      url: "https://www.msit.gov.eg/?p=7680" }
  ];
  var FUEL_CONFIRM = [
    { name: "المصدر — نص قرارات الوقود 2595 و2597 لسنة 2026", date: "2026-12-10",
      url: "https://www.almasdar.com/176914" }
  ];
  var CONFIRM_SOURCES = {
    "petrol-80": FUEL_CONFIRM, "petrol-92": FUEL_CONFIRM, "petrol-95": FUEL_CONFIRM,
    "diesel": FUEL_CONFIRM, "cng": FUEL_CONFIRM, "lpg-12": FUEL_CONFIRM, "lpg-25": FUEL_CONFIRM,
    "food-sugar-free-outlets": [
      { name: "جريدة المال — تأكيد 25 جنيهًا في ديسمبر", date: "2026-12-13",
        url: "https://www.almalnews.com/2153663" }
    ]
  };
  ["tamween-sugar-kg", "tamween-oil-800", "tamween-rice-kg", "tamween-flour-kg", "tamween-pasta-800", "tamween-pasta-400", "tamween-tea-40", "tamween-lentils-500", "tamween-foul-500", "tamween-ghee-800", "tamween-sauce-300", "tamween-tuna-140", "tamween-milk-125", "tamween-vinegar-900", "tamween-salt-300", "tamween-bouillon", "tamween-tahini-140"].forEach(function (id) { CONFIRM_SOURCES[id] = TAMWEEN_CONFIRM; });
  function confirmList(p) {
    if (!p) return [];
    return CONFIRM_SOURCES[p.id] || p.confirmSources || [];
  }
  function confirmRowHtml(p) {
    var list = confirmList(p);
    if (!list.length) return "";
    return '<span class="confirm-links">' + list.map(function (c) {
      return '<a href="' + esc(c.url) + '" target="_blank" rel="noopener noreferrer">' +
        esc(c.name) + (c.date ? " · " + esc(fmtDate(c.date)) : "") + " ↗</a>";
    }).join("") + "</span>";
  }
  function confirmSideHtml(p) {
    return confirmList(p).map(function (c) {
      return '<a class="btn" style="margin-top:8px;display:block" href="' + esc(c.url) +
        '" target="_blank" rel="noopener noreferrer">' + esc(c.name) + " ↗</a>";
    }).join("");
  }

  function badgeOf(p) {
    if (!hasPrice(p)) return '<span class="badge badge-pending">بانتظار السعر</span>';
    if (p.badge === "official") return '<span class="badge badge-official">رسمي</span>';
    if (p.badge === "tamween") return '<span class="badge badge-tamween">تموين</span>';
    if (p.badge === "editorial") return '<span class="badge badge-range">نطاق سوقي</span>';
    return '<span class="badge badge-market">سوقي</span>';
  }

  /* أساس السعر: أرض المصنع / جملة شامل النقل / سعر متداول / للمستهلك —
     الكلمة دي جاية من كلام المصدر نفسه، مش من حجم الرقم. */
  function basisChip(p) {
    if (!p || !p.basis) return "";
    return '<span class="badge badge-basis">' + esc(p.basis) + "</span>";
  }

  function counts() {
    var o = 0, m = 0, tm = 0, pend = 0;
    D.prices.forEach(function (p) {
      if (!hasPrice(p)) { pend++; return; }
      if (p.badge === "official") o++;
      else if (p.badge === "tamween") tm++;
      else m++;
    });
    return { official: o, market: m, tamween: tm, pending: pend, total: o + m + tm };
  }

  function catCount(id) {
    var n = 0;
    D.prices.forEach(function (p) { if (p.category === id && hasPrice(p)) n++; });
    return n;
  }

  function catPending(id) {
    var n = 0;
    D.prices.forEach(function (p) { if (p.category === id && !hasPrice(p)) n++; });
    return n;
  }

  /* ---------- بيانات من قاعدة البيانات (مع رجوع للملف المدمج) ---------- */

  function setData(d) {
    if (!d || !d.prices || !d.prices.length) return false;
    D = d;
    CATS = (d.meta && d.meta.categories && d.meta.categories.length) ? d.meta.categories : CATS;
    CAT_NAME = {};
    CATS.forEach(function (c) { CAT_NAME[c.id] = c.name; });
    BY_ID = {};
    D.prices.forEach(function (p) { BY_ID[p.id] = p; });
    paintStamp();
    return true;
  }

  function latestCheck(prices) {
    return prices.map(function (p) { return p.checkedAt || ""; }).sort().pop() || "";
  }

  /* أحدث تاريخ تحقق عبر كل الأقسام: الأسعار + المواصلات + أي قسم بيحمل checkedAt.
     تاريخ الفوتر لازم يتبع أحدث قسم اتفحص، مش الأسعار بس. */
  /* مدى تواريخ التحقق الفعلية: مفيش صف بيتقال عليه «اتحقق النهارده» لو تاريخه أقدم.
     «16 ديسمبر 2026» لو كله في يوم واحد، أو «15–16 ديسمبر 2026» لو مختلف. */
  function checkSpan() {
    var dates = [];
    (D.prices || []).forEach(function (p) {
      if (p && p.checkedAt && hasPrice(p)) dates.push(String(p.checkedAt));
    });
    if (!dates.length) return newestCheck();
    dates.sort();
    var lo = dates[0], hi = dates[dates.length - 1];
    if (lo === hi) return lo;
    var dLo = /^(\d{4})-(\d{2})-(\d{2})$/.exec(lo);
    var dHi = /^(\d{4})-(\d{2})-(\d{2})$/.exec(hi);
    if (dLo && dHi && dLo[1] === dHi[1] && dLo[2] === dHi[2]) {
      return parseInt(dLo[3], 10) + "–" + fmtDate(hi);
    }
    return fmtDate(lo) + " – " + fmtDate(hi);
  }

  function newestCheck() {
    var list = [D.meta && D.meta.lastChecked];
    (D.prices || []).forEach(function (p) { if (p && p.checkedAt) list.push(p.checkedAt); });
    var t = window.EGY_TRANSPORT && window.EGY_TRANSPORT.meta;
    if (t && t.checkedAt) list.push(t.checkedAt);
    var n = window.EGY_NEWS && window.EGY_NEWS.meta;
    if (n && n.checkedAt) list.push(n.checkedAt);
    return list.filter(function (x) { return !!x; }).sort().pop() || "";
  }

  /* ---------- المفضلة (على جهاز القارئ) ---------- */

  function favList() {
    try {
      var a = JSON.parse(localStorage.getItem(LS_FAVS) || "[]");
      return Array.isArray(a) ? a : [];
    } catch (e) { return []; }
  }

  function isFav(id) { return favList().indexOf(id) !== -1; }

  function toggleFav(id) {
    var a = favList();
    var i = a.indexOf(id);
    if (i === -1) a.push(id); else a.splice(i, 1);
    try { localStorage.setItem(LS_FAVS, JSON.stringify(a)); } catch (e) {}
    paintFav(id);
    return i === -1;
  }

  function starHtml(id) {
    var on = isFav(id);
    return '<button class="star" type="button" data-fav="' + esc(id) + '" aria-pressed="' +
      (on ? "true" : "false") + '" aria-label="' + (on ? "شيل من المفضلة" : "أضف للمفضلة") +
      '" title="' + (on ? "شيل من المفضلة" : "أضف للمفضلة") + '">' +
      '<svg viewBox="0 0 24 24" width="16" height="16" fill="' + (on ? "currentColor" : "none") +
      '" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true">' +
      ICONS.star + "</svg></button>";
  }

  function paintFav(id) {
    var on = isFav(id);
    var nodes = document.querySelectorAll('[data-fav="' + id + '"]');
    Array.prototype.forEach.call(nodes, function (b) {
      b.setAttribute("aria-pressed", on ? "true" : "false");
      b.setAttribute("aria-label", on ? "شيل من المفضلة" : "أضف للمفضلة");
      b.setAttribute("title", on ? "شيل من المفضلة" : "أضف للمفضلة");
      var svg = b.querySelector("svg");
      if (svg) svg.setAttribute("fill", on ? "currentColor" : "none");
    });
    paintMenuCounts();
  }

  /* ---------- القائمة الجانبية ---------- */

  /* ---------- توست قصير + واجهة المفضلة للأقسام التانية ---------- */

  var toastEl = null, toastTimer = null;
  function toast(msg) {
    if (!toastEl) {
      toastEl = document.createElement("div");
      toastEl.className = "toast";
      toastEl.setAttribute("role", "status");
      toastEl.setAttribute("aria-live", "polite");
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = msg;
    toastEl.classList.add("is-on");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove("is-on"); }, 1900);
  }
  window.EGY_TOAST = toast;

  /* أقسام تانية (زي المواصلات) بتحفظ في نفس قائمة المفضلة بمعرّف مسبوق بـ t: */
  window.EGY_FAVS = {
    has: isFav,
    toggle: toggleFav,
    list: favList,
    star: starHtml,
    paint: paintFav,
    isRoute: function (id) { return String(id).indexOf("t:") === 0; },
    routeId: function (id) { return String(id).slice(2); }
  };

  /* ---------- بلاغ «دفعت كام؟» على أسعار المنتجات ---------- */

  /* نفس فكرة المواصلات: الزائر بيقول دفع كام، والرقم ما يظهرش أبدًا كسعر رسمي.
     بعد المراجعة بس بيتكتب في سطر واضح «سعر بلغ عنه المستخدم» مع تاريخه. */
  var reportedRows = {}; /* price_id -> {paid, report_count, checked_on} */

  function loadReported() {
    var S = window.EGY_STORE;
    if (!S || typeof S.loadMarketPriceRows !== "function" || !S.configured()) return;
    S.loadMarketPriceRows().then(function (rows) {
      var m = {};
      (rows || []).forEach(function (x) {
        if (x && x.price_id) m[x.price_id] = x;
      });
      reportedRows = m;
      if (/^#\/p\//.test(location.hash || "")) route();
    }, function () {});
  }

  function reportedOf(id) { return reportedRows[id] || null; }

  function reportedPriceHtml(p) {
    var x = reportedOf(p.id);
    if (!x) return "";
    var n = Number(x.report_count) || 1;
    return '<div class="rep-price">' +
      '<span class="rep-price-tag">سعر بلغ عنه المستخدم</span>' +
      '<b class="rep-price-v">' + fmtNum(x.paid) + ' <span class="u">' + esc(p.unit) + "</span></b>" +
      '<span class="rep-price-meta">' + (n > 1 ? "من " + n + " بلاغات معتمدة" : "بلاغ واحد معتمد") +
      " · " + esc(fmtDate(x.checked_on)) + "</span>" +
      '<p class="rep-price-note">ده مش السعر الرسمي ولا بديل عنه. رقم كتبه زوار الموقع واتعتمد بعد المراجعة.</p>' +
      "</div>";
  }

  function reportBtn(p) {
    return '<button type="button" class="c-report" data-report="' + esc(p.id) + '" ' +
      'aria-label="دفعت كام؟ بلّغ عن السعر اللي دفعته في ' + esc(p.name) + '">' +
      '<span class="c-report-q">دفعت كام؟</span></button>';
  }

  /* حارس السبام: نفس مفتاح المواصلات، فالحدّ ساري على القسمين مع بعض */
  var PR_THROTTLE_MS = 45000, PR_THROTTLE_MAX = 8, PR_THROTTLE_WINDOW = 3600000;
  var PR_TS_KEY = "egyprices-report-ts";

  function prReadTs() {
    try {
      var a = JSON.parse(localStorage.getItem(PR_TS_KEY) || "[]");
      if (!Array.isArray(a)) return [];
      var now = Date.now();
      return a.filter(function (t) { return typeof t === "number" && now - t < PR_THROTTLE_WINDOW; });
    } catch (e) { return []; }
  }

  function prThrottleLeft() {
    var a = prReadTs();
    if (a.length >= PR_THROTTLE_MAX) {
      var oldest = Math.min.apply(null, a);
      return Math.max(1, Math.ceil((PR_THROTTLE_WINDOW - (Date.now() - oldest)) / 1000));
    }
    if (!a.length) return 0;
    var left = PR_THROTTLE_MS - (Date.now() - Math.max.apply(null, a));
    return left > 0 ? Math.ceil(left / 1000) : 0;
  }

  function prMarkSent() {
    var a = prReadTs();
    a.push(Date.now());
    try { localStorage.setItem(PR_TS_KEY, JSON.stringify(a)); } catch (e) {}
  }

  var prSheet = null;

  function buildReportSheet() {
    if (prSheet) return prSheet;
    var govs = (window.EGY_TRANSPORT && window.EGY_TRANSPORT.governorates) || [];
    var opts = '<option value="">مش مهم — اختياري</option>' + govs.map(function (g) {
      return '<option value="' + esc(g.id) + '">' + esc(g.name) + "</option>";
    }).join("");
    var el = document.createElement("div");
    el.className = "pr-sheet";
    el.hidden = true;
    el.innerHTML =
      '<div class="pr-backdrop" data-pr-close></div>' +
      '<form class="pr-form" novalidate>' +
      '<div class="pr-head"><h2 class="pr-title">دفعت كام؟</h2>' +
      '<button type="button" class="pr-x" data-pr-close aria-label="إغلاق">✕</button></div>' +
      '<p class="pr-prod" data-pr-prod></p>' +
      '<label class="pr-l"><span class="pr-l-t">اللي دفعته <span class="pr-unit">جنيه</span></span>' +
      '<input name="paid" type="number" inputmode="decimal" step="0.25" min="0.25" max="1000000" placeholder="مثال: 12.50" required></label>' +
      '<label class="pr-l"><span class="pr-l-t">المحافظة <span class="pr-opt">(اختياري)</span></span>' +
      '<select name="gov">' + opts + "</select></label>" +
      '<label class="pr-l"><span class="pr-l-t">ملاحظة <span class="pr-opt">(اختياري)</span></span>' +
      '<textarea name="comment" rows="2" maxlength="200" placeholder="مثال: اشتريت النهاردة من فرن في سموحة"></textarea></label>' +
      '<input class="pr-hp" name="website" type="text" tabindex="-1" autocomplete="off" aria-hidden="true">' +
      '<div class="pr-actions"><button type="submit" class="btn btn-primary pr-send">ابعت البلاغ</button>' +
      '<button type="button" class="btn pr-cancel" data-pr-close>إلغاء</button></div>' +
      '<p class="pr-msg" role="status" aria-live="polite"></p>' +
      "</form>";
    document.body.appendChild(el);
    prSheet = el;
    return el;
  }

  function prSay(box, text, kind) {
    var m = box.querySelector(".pr-msg");
    if (!m) return;
    m.textContent = text;
    m.className = "pr-msg" + (kind ? " is-" + kind : "");
  }

  function openReportSheet(id) {
    var p = BY_ID[id];
    if (!p) return;
    var el = buildReportSheet();
    var form = el.querySelector(".pr-form");
    form.reset();
    /* نجاح البلاغ بيعطّل الحقول كلها — لازم نرجّعها شغالة عشان الشيت يفتح للاستخدام تاني */
    Array.prototype.forEach.call(form.querySelectorAll("input, select, textarea"), function (x) { x.disabled = false; });
    form.setAttribute("data-price", id);
    el.querySelector("[data-pr-prod]").textContent = p.name + (p.group ? " — " + p.group : "");
    var send = form.querySelector(".pr-send");
    send.disabled = false;
    send.textContent = "ابعت البلاغ";
    prSay(el, "", "");
    el.hidden = false;
    document.documentElement.classList.add("pr-open");
    try { form.paid.focus(); } catch (e) {}
  }

  function closeReportSheet() {
    document.documentElement.classList.remove("pr-open");
    if (!prSheet) return;
    prSheet.hidden = true;
  }

  function sendPriceReport(form) {
    var box = prSheet;
    if (!box || !form) return;
    var id = form.getAttribute("data-price") || "";
    /* الحد الزمني الأول: الزائر اللي جوه الـ45 ثانية لازم يقرا «استنى» مش رسالة عن المبلغ */
    var wait = prThrottleLeft();
    if (wait > 0) {
      prSay(box, "استنى " + wait + " ثانية قبل ما تبعت بلاغ تاني.", "err");
      return;
    }
    var raw = String(form.paid.value || "").replace(",", ".").trim();
    var paid = Number(raw);
    if (!raw || !(paid > 0 && paid <= 1000000)) {
      prSay(box, "اكتب المبلغ اللي دفعته بالجنيه (من 0.25 لحد 1,000,000).", "err");
      try { form.paid.focus(); } catch (e) {}
      return;
    }
    if (String(form.website.value || "") !== "") { prSay(box, "مش قادر أستقبل البلاغ.", "err"); return; }
    var S = window.EGY_STORE;
    if (!S || typeof S.reportPriceRow !== "function" || !S.configured()) {
      prSay(box, "البلاغات مش متاحة دلوقتي، جرّب تاني بعدين.", "err");
      return;
    }
    var send = form.querySelector(".pr-send");
    send.disabled = true;
    prSay(box, "بيبعت…", "wait");
    var settled = false;
    var guard = setTimeout(function () {
      if (settled) return;
      settled = true;
      send.disabled = false;
      prSay(box, "السيرفر مش بيرد. البلاغ ما اتبعتش — اتأكد من النت وجرّب تاني.", "err");
    }, 15000);
    S.reportPriceRow({
      priceId: id,
      paid: Math.round(paid * 100) / 100,
      gov: form.gov.value,
      comment: String(form.comment.value || "").trim().slice(0, 200),
      hp: ""
    }).then(function () {
      if (settled) return;
      settled = true;
      clearTimeout(guard);
      prMarkSent();
      send.textContent = "اتبعت ✓";
      send.disabled = true;
      prSay(box, "تم استلام بلاغك ✓ هيظهر للمشرف في لوحة التحكم للمراجعة، ومش هيظهر كسعر رسمي.", "ok");
      var fields = form.querySelectorAll("input, select, textarea");
      Array.prototype.forEach.call(fields, function (x) { x.disabled = true; });
      setTimeout(closeReportSheet, 2600);
    }, function (e) {
      if (settled) return;
      settled = true;
      clearTimeout(guard);
      send.disabled = false;
      prSay(box, e && e.offline
        ? "البلاغ ما اتبعتش — مش قادر أوصل. اتأكد من النت وجرّب تاني."
        : "البلاغ ما اتبعتش. جرّب تاني بعد شوية، ولو فضل مش بيتبعت ابعتلنا من صفحة «الدعم».", "err");
    });
  }

  function wirePriceReports() {
    document.addEventListener("click", function (e) {
      var b = e.target.closest && e.target.closest("[data-report]");
      if (b) {
        e.preventDefault();
        e.stopPropagation();
        openReportSheet(b.getAttribute("data-report"));
        return;
      }
      if (e.target.closest && e.target.closest("[data-pr-close]")) {
        e.preventDefault();
        closeReportSheet();
      }
    }, true);
    document.addEventListener("submit", function (e) {
      var form = e.target.closest && e.target.closest(".pr-form");
      if (!form) return;
      e.preventDefault();
      sendPriceReport(form);
    }, true);
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && prSheet && !prSheet.hidden) closeReportSheet();
    });
  }

  function paintMenuCounts() {
    var nav = document.getElementById("drawer-nav");
    if (!nav) return;
    var n = favList().length;
    var el = nav.querySelector('[data-count="favs"]');
    if (el) el.textContent = n;
    var link = nav.querySelector('[data-nav="favs"]');
    if (link) link.classList.toggle("is-empty", n === 0);
  }

  /* إعدادات الموقع من اللوحة: أي قسم أو زرار المشرف يخفيه بيختفي من غير نشر جديد */
  var SITE = {};
  function siteHidden(k) { return String(SITE["hide." + k] || "") === "1"; }
  function applySiteSettings() {
    var h = document.documentElement;
    ["prices", "transport", "trains", "news", "support", "install"].forEach(function (k) {
      if (siteHidden(k)) h.setAttribute("data-hide-" + k, "1");
      else h.removeAttribute("data-hide-" + k);
    });
    renderMenu();
  }
  function loadSiteSettings() {
    if (!store || typeof store.loadSiteSettings !== "function") return;
    store.loadSiteSettings().then(function (st) {
      SITE = st || {};
      window.EGY_SITE_SETTINGS = SITE;
      applySiteSettings();
    }, function () {});
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", loadSiteSettings);
  else loadSiteSettings();

  function renderMenu() {
    var nav = document.getElementById("drawer-nav");
    if (!nav) return;
    var ses = store && store.session();
    var admin = !!(store && store.isAdmin && store.isAdmin());
    var out = "";
    MENU.forEach(function (m) {
      if (siteHidden(m.nav)) return;
      out += '<a href="' + esc(m.href) + '" data-nav="' + esc(m.nav) + '">' +
        '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        (ICONS[m.icon] || "") + "</svg><span>" + esc(m.label) + "</span>" +
        (m.count ? '<b class="d-count" data-count="' + m.count + '">0</b>' : "") + "</a>";
    });

    /* الحساب في الدرج بيطابق زر الهيدر بالظبط: تسجيل / حسابي / الإدارة */
    var accLabel = admin ? "الإدارة" : ses ? "حسابي" : "تسجيل";
    var accHref = admin ? "#/admin" : "#/account";
    var accNav = admin ? "admin" : ses ? "account" : "signin";
    out += '<a class="drawer-acc" href="' + accHref + '" data-nav="' + accNav + '">' +
      '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      (admin ? ICON_SHIELD : ICON_USER) + "</svg><span>" + accLabel + "</span></a>";

    if (ses) {
      out += '<button class="drawer-out" id="drawer-out" type="button">' +
        '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3"></path><path d="M10 8l-4 4 4 4"></path><path d="M6 12h9"></path></svg>' +
        "<span>تسجيل خروج</span></button>";
    }

    nav.innerHTML = out;
    var homeLink = document.querySelector(".drawer-home");
    if (homeLink) homeLink.addEventListener("click", function () { closeDrawer(); });

    var outBtn = document.getElementById("drawer-out");
    if (outBtn) outBtn.addEventListener("click", function () {
      closeDrawer();
      doSignOut();
    });
    paintMenuCounts();
  }

  function openDrawer() {
    var d = document.getElementById("drawer");
    var s = document.getElementById("drawer-scrim");
    var b = document.getElementById("menu-open");
    if (!d) return;
    d.hidden = false;
    s.hidden = false;
    requestAnimationFrame(function () {
      d.classList.add("open");
      s.classList.add("open");
    });
    if (b) b.setAttribute("aria-expanded", "true");
    var first = d.querySelector("a");
    if (first) first.focus({ preventScroll: true });
  }

  function closeDrawer() {
    var d = document.getElementById("drawer");
    var s = document.getElementById("drawer-scrim");
    var b = document.getElementById("menu-open");
    if (!d || d.hidden) return;
    d.classList.remove("open");
    s.classList.remove("open");
    if (b) { b.setAttribute("aria-expanded", "false"); }
    setTimeout(function () { d.hidden = true; s.hidden = true; }, 220);
  }

  function wireDrawer() {
    var open = document.getElementById("menu-open");
    var close = document.getElementById("drawer-close");
    var scrim = document.getElementById("drawer-scrim");
    var drawer = document.getElementById("drawer");
    if (open) open.addEventListener("click", openDrawer);
    if (close) close.addEventListener("click", closeDrawer);
    if (scrim) scrim.addEventListener("click", closeDrawer);
    if (drawer) drawer.addEventListener("click", function (e) {
      if (e.target.closest("a")) closeDrawer();
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") closeDrawer();
    });
    renderMenu();
  }

  /* ---------- زرار الحساب في الهيدر ---------- */

  var ICON_USER = '<circle cx="12" cy="8.5" r="3.7"></circle><path d="M4.5 20c1.2-3.6 4-5.4 7.5-5.4s6.3 1.8 7.5 5.4"></path>';
  var ICON_SHIELD = '<path d="M12 3l7 3v5.5c0 4.3-2.9 7.6-7 9.5-4.1-1.9-7-5.2-7-9.5V6z"></path><path d="M9.3 12.2l1.9 1.9 3.6-3.7"></path>';

  function paintAccountBtn() {
    var btn = document.getElementById("account-btn");
    if (!btn) return;
    var label = document.getElementById("account-label");
    var icon = document.getElementById("account-icon");
    var ses = store && store.session();
    var admin = !!(store && store.isAdmin && store.isAdmin());
    if (admin) {
      btn.setAttribute("href", "#/admin");
      btn.setAttribute("title", "لوحة التحكم");
      btn.setAttribute("aria-label", "لوحة التحكم");
      if (label) label.textContent = "الإدارة";
      if (icon) icon.innerHTML = ICON_SHIELD;
    } else if (ses) {
      btn.setAttribute("href", "#/account");
      btn.setAttribute("title", "حسابي");
      btn.setAttribute("aria-label", "حسابي");
      if (label) label.textContent = "حسابي";
      if (icon) icon.innerHTML = ICON_USER;
    } else {
      btn.setAttribute("href", "#/account");
      btn.setAttribute("title", "تسجيل الدخول أو حساب جديد");
      btn.setAttribute("aria-label", "تسجيل");
      if (label) label.textContent = "تسجيل";
      if (icon) icon.innerHTML = ICON_USER;
    }
  }

  function doSignOut() {
    if (store) store.signOut();
    paintAccountBtn();
    renderMenu();
    route();
  }

  /* ---------- صفحة الحساب ---------- */

  function authField(label, name, type, placeholder, dir) {
    return "<label>" + label + '<input name="' + name + '" type="' + (type || "text") + '"' +
      (dir ? ' dir="' + dir + '"' : "") +
      (placeholder ? ' placeholder="' + esc(placeholder) + '"' : "") + "></label>";
  }

  /* Supabase بيرجّع توكنات التأكيد في الـ fragment: #access_token=…&refresh_token=…&type=signup
     أو خطأ: #error=…&error_description=… */
  var authNotice = null;

  function handleAuthFragment() {
    var h = location.hash || "";
    if (h.indexOf("access_token=") === -1 && h.indexOf("error=") === -1) return false;
    var params = {};
    h.replace(/^#/, "").split("&").forEach(function (kv) {
      var i = kv.indexOf("=");
      if (i > 0) params[decodeURIComponent(kv.slice(0, i))] = decodeURIComponent(kv.slice(i + 1).replace(/\+/g, " "));
    });
    if (params.error) {
      authNotice = { kind: "err", message: params.error_description || params.error };
    } else if (params.access_token) {
      var s2 = store.adoptSession(params.access_token, params.refresh_token);
      authNotice = { kind: "ok", why: "confirm", email: (s2 && s2.email) || "" };
    }
    try { history.replaceState(null, "", location.pathname + location.search + "#/account"); }
    catch (e) { location.hash = "#/account"; }
    return true;
  }

  function renderAccount() {
    /* رابط تأكيد بايظ بيظهر رسالته حتى لو فيه جلسة شغالة */
    if (authNotice && authNotice.kind === "err") return renderConfirmError(authNotice.message);
    var ses = store && store.session();
    if (ses) return renderAccountPanel(ses);

    app.innerHTML =
      '<div class="auth">' +
      "<h1>تسجيل</h1>" +
      '<p class="muted">سجل دخول بحسابك، أو اعمل حساب جديد.</p>' +
      '<div class="auth-tabs" role="tablist">' +
      '<button class="auth-tab" type="button" data-mode="in" role="tab" aria-selected="true">دخول</button>' +
      '<button class="auth-tab" type="button" data-mode="up" role="tab" aria-selected="false">إنشاء حساب</button>' +
      "</div>" +
      '<div class="card auth-card" id="auth-body"></div>' +
      "</div>";

    app.querySelector(".auth-tabs").addEventListener("click", function (e) {
      var b = e.target.closest(".auth-tab");
      if (!b) return;
      paintAuth(b.getAttribute("data-mode"));
    });
    paintAuth("in");
  }

  function paintAuth(mode) {
    var body = document.getElementById("auth-body");
    if (!body) return;
    Array.prototype.forEach.call(app.querySelectorAll(".auth-tab"), function (b) {
      b.setAttribute("aria-selected", b.getAttribute("data-mode") === mode ? "true" : "false");
    });

    var isUp = mode === "up";
    body.innerHTML =
      '<form class="auth-form" novalidate>' +
      authField("الإيميل", "email", "email", "name@example.com", "ltr") +
      authField("كلمة السر", "password", "password", "", "ltr") +
      (isUp ? '<p class="auth-hint">٦ حروف على الأقل. بتدخل على طول بعد ما تعمل الحساب.</p>' : "") +
      '<p class="auth-err" id="auth-err" hidden></p>' +
      '<button class="btn btn-primary" type="submit" id="auth-submit">' + (isUp ? "إنشاء حساب" : "دخول") + "</button>" +
      "</form>" +
      (isUp ? "" : '<p class="auth-hint">لو نسيت كلمة السر، اكتب للمسؤول وهو يعمللك واحدة جديدة.</p>');

    var form = body.querySelector("form");
    var err = document.getElementById("auth-err");
    var btn = document.getElementById("auth-submit");

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var email = form.email.value.trim();
      var pass = form.password.value;
      if (!/^\S+@\S+\.\S+$/.test(email)) { err.hidden = false; err.textContent = "اكتب إيميل صحيح"; return; }
      if (pass.length < 6) { err.hidden = false; err.textContent = "كلمة السر ٦ حروف على الأقل"; return; }
      err.hidden = true;
      btn.disabled = true;
      btn.textContent = isUp ? "بيعمل الحساب…" : "بيدخل…";

      var job = isUp ? store.signUp(email, pass) : store.signIn(email, pass);
      job.then(function (r) {
        /* تأكيد الإيميل مقفول: التسجيل بيدخل على طول. لو رجع مطلوب تأكيد، بنوريه الخطوة. */
        if (r && r.needsConfirm) { paintConfirm(r.email); return; }
        authNotice = { kind: "ok", why: isUp ? "signup" : "in" };
        store.refreshAdmin().then(function () {
          paintAccountBtn();
          renderMenu();
          if (store.isAdmin()) { location.hash = "#/admin"; return; }
          renderAccount();
        });
      }, function (e2) {
        btn.disabled = false;
        btn.textContent = isUp ? "إنشاء حساب" : "دخول";
        err.hidden = false;
        err.textContent = e2.message || "حصلت مشكلة، جرب تاني";
      });
    });
  }

  function paintConfirm(email) {
    app.innerHTML =
      '<div class="auth"><div class="card auth-card auth-done">' +
      "<h1>تم إنشاء الحساب</h1>" +
      '<p class="muted">بعتنا رسالة تأكيد على <b dir="ltr">' + esc(email) + "</b>. افتح الرسالة واضغط الرابط، " +
      "وبعدها ارجع هنا وسجل الدخول.</p>" +
      '<div class="ad-actions"><a class="btn btn-primary" id="confirm-back" href="#/account">رجعت أكدت — سجل الدخول</a>' +
      '<a class="btn" href="#/prices">رجوع للأسعار</a></div>' +
      "</div></div>";
    /* لو هو أصلاً على ‎#/account، الهامة مش هتغير فمفيش hashchange — نعيد الرسم بإيدينا */
    var back = document.getElementById("confirm-back");
    if (back) back.addEventListener("click", function (e) {
      e.preventDefault();
      authNotice = null;
      history.replaceState(null, "", location.pathname + location.search + "#/account");
      renderAccount();
    });
  }

  /* بريد مقنّع: أول حرف وبعده نقط — البريد الكامل عمره ما بيترسم */
  function maskEmail(e) {
    var v = String(e || "").trim();
    var at = v.indexOf("@");
    if (at < 1) return "حسابك";
    var local = v.slice(0, at), dom = v.slice(at + 1);
    var head = local.slice(0, 1);
    return head + "•••••@" + dom;
  }

  function renderAccountPanel(ses) {
    var admin = store && store.isAdmin && store.isAdmin();
    var notice = authNotice && authNotice.kind === "ok" ? authNotice : null;
    var confirmed = !!notice && notice.why !== "in";
    var bannerText = notice && notice.why === "confirm"
      ? "تم تأكيد الإيميل — الحساب جاهز."
      : "تم إنشاء الحساب — أنت داخل دلوقتي.";
    var favs = favList().length;
    app.innerHTML =
      '<div class="auth acct-page">' +
      (confirmed ? '<div class="auth-banner ok">' + bannerText + "</div>" : "") +
      "<h1>" + (confirmed ? "أهلاً بيك" : "حسابي") + "</h1>" +
      '<div class="card auth-card acct-card">' +
      '<dl class="acct-facts">' +
      "<div><dt>الإيميل</dt><dd dir=\"ltr\" id=\"acct-email\">" + esc(ses.email || "") + "</dd></div>" +
      '<div><dt>تاريخ الانضمام</dt><dd id="acct-joined">…</dd></div>' +
      '<div><dt>المفضلة</dt><dd><a href="#/favs" id="acct-favs">' + favs + (favs === 1 ? " سعر محفوظ" : " سعر محفوظ") + "</a></dd></div>" +
      '<div><dt>الصلاحية</dt><dd>' + (admin ? "مشرف — لوحة التحكم متاحة" : "مستخدم عادي") + "</dd></div>" +
      "</dl>" +
      (store && store.adminFailed && store.adminFailed() && !admin
        ? '<div class="auth-banner err">مش قادر أتأكد من صلاحية الحساب دلوقتي (مشكلة اتصال). ' +
          'الحساب نفسه مسجل دخول، ولو ده حساب المسؤول هتلاقي زر «الإدارة» بعد ما تحدّث الصفحة والنت يرجع.</div>'
        : "") +
      '<div class="ad-actions">' +
      (admin ? '<a class="btn btn-primary" href="#/admin">افتح لوحة التحكم</a>' : "") +
      '<a class="btn" href="#/settings">إعدادات</a>' +
      '<button class="btn" id="auth-out" type="button">تسجيل الخروج</button>' +
      "</div></div>" +

      '<div class="card auth-card acct-card">' +
      "<h2>تغيير كلمة السر</h2>" +
      '<form class="auth-form acct-pw" id="pw-form" novalidate>' +
      '<label>كلمة السر الحالية<input name="cur" type="password" autocomplete="current-password" required></label>' +
      '<label>كلمة السر الجديدة<input name="nw" type="password" autocomplete="new-password" required></label>' +
      '<label>كلمة السر الجديدة تاني<input name="nw2" type="password" autocomplete="new-password" required></label>' +
      '<p class="auth-err" id="pw-msg" hidden></p>' +
      '<button class="btn btn-primary" type="submit" id="pw-btn">تغيير كلمة السر</button>' +
      "</form></div>" +
      "</div>";

    document.getElementById("auth-out").addEventListener("click", doSignOut);

    /* تاريخ الانضمام والإيميل الرسمي من الجلسة نفسها — مش من أي ملف بيترفع */
    store.me().then(function (u) {
      var j = document.getElementById("acct-joined");
      if (j) j.textContent = u && u.created_at ? fmtDate(String(u.created_at).slice(0, 10)) : "غير متاح";
      var e = document.getElementById("acct-email");
      if (e && u && u.email) e.textContent = u.email;
    }, function () {
      var j = document.getElementById("acct-joined");
      if (j) j.textContent = "غير متاح دلوقتي";
    });

    var f = document.getElementById("pw-form");
    f.addEventListener("submit", function (e) {
      e.preventDefault();
      var msgEl = document.getElementById("pw-msg");
      var btn = document.getElementById("pw-btn");
      function bad(t) {
        msgEl.hidden = false;
        msgEl.className = "auth-err";
        msgEl.textContent = t;
      }
      msgEl.hidden = true;
      var cur = f.cur.value, nw = f.nw.value, nw2 = f.nw2.value;
      if (nw.length < 8) return bad("كلمة السر الجديدة لازم 8 حروف على الأقل");
      if (nw !== nw2) return bad("كلمتين السر الجديدة مش زي بعض");
      btn.disabled = true;
      btn.textContent = "بيحفظ…";
      /* نتأكد من كلمة السر الحالية بتسجيل دخول فعلي، بعدين نغيّر */
      store.signIn(ses.email, cur).then(function () {
        return store.changePassword(nw);
      }).then(function () {
        msgEl.hidden = false;
        msgEl.className = "auth-ok";
        msgEl.textContent = "كلمة السر اتغيرت. استخدمها المرة الجاية.";
        f.reset();
        btn.disabled = false;
        btn.textContent = "تغيير كلمة السر";
        paintAccountBtn();
      }, function (err) {
        var t = (err && err.message) || "";
        if (err && err.needsConfirm) t = "الحساب محتاج تأكيد الإيميل الأول.";
        else if (/غلط|invalid|credential/i.test(t)) t = "كلمة السر الحالية غلط";
        else if (!t) t = "مش قادر أغيّر كلمة السر دلوقتي";
        bad(t);
        btn.disabled = false;
        btn.textContent = "تغيير كلمة السر";
      });
    });
  }

  function renderConfirmError(message) {
    app.innerHTML =
      '<div class="auth"><div class="card auth-card">' +
      '<div class="auth-banner err">رابط التأكيد مش صالح أو انتهت صلاحيته.</div>' +
      "<h1>تأكيد الحساب</h1>" +
      '<p class="muted">' + esc(message || "") + "</p>" +
      '<form class="auth-form" id="resend-form" novalidate>' +
      authField("إيميلك", "email", "email", "name@example.com", "ltr") +
      '<p class="auth-err" id="resend-msg" hidden></p>' +
      '<button class="btn btn-primary" type="submit" id="resend-btn">ابعت رسالة تأكيد جديدة</button>' +
      "</form>" +
      '<p class="auth-hint"><a href="#/account" id="resend-back">رجوع لتسجيل الدخول</a></p>' +
      "</div></div>";

    var back = document.getElementById("resend-back");
    if (back) back.addEventListener("click", function (e) {
      e.preventDefault();
      authNotice = null;
      history.replaceState(null, "", location.pathname + location.search + "#/account");
      renderAccount();
    });

    var form = document.getElementById("resend-form");
    var msg = document.getElementById("resend-msg");
    var btn = document.getElementById("resend-btn");
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var email = form.email.value.trim();
      if (!/^\S+@\S+\.\S+$/.test(email)) { msg.hidden = false; msg.textContent = "اكتب إيميل صحيح"; return; }
      btn.disabled = true;
      btn.textContent = "بيبعت…";
      store.resendConfirmation(email).then(function () {
        msg.hidden = false;
        msg.className = "auth-ok";
        msg.textContent = "بعتنالك رسالة تأكيد جديدة على " + email + ". افتحها واضغط الرابط.";
        btn.disabled = false;
        btn.textContent = "ابعت رسالة تأكيد جديدة";
      }, function (er) {
        msg.hidden = false;
        msg.className = "auth-err";
        msg.textContent = er.message || "مش قادر أبعت الرسالة دلوقتي";
        btn.disabled = false;
        btn.textContent = "ابعت رسالة تأكيد جديدة";
      });
    });
  }

  function renderAdminGate(kind) {
    if (kind === "out") {
      app.innerHTML =
        '<div class="auth"><div class="card auth-card">' +
        "<h1>محتاج تسجيل دخول</h1>" +
        '<p class="muted">لوحة التحكم للمسؤول بس. سجل دخول الأول.</p>' +
        '<div class="ad-actions"><a class="btn btn-primary" href="#/account">تسجيل الدخول</a>' +
        '<a class="btn" href="#/prices">رجوع للأسعار</a></div></div></div>';
      return;
    }
    if (kind === "unknown") {
      app.innerHTML =
        '<div class="auth"><div class="card auth-card">' +
        "<h1>مش قادر أتأكد من صلاحية الحساب</h1>" +
        '<p class="muted">مشكلة اتصال بقاعدة البيانات. الحساب نفسه مسجل دخول، جرّب تاني.</p>' +
        '<div class="ad-actions"><button class="btn btn-primary" id="gate-retry" type="button">جرّب تاني</button>' +
        '<a class="btn" href="#/prices">رجوع للأسعار</a></div></div></div>';
      var rb = document.getElementById("gate-retry");
      if (rb) rb.addEventListener("click", function () {
        rb.disabled = true;
        rb.textContent = "بيحاول…";
        store.refreshAdmin().then(function () { paintAccountBtn(); renderMenu(); route(); });
      });
      return;
    }
    if (kind === "checking") {
      app.innerHTML =
        '<div class="auth"><div class="card auth-card">' +
        "<h1>لحظة…</h1>" +
        '<p class="muted">بنتأكد من صلاحية الحساب.</p></div></div>';
      return;
    }
    app.innerHTML =
      '<div class="auth"><div class="card auth-card">' +
      "<h1>مش مصرح</h1>" +
      '<p class="muted">الحساب ده مش حساب مسؤول، فلوحة التحكم مش متاحة ليه.</p>' +
      '<div class="ad-actions"><button class="btn" id="gate-out" type="button">تسجيل الخروج</button>' +
      '<a class="btn" href="#/prices">رجوع للأسعار</a></div></div></div>';
    document.getElementById("gate-out").addEventListener("click", doSignOut);
  }

  /* ---------- حالة الاتصال (نسخة محفوظة) ---------- */

  function setOfflineNote(on) {
    var el = document.getElementById("offline-note");
    if (!el) return;
    el.hidden = !on;
  }

  function wireConnection() {
    /* حالة الاتصال مجهولة لحد ما نعرف حاجة مؤكدة: الشريط بيظهر بس لو الجهاز
       نفسه بيقول إنه أوفلاين، أو لما طلب فعلي يفشل على مستوى الشبكة. */
    if (navigator.onLine === false) setOfflineNote(true);
    window.addEventListener("offline", function () { setOfflineNote(true); });
    window.addEventListener("online", function () { setOfflineNote(false); refreshPublic(true); });
  }

  /* ---------- زر التثبيت ----------
     الزر ظاهر دايمًا (إلا جوه التطبيق المثبّت). لو المتصفح عرض نافذة التثبيت بنستخدمها،
     ولو ما عرضهاش (متصفحات جوّه تطبيقات زي واتساب، أو iOS) بنشرح له خطوات التثبيت من متصفحه. */

  var deferredInstall = null;

  /* الحدث beforeinstallprompt بيتمسك من سكريبت inline في <head> قبل تحميل app.js،
     فمش بيضيع لو اتأخر تحميل الملفات. window.__bip هو المصدر الأساسي،
     وdeferredInstall احتياطي لو الليسنر اللي هنا هو اللي مسك الحدث. */
  function installPrompt() {
    return window.__bip || deferredInstall || null;
  }

  function takeInstallPrompt() {
    var p = installPrompt();
    try { window.__bip = null; } catch (e) {}
    deferredInstall = null;
    return p;
  }

  /* التطبيق متثبت أصلًا؟ standalone بتغطي الحالة اللي هو فاتح فيها كتطبيق،
     وgetInstalledRelatedApps بتغطي إنه متثبت من متصفح تاني أو من زيارة قديمة. */
  function isInstalledApp() {
    if (isStandalone()) return Promise.resolve(true);
    try {
      if (navigator.getInstalledRelatedApps) {
        return navigator.getInstalledRelatedApps().then(function (apps) {
          return !!(apps && apps.length);
        }, function () { return false; });
      }
    } catch (e) {}
    return Promise.resolve(false);
  }

  function isStandalone() {
    try {
      return (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) ||
        navigator.standalone === true;
    } catch (e) { return false; }
  }

  function installEnv() {
    var ua = navigator.userAgent || "";
    var isIOS = /iPad|iPhone|iPod/i.test(ua) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    var isSamsung = /SamsungBrowser/i.test(ua);
    var isInApp = /(WhatsApp|Instagram|FBAN|FBAV|FB_IAB|Line\/|Twitter|Snapchat|Pinterest|MicroMessenger|TikTok|musical_ly)/i.test(ua);
    var isAndroid = /Android/i.test(ua);
    var isChrome = /Chrome\/\d+/i.test(ua) && !isSamsung && !/EdgA|OPR\/|YaBrowser/i.test(ua);
    return { isIOS: isIOS, isSamsung: isSamsung, isInApp: isInApp, isAndroid: isAndroid, isChrome: isChrome };
  }

  function installSteps() {
    var e = installEnv();
    if (e.isInApp) {
      return e.isIOS
        ? { body: "إنت فاتح الموقع جوّه تطبيق تاني، والتطبيق ده مش بيسمح بالتثبيت من جوّه.",
            path: "اضغط زر المشاركة ← «فتح في Safari»، وبعدين ثبّت من هناك." }
        : { body: "إنت فاتح الموقع جوّه تطبيق تاني، والتطبيق ده مش بيسمح بالتثبيت من جوّه.",
            path: "اضغط النقط الثلاثة فوق ← «فتح في المتصفح» أو «فتح في Chrome»، وبعدين ثبّت من هناك." };
    }
    if (e.isIOS) {
      return { body: "التثبيت على الآيفون بيتم من قايمة المشاركة في Safari.",
        path: "اضغط زر المشاركة (المربع اللي فيه سهم لفوق) ← «إضافة إلى الشاشة الرئيسية» ← «إضافة»." };
    }
    if (e.isSamsung) {
      return { body: "التثبيت من Samsung Internet بيتم من قايمة المتصفح.",
        path: "اضغط الثلاث شرط تحت ← «إضافة صفحة إلى» ← «الشاشة الرئيسية»." };
    }
    if (e.isAndroid && e.isChrome) {
      return { body: "التثبيت من Chrome بيتم من قايمة المتصفح.",
        path: "اضغط النقط الثلاثة فوق ← «تثبيت التطبيق» (أو «إضافة إلى الشاشة الرئيسية»)." };
    }
    return { body: "المتصفح ده مش بيعرض التثبيت لوحده، بس تقدر تضيفه من قايمته.",
      path: "من قايمة المتصفح اختار «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية»." };
  }

  function escSheetKey(e) {
    if (e.key === "Escape") closeSheet();
  }

  function closeSheet() {
    document.removeEventListener("keydown", escSheetKey);
    var sheet = document.getElementById("install-sheet");
    if (!sheet) return;
    sheet.remove();
    document.body.classList.remove("ad-noscroll");
  }

  /* زر «تثبيت» جوه الورقة: لو المتصفح عرض نافذة التثبيت بنستخدمها،
     ولو ما عرضهاش (متصفح جوّه تطبيق، أو iOS) بنوّضح خطوات التثبيت اليدوي اللي في نفس الورقة
     بدل ما الزرار يفضل ساكت من غير أي رد فعل. */
  function revealSteps() {
    var stepsEl = document.getElementById("install-sheet-steps");
    var help = document.getElementById("install-sheet-help");
    if (!stepsEl) return;
    stepsEl.hidden = false;
    stepsEl.classList.remove("is-hi");
    void stepsEl.offsetWidth; /* إعادة التشغيل عشان التمييز يبان لو اتداس أكتر من مرة */
    stepsEl.classList.add("is-hi");
    if (help) help.textContent = "إخفاء الخطوات";
    try { stepsEl.scrollIntoView({ block: "nearest", behavior: "smooth" }); } catch (e) {}
  }

  /* زر «تثبيت» جوه الورقة: البرومبت الحقيقي لو المتصفح عرضه، وإلا الخطوات اليدوية. */
  function runInstallPrompt() {
    var prompt = takeInstallPrompt();
    if (!prompt) { revealSteps(); return; }
    try {
      prompt.prompt();
      if (prompt.userChoice && prompt.userChoice.then) {
        /* سواء قبِل التثبيت أو قفل النافذة: بنقفل الورقة من غير ما نعرض الخطوات
           اليدوية كأنها فشل. اللي عايز الخطوات بيلاقي «إزاي أثبّت؟» تحت. */
        prompt.userChoice.then(function () { closeSheet(); }, function () { closeSheet(); });
      } else {
        closeSheet();
      }
    } catch (e) {
      revealSteps();
    }
  }

  function paintInstalled() {
    var note = document.querySelector(".install-sheet-note");
    var inst = document.getElementById("install-sheet-install");
    var help = document.getElementById("install-sheet-help");
    var steps = document.getElementById("install-sheet-steps");
    var canc = document.getElementById("install-sheet-cancel");
    if (note) note.textContent = "التطبيق متثبت عندك بالفعل — افتحه من أيقونته على الشاشة الرئيسية.";
    if (inst) inst.hidden = true;
    if (help) help.hidden = true;
    if (steps) steps.hidden = true;
    if (canc) canc.textContent = "تمام";
  }

  function openSheet() {
    closeSheet();
    var steps = installSteps();
    var canPrompt = !!installPrompt();
    var wrap = document.createElement("div");
    wrap.className = "install-sheet-wrap";
    wrap.id = "install-sheet";
    wrap.innerHTML =
      '<div class="install-sheet" role="dialog" aria-modal="true" tabindex="-1" aria-labelledby="install-sheet-title">' +
      '<div class="install-sheet-inner">' +
      '<span class="install-sheet-grip" aria-hidden="true"></span>' +
      '<h2 id="install-sheet-title">تثبيت التطبيق</h2>' +
      '<div class="install-sheet-app">' +
      '<img class="install-sheet-icon" src="/assets/icon-192.png" alt="" width="80" height="80" decoding="async">' +
      '<div class="install-sheet-app-text">' +
      "<b>اسعار مصر</b>" +
      '<span class="install-sheet-url" dir="ltr">egyprices.surge.sh</span>' +
      "</div></div>" +
      '<p class="install-sheet-note">التطبيق هيتثبت من المتصفح ويشتغل من غير نت.</p>' +
      '<div class="install-sheet-steps" id="install-sheet-steps"' + (canPrompt ? " hidden" : "") + ">" +
      '<p class="install-sheet-body">' + esc(steps.body) + "</p>" +
      '<p class="install-sheet-path">' + esc(steps.path) + "</p>" +
      "</div>" +
      '<button class="btn btn-primary install-sheet-install" id="install-sheet-install" type="button">تثبيت</button>' +
      '<button class="btn install-sheet-cancel" id="install-sheet-cancel" type="button">إلغاء</button>' +
      '<button class="install-sheet-help" id="install-sheet-help" type="button">' +
      (canPrompt ? "إزاي أثبّت؟" : "إخفاء الخطوات") +
      "</button>" +
      "</div></div>";
    document.body.appendChild(wrap);
    document.body.classList.add("ad-noscroll");
    document.getElementById("install-sheet-cancel").addEventListener("click", closeSheet);
    document.getElementById("install-sheet-install").addEventListener("click", runInstallPrompt);
    document.getElementById("install-sheet-help").addEventListener("click", function () {
      var st = document.getElementById("install-sheet-steps");
      if (!st) return;
      if (st.hidden) { revealSteps(); }
      else { st.hidden = true; this.textContent = "إزاي أثبّت؟"; }
    });
    wrap.addEventListener("click", function (e) { if (e.target === wrap) closeSheet(); });
    document.addEventListener("keydown", escSheetKey);
    /* التركيز على الورقة نفسها: قارئ الشاشة يعرف إن فيه حوار مفتوح،
       من غير ما زرار التثبيت ياخد إطار تركيز مزعج في الصور واللمس */
    try { document.querySelector(".install-sheet").focus({ preventScroll: true }); } catch (e) {}
    /* لو التطبيق متثبت أصلًا، الورقة بتتحول لرسالة «متثبت عندك» بدل خطوات التثبيت */
    isInstalledApp().then(function (yes) { if (yes) paintInstalled(); });
  }

  function wireInstall() {
    var btn = document.getElementById("install-btn");
    if (!btn) return;

    var installed = false;
    try { installed = localStorage.getItem("egyprices-install-dismissed") === "1"; } catch (e) {}

    /* ظاهر في كل الصفحات، ومخفي بس جوه التطبيق المثبّت */
    btn.hidden = isStandalone() || installed;

    window.addEventListener("beforeinstallprompt", function (e) {
      e.preventDefault();
      deferredInstall = e;
      try { window.__bip = e; } catch (err) {}
      if (!isStandalone()) btn.hidden = false;
    });

    /* الحدث ممكن يكون اتسمى قبل ما app.js يتحمّل؛ السكريبت اللي في <head> بينادي egybip */
    window.addEventListener("egybip", function () { if (!isStandalone()) btn.hidden = false; });

    window.addEventListener("appinstalled", function () {
      deferredInstall = null;
      try { window.__bip = null; } catch (err) {}
      btn.hidden = true;
      try { localStorage.setItem("egyprices-install-dismissed", "1"); } catch (e) {}
    });

    /* الزر بيفتح ورقة التثبيت دايمًا، والنافذة الأصلية بتتفتح من جوه الورقة */
    btn.addEventListener("click", function () { openSheet(); });
  }

  /* ---------- service worker ---------- */

  function registerWorker() {
    if (!("serviceWorker" in navigator)) return;
    var secure = location.protocol === "https:" || location.hostname === "127.0.0.1" ||
      location.hostname === "localhost" || location.hostname === "";
    if (!secure) return;

    /* عميل راجع بكود قديم: العامل الجديد بياخد السيطرة (skipWaiting + clients.claim).
       زمان كنا بنعيد تحميل الصفحة هنا أول ما السيطرة تتغير، وده كان بيعمل دفعة
       تانية كاملة من قراءات قاعدة البيانات (حوالي 150 كيلوبايت) بعد ما الصفحة
       تكون خلصت تحميل، من غير ما المستخدم يطلب حاجة. مفيش داعي لإعادة التحميل:
       الـSW الجديد بيخدم أي تنقل جاي من الكاش الجديد، فالنسخة الجديدة بتوصل مع
       أول فتح/refresh، والصفحة اللي قدام المستخدم بتفضل شغالة ببياناتها الحية. */

    window.addEventListener("load", function () {
      navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).then(function (reg) {
        /* نسأل المتصفح يتحقق من sw.js الجديد فورًا بدل ما يستنى فتحة تانية */
        if (reg && reg.update) reg.update().catch(function () {});
      }).catch(function () {});
    });
  }

  /* ---------- شريط الإشعارات ---------- */

  function dismissedIds() {
    try {
      var a = JSON.parse(localStorage.getItem(LS_DISMISS) || "[]");
      return Array.isArray(a) ? a : [];
    } catch (e) { return []; }
  }

  function dismissNotices(ids) {
    var a = dismissedIds();
    ids.forEach(function (id) { if (a.indexOf(id) === -1) a.push(id); });
    try { localStorage.setItem(LS_DISMISS, JSON.stringify(a.slice(-80))); } catch (e) {}
  }

  function renderTicker(notices) {
    var hostEl = document.getElementById("ticker");
    if (!hostEl) return;
    var gone = dismissedIds();
    var live = (notices || []).filter(function (n) {
      return n && n.active !== false && gone.indexOf(n.id) === -1;
    });
    if (!live.length) { hostEl.hidden = true; hostEl.innerHTML = ""; return; }

    var items = live.map(function (n) {
      var day = String(n.createdAt || "").slice(0, 10);
      return '<span class="ticker-item"><b>' + esc(fmtDate(day)) + "</b>" + esc(n.body) + "</span>";
    }).join("");

    hostEl.innerHTML = '<div class="ticker-inner">' +
      '<span class="ticker-tag">إشعار</span>' +
      '<div class="ticker-view"><div class="ticker-track">' + items + items + "</div></div>" +
      '<button class="ticker-x" id="ticker-x" type="button" aria-label="إغلاق الإشعار" title="إغلاق الإشعار">' +
      '<svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8"></path></svg></button></div>';
    hostEl.hidden = false;

    document.getElementById("ticker-x").addEventListener("click", function () {
      dismissNotices(live.map(function (n) { return n.id; }));
      hostEl.hidden = true;
      hostEl.innerHTML = "";
    });
  }

  /* ---------- theme ---------- */

  var LS_THEME = "egyprices-theme";
  var LS_FS = "egyprices-fs";

  /* المظهر: تلقائي → نهاري → ليلي → تلقائي. التفضيل بيتحفظ زي ما هو،
     والوضع النهائي بيتحسب منه — عشان «تلقائي» يفضل تلقائي بعد إعادة التحميل
     ويمشي على إعداد الجهاز حتى لو اتغير والصفحة مفتوحة. */
  var THEME_ORDER = ["auto", "light", "dark"];
  var THEME_LABEL = { auto: "تلقائي", light: "نهاري", dark: "ليلي" };

  function themePref() {
    var t = "auto";
    try { t = localStorage.getItem(LS_THEME) || "auto"; } catch (e) {}
    return t === "light" || t === "dark" ? t : "auto";
  }

  function systemTheme() {
    try { return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark"; }
    catch (e) { return "dark"; }
  }

  function resolveTheme(pref) {
    return pref === "auto" ? systemTheme() : (pref === "light" ? "light" : "dark");
  }

  function applyTheme(theme) {
    var pref = theme === "light" || theme === "dark" ? theme : "auto";
    var t = resolveTheme(pref);
    document.documentElement.setAttribute("data-theme", t);
    document.documentElement.setAttribute("data-theme-pref", pref);
    var btn = document.getElementById("theme-toggle");
    if (btn) {
      /* الزرار بيورّي الوضع الحالي (أيقونة + كلمة) وكل ضغطة بتنقله للوضع اللي بعده */
      btn.setAttribute("data-theme-state", pref);
      var label = btn.querySelector(".theme-label");
      if (label) label.textContent = THEME_LABEL[pref];
      var nextLabel = THEME_LABEL[THEME_ORDER[(THEME_ORDER.indexOf(pref) + 1) % THEME_ORDER.length]];
      var hint = "المظهر: " + THEME_LABEL[pref] + (pref === "auto" ? " (حسب إعداد الجهاز)" : "") + " — اضغط للتحويل لـ" + nextLabel;
      btn.setAttribute("aria-label", hint);
      btn.setAttribute("title", hint);
    }
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", t === "dark" ? "#0a0f1f" : "#f5f6fb");
    try { localStorage.setItem(LS_THEME, pref); } catch (e) {}
    paintSettingsChoices();
  }

  function wireTheme() {
    var btn = document.getElementById("theme-toggle");
    applyTheme(themePref());
    if (!btn) return;
    btn.addEventListener("click", function () {
      /* تلقائي → نهاري → ليلي → تلقائي */
      var cur = themePref();
      applyTheme(THEME_ORDER[(THEME_ORDER.indexOf(cur) + 1) % THEME_ORDER.length]);
    });
    try {
      var mq = window.matchMedia("(prefers-color-scheme: light)");
      var onChange = function () { if (themePref() === "auto") applyTheme("auto"); };
      if (mq.addEventListener) mq.addEventListener("change", onChange);
      else if (mq.addListener) mq.addListener(onChange);
    } catch (e) {}
  }

  /* حجم الخط: عادي / كبير — بيتطبق فورًا وبيتحفظ */
  function textSizePref() {
    var v = "normal";
    try { v = localStorage.getItem(LS_FS) || "normal"; } catch (e) {}
    return v === "large" ? "large" : "normal";
  }

  function applyTextSize(v) {
    var s2 = v === "large" ? "large" : "normal";
    document.documentElement.setAttribute("data-fs", s2);
    try { localStorage.setItem(LS_FS, s2); } catch (e) {}
    paintSettingsChoices();
  }

  function paintSettingsChoices() {
    var pref = themePref();
    Array.prototype.forEach.call(document.querySelectorAll("[data-theme-choice]"), function (b) {
      b.setAttribute("aria-pressed", b.getAttribute("data-theme-choice") === pref ? "true" : "false");
    });
    var fs = textSizePref();
    Array.prototype.forEach.call(document.querySelectorAll("[data-fs-choice]"), function (b) {
      b.setAttribute("aria-pressed", b.getAttribute("data-fs-choice") === fs ? "true" : "false");
    });
  }

  /* ---------- صفحة الإعدادات ---------- */

  function clearLocalData() {
    var jobs = [];
    try {
      if (window.caches && caches.keys) {
        jobs.push(caches.keys().then(function (ks) {
          return Promise.all(ks.map(function (k) { return caches.delete(k); }));
        }).catch(function () {}));
      }
    } catch (e) {}
    try {
      if (navigator.serviceWorker && navigator.serviceWorker.getRegistrations) {
        jobs.push(navigator.serviceWorker.getRegistrations().then(function (rs) {
          return Promise.all(rs.map(function (r) { return r.unregister(); }));
        }).catch(function () {}));
      }
    } catch (e) {}
    try {
      var ks2 = [];
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (k && k.indexOf("egyprices-") === 0) ks2.push(k);
      }
      ks2.forEach(function (k) { localStorage.removeItem(k); });
    } catch (e) {}
    return Promise.all(jobs);
  }

  function renderSettings() {
    var ses = store && store.session();
    var favs = favList().length;
    app.innerHTML =
      '<div class="prose set-page">' +
      "<h1>إعدادات</h1>" +
      '<p class="muted">كل حاجة هنا بتشتغل فعلًا، وبتتحفظ على الجهاز ده وبتفضل بعد ما تقفل الصفحة.</p>' +

      '<div class="card set-card">' +
      "<h2>المظهر</h2>" +
      '<div class="seg set-seg" role="group" aria-label="المظهر">' +
      '<button type="button" data-theme-choice="auto">تلقائي</button>' +
      '<button type="button" data-theme-choice="light">نهاري</button>' +
      '<button type="button" data-theme-choice="dark">ليلي</button>' +
      "</div>" +
      '<p class="set-note">«تلقائي» بيمشي على إعداد الوضع في جهازك (فاتح أو داكن).</p>' +
      "</div>" +

      '<div class="card set-card">' +
      "<h2>حجم الخط</h2>" +
      '<div class="seg set-seg" role="group" aria-label="حجم الخط">' +
      '<button type="button" data-fs-choice="normal">عادي</button>' +
      '<button type="button" data-fs-choice="large">كبير</button>' +
      "</div>" +
      '<p class="set-note">بيكبّر نص الأسعار والصفحات، والأرقام الكبيرة بتكبر معاها.</p>' +
      "</div>" +

      '<div class="card set-card">' +
      "<h2>التطبيق</h2>" +
      '<div class="set-row">' +
      "<div><b>تثبيت على الشاشة الرئيسية</b>" +
      '<span class="set-note">يفتح زي أي تطبيق، والأسعار بتفضل متاحة من غير نت.</span></div>' +
      '<button class="btn btn-primary" id="set-install" type="button">تثبيت</button>' +
      "</div>" +
      '<div class="set-row">' +
      "<div><b>مسح البيانات المحفوظة</b>" +
      '<span class="set-note">يشيل الكاش والمفضلة وإعدادات الجهاز، وهتسجل الدخول تاني. حسابك نفسه مش بيتأثر.</span></div>' +
      '<button class="btn" id="set-clear" type="button">مسح</button>' +
      "</div>" +
      '<p class="set-msg" id="set-msg" hidden role="status" aria-live="polite"></p>' +
      "</div>" +

      '<div class="card set-card">' +
      "<h2>صفحات</h2>" +
      '<div class="set-links">' +
      '<a class="btn" href="#/about">المنهجية</a>' +
      '<a class="btn" href="#/sources">المصادر</a>' +
      '<a class="btn" href="#/favs">المفضلة (' + favs + ")</a>" +
      (ses ? '<a class="btn" href="#/account">حسابي</a>' : "") +
      "</div></div>" +
      "</div>";

    paintSettingsChoices();

    Array.prototype.forEach.call(document.querySelectorAll("[data-theme-choice]"), function (b) {
      b.addEventListener("click", function () { applyTheme(b.getAttribute("data-theme-choice")); });
    });
    Array.prototype.forEach.call(document.querySelectorAll("[data-fs-choice]"), function (b) {
      b.addEventListener("click", function () { applyTextSize(b.getAttribute("data-fs-choice")); });
    });

    var ins = document.getElementById("set-install");
    if (ins) ins.addEventListener("click", function () { openSheet(); });

    var clr = document.getElementById("set-clear");
    if (clr) clr.addEventListener("click", function () {
      var msgEl = document.getElementById("set-msg");
      if (clr.getAttribute("data-confirm") !== "1") {
        clr.setAttribute("data-confirm", "1");
        clr.textContent = "متأكد؟ اضغط تاني";
        if (msgEl) {
          msgEl.hidden = false;
          msgEl.textContent = "هيتشال الكاش والمفضلة وإعدادات الجهاز، والصفحة هتعيد التحميل.";
        }
        return;
      }
      clr.disabled = true;
      clr.textContent = "بيمسح…";
      clearLocalData().then(function () {
        try { location.href = "/"; } catch (e) {}
        setTimeout(function () { location.reload(); }, 200);
      });
    });
  }

  /* ---------- home ---------- */

  function matches(p, q) {
    if (!q) return true;
    var hay = (p.name + " " + p.group + " " + p.sourceName + " " +
      (CAT_NAME[p.category] || "") + " " + (p.reference || "") + " " +
      (p.valueMin != null ? p.valueMin + " " + p.valueMax + " " : "") +
      String(p.value) + " " + (p.note || ""));
    /* البحث بيمشي على التطبيع العربي + مرادفات البحث (دجاج/فراخ، بطاطا/بطاطس…) */
    var S = window.EGY_SEARCH;
    if (S && typeof S.match === "function") return S.match(hay, q);
    return hay.toLowerCase().indexOf(q.toLowerCase()) !== -1;
  }

  /* ترتيب أبجدي عربي: يتجاهل «ال» التعريف والهمزات والتشكيل وة/ه وى/ي،
     وبيرتّب على أول حرف من اسم الصنف بترتيب الحروف العربية. */
  var AR_ORDER = "ابتثجحخدذرزسشصضطظعغفقكلمنهوي";
  function arKey(name) {
    var S = window.EGY_SEARCH;
    var t = S && typeof S.norm === "function" ? S.norm(name) : String(name || "").toLowerCase();
    t = t.replace(/^ال/, "").replace(/\s+/g, " ").trim();
    return t;
  }
  function arRank(ch) {
    var i = AR_ORDER.indexOf(ch);
    return i < 0 ? 99 : i;
  }
  function arCompare(a, b) {
    var ka = arKey(a), kb = arKey(b);
    var n = Math.min(ka.length, kb.length);
    for (var i = 0; i < n; i++) {
      var ra = arRank(ka.charAt(i)), rb = arRank(kb.charAt(i));
      if (ra !== rb) return ra - rb;
      if (ka.charAt(i) !== kb.charAt(i)) return ka.charAt(i) < kb.charAt(i) ? -1 : 1;
    }
    return ka.length - kb.length;
  }

  function filtered() {
    var q = state.q.trim();
    return D.prices.filter(function (p) {
      if (state.cat !== "all" && p.category !== state.cat) return false;
      if (state.badge !== "all") {
        if (!hasPrice(p)) return false;
        var isOfficial = p.badge === "official";
        var isTamween = p.badge === "tamween";
        if (state.badge === "official" && !isOfficial) return false;
        if (state.badge === "tamween" && !isTamween) return false;
        if (state.badge === "market" && (isOfficial || isTamween)) return false;
      }
      return matches(p, q);
    }).sort(function (a, b) { return arCompare(a.name, b.name); });
  }

  /* الصف اللي آخر تحقق منه أقدم من 3 أيام من أحدث تحقق في الداتا — بنقولها صريحة */
  function staleChip(p) {
    var chk = p.checkedAt || "";
    var newest = newestCheck();
    if (!chk || !newest) return "";
    if (daysBetween(chk, newest) <= 3) return "";
    return '<span class="stale-chip" title="آخر تحقق ' + esc(fmtDate(chk)) + '">مش متحقق</span>';
  }

  function rowHtml(p) {
    return '<tr class="price-row" data-id="' + esc(p.id) + '" tabindex="0" role="link" ' +
      'aria-label="' + esc(p.name + " — " + (hasPrice(p) ? priceText(p) + " " + p.unit : "بانتظار السعر")) + '">' +
      '<td class="c-name">' + starHtml(p.id) +
      '<span class="cname-txt"><span class="nm">' + esc(p.name) + '</span>' +
      '<span class="gp">' + esc(p.group) + "</span></span></td>" +
      '<td class="c-num"><span class="v' + (isRange(p) ? " is-range" : "") + (hasPrice(p) ? "" : " is-pending") + '" data-num-anim>' + priceText(p) + '</span>' +
      (hasPrice(p) ? '<span class="u">' + esc(p.unit) + "</span>" : "") + "</td>" +
      '<td class="c-src">' + esc(shortSource(p)) + "</td>" +
      '<td class="c-date">' + esc(fmtDate(p.sourceDate)) + staleChip(p) + "</td>" +
      '<td class="c-badge">' + badgeOf(p) + basisChip(p) + reportBtn(p) + "</td></tr>";
  }

  function bodyHtml() {
    var items = filtered();
    if (!items.length) {
      return '<tr><td colspan="5"><div class="empty"><strong>مفيش نتائج مطابقة</strong>' +
        "جرّب كلمة تانية، أو شيل الفلاتر من فوق.</div></td></tr>";
    }
    var out = "";
    CATS.forEach(function (c) {
      var group = items.filter(function (p) { return p.category === c.id; });
      if (!group.length) return;
      var catNote = c.id === "food" ? foodPortalNote() : "";
      out += '<tr class="section-row' + (catNote ? " has-note" : "") + '"><td colspan="5">' + esc(c.name) +
        '<span class="n">' + group.length + " سعر</span>" +
        (c.cadence ? '<span class="cad">' + esc(c.cadence) + "</span>" : "") + "</td></tr>";
      if (catNote) out += '<tr class="section-note-row"><td colspan="5">' + catNote + "</td></tr>";
      group.forEach(function (p) { out += rowHtml(p); });
    });
    return out;
  }

  function refresh() {
    var body = document.getElementById("list");
    if (!body) return;
    body.innerHTML = bodyHtml();

    var items = filtered();
    var priced = 0, pend = 0;
    items.forEach(function (p) { if (hasPrice(p)) priced++; else pend++; });
    var line = document.getElementById("count");
    if (line) {
      line.innerHTML = "بيعرض <b>" + priced + "</b> من " + counts().total + " سعر" +
        (pend ? ' · <b class="n-pending">' + pend + "</b> بانتظار السعر" : "");
    }

    var tabs = document.querySelectorAll("#cats .tab");
    Array.prototype.forEach.call(tabs, function (b) {
      b.setAttribute("aria-pressed", b.getAttribute("data-cat") === state.cat ? "true" : "false");
    });
    var segs = document.querySelectorAll("#badges button");
    Array.prototype.forEach.call(segs, function (b) {
      b.setAttribute("aria-pressed", b.getAttribute("data-badge") === state.badge ? "true" : "false");
    });
    var clr = document.getElementById("clear");
    if (clr) clr.classList.toggle("show", state.q.length > 0);
  }

  /* ---------- الصفحة الرئيسية ---------- */
  /* صفحة رئيسية حقيقية: أرقام مختصرة فوق، بحث، أقسام، آخر الأخبار، المفضلة،
     وبعدهم صندوق قصير عن منين الأرقام. كل عنصر بيودّي لحاجة شغالة. */

  /* ---------- آخر الأخبار: حالة صريحة ---------- */
  /* أربع حالات بس: idle · loading · ok · failed.
     «مفيش أخبار منشورة لسه» بتظهر في حالة ok لوحدها، ولما العدد يطلع صفر فعلًا.
     التحميل والفشل ليهم شكل مختلف، عشان محدش يقرا «مفيش أخبار» وهي مش صحيحة. */
  var homeNews = { state: "idle", list: [], count: null, triedAt: 0 };
  var HOME_NEWS_MAX = 10; /* كام مقال يبانوا في «آخر الأخبار» على الرئيسية */
  var homeNewsWatching = false;
  var HOME_NEWS_DELAYS = [900, 2200, 5000];

  function homeNumsHtml() {
    var cells = [
      ["gold-21", "ذهب 21"],
      ["silver-999", "فضة 999"],
      ["petrol-80", "بنزين 80"],
      ["petrol-92", "بنزين 92"],
      ["petrol-95", "بنزين 95"]
    ];
    var out = "";
    cells.forEach(function (pair) {
      var p = BY_ID[pair[0]];
      if (!p || !hasPrice(p)) return;
      var v = (p.value != null && p.value > 0) ? p.value : (p.valueMin || 0);
      var dec = (String(v).split(".")[1] || "").length;
      var finalTxt = priceText(p);
      out += '<a class="home-num" href="#/p/' + esc(p.id) + '" data-count="' + v + '" data-dec="' + dec +
        '" data-final="' + esc(finalTxt) + '">' +
        '<span class="home-num-k">' + esc(pair[1]) + "</span>" +
        '<b class="home-num-v">' + esc(finalTxt) + "</b>" +
        '<span class="home-num-u">' + esc(p.unit) + "</span></a>";
    });
    out += '<a class="home-num is-check" href="#/prices">' +
      '<span class="home-num-k">آخر تحقق</span>' +
      '<b class="home-num-v is-date">' + esc(checkSpan()) + "</b>" +
      '<span class="home-num-u">لكل رقم تاريخه</span></a>';
    return '<div class="home-nums">' + out + "</div>";
  }

  function homeSectionsHtml() {
    var c = counts();
    var tr = window.EGY_TRANSPORT || {};
    var govs = (tr.governorates || []).length;
    var routes = (tr.routes || []).length;
    /* البيانات لسه ما وصلتش: مفيش رقم نعرضه. «…» وهي بتنزل، و«—» لو فشلت —
       عمرها ما تبقى صفر، لأن الصفر رقم غلط مش حالة تحميل. */
    var trReady = !!(window.EGY_TRANSPORT && routes);
    var items = [
      ["#/prices", "الأسعار", c.total, "سعر مسجل", 0],
      ["#/transport", "اسعار المواصلات", trReady ? routes : "…", trReady ? ("خط في " + govs + " محافظة") : "بيتحمّل…", 1],
      ["#/news", "اخبار ومقالات", homeNewsCountText(), "خبر ومقال", 2],
      ["#/about", "المنهجية", "", "إزاي بنصنّف الرقم", 3],
      ["#/sources", "المصادر", "", "كل جهة ومرجعها", 4]
    ];
    return '<div class="home-secs">' + items.map(function (it) {
      return '<a class="home-sec" href="' + it[0] + '" style="--i:' + (it[4] || 0) + '">' +
        '<span class="home-sec-h">' + esc(it[1]) + "</span>" +
        (it[2] === "" ? "" : '<span class="home-sec-n"' + (it[0] === "#/news" ? ' id="home-news-count"' : (it[0] === "#/transport" ? ' id="home-transport-count"' : "")) + ">" + esc(String(it[2])) + "</span>") +
        '<span class="home-sec-s"' + (it[0] === "#/transport" ? ' id="home-transport-sub"' : "") + ">" + esc(it[3]) + "</span></a>";
    }).join("") + "</div>";
  }

  /* نفس صيغة ميتا صفحة الأخبار: نسبي · ساعة 12 · التاريخ كامل */
  function homeWhen(iso) {
    if (window.EGY_NEWS && typeof window.EGY_NEWS.whenHTML === "function") return window.EGY_NEWS.whenHTML(iso);
    return esc(String(iso || "").slice(0, 10));
  }

  /* عدد القسم: «…» وهو بيحمّل، شرطة لو فشل (مش صفر ولا رقم مخترع)، ورقم حقيقي بس لما يوصل */
  function homeNewsCountText() {
    if (homeNews.state === "ok") return String(homeNews.count == null ? 0 : homeNews.count);
    if (homeNews.state === "failed") return "—";
    return "…";
  }

  /* هيكل عظمي بنفس مقاسات الكارت الحقيقي بالظبط: نفس العنصر، نفس الحشو،
     نفس سطرين العنوان والتاريخ — عشان لما الأخبار توصل مفيش أي قفزة في الصفحة. */
  function homeNewsSkelHtml() {
    var out = "";
    for (var i = 0; i < HOME_NEWS_MAX; i++) {
      out += '<div class="home-news-item is-skel" aria-hidden="true">' +
        '<span class="skel skel-t"></span><span class="skel skel-d"></span></div>';
    }
    return '<div class="home-news is-loading" role="status" aria-busy="true">' +
      '<span class="sr-only">بيحمّل آخر الأخبار…</span>' + out + "</div>";
  }

  function homeNewsHtml() {
    if (homeNews.state === "failed") {
      return '<div class="home-news-fail" role="status">' +
        '<p><b>مش قادر أجيب الأخبار دلوقتي</b><span>الأسعار شغالة عادي، الأخبار بس اللي مش راضية تحمّل.</span></p>' +
        '<button class="btn home-news-retry" type="button" id="home-news-retry">جرّب تاني</button>' +
        "</div>";
    }
    if (homeNews.state !== "ok") return homeNewsSkelHtml();
    if (!homeNews.list.length) return '<p class="home-empty">مفيش أخبار منشورة لسه.</p>';
    return '<div class="home-news">' + homeNews.list.map(function (a) {
      var slug = String(a.slug || "");
      if (!slug) return "";
      return '<a class="home-news-item" data-article="' + esc(slug) + '" style="--i:' + homeNews.list.indexOf(a) + '" href="/news/' + encodeURIComponent(slug) + '">' +
        '<span class="home-news-t">' + esc(a.title || "") + "</span>" +
        '<span class="home-news-d">' + homeWhen(a.published_at) + "</span></a>";
    }).join("") + "</div>" +
      '<a class="home-news-all" href="#/news">عرض الكل' +
      (homeNews.count ? " (" + homeNews.count + ")" : "") + " ←</a>";
  }

  /* يرسم البلوك من الحالة الحالية. لو المستخدم مش على الرئيسية، مفيش عنصر
     فالرسم بيعدي بهدوء — والحالة محفوظة لحد ما يرجع. */
  function homeNewsRender() {
    var host = document.getElementById("home-news");
    if (host) {
      host.innerHTML = homeNewsHtml();
      /* زر «جرّب تاني» بيتولد مع كارت الفشل نفسه، فالربط بيحصل هنا مش في رسم الصفحة */
      var rb = host.querySelector("#home-news-retry");
      if (rb) rb.addEventListener("click", function () { homeNewsLoad(); });
      wireHomeNews();
    }
    var cnt = document.getElementById("home-news-count");
    if (cnt) cnt.textContent = homeNewsCountText();
  }

  /* تحميل الأخبار بمحاولات متباعدة، وبعدها حالة فشل صريحة.
     أي محاولة تنجح بترسم البلوك فورًا من غير ريفريش. */
  function homeNewsLoad() {
    if (homeNews.state === "loading") return Promise.resolve(false);
    if (!(store && store.configured && store.configured() && store.loadArticles)) {
      homeNews.state = "failed";
      homeNews.triedAt = Date.now();
      homeNewsRender();
      return Promise.resolve(false);
    }
    homeNews.state = "loading";
    homeNews.triedAt = Date.now();
    homeNewsRender();
    var attempt = 0;
    function go() {
      attempt++;
      return (store.articlesShared || store.loadArticles)({ kind: "all", limit: 100, offset: 0 }).then(function (rows) {
        var list = rows || [];
        homeNews.list = list.slice(0, HOME_NEWS_MAX);
        homeNews.count = list.length;
        homeNews.state = "ok";
        homeNewsRender();
        return true;
      }, function (e) {
        var more = attempt <= HOME_NEWS_DELAYS.length && !(store.retriable && !store.retriable(e));
        if (more) {
          var wait = HOME_NEWS_DELAYS[attempt - 1];
          return new Promise(function (res) { setTimeout(res, wait); }).then(go);
        }
        homeNews.state = "failed";
        homeNewsRender();
        return false;
      });
    }
    return go();
  }

  /* محاولة كمان لما التاب يرجع للشاشة أو النت يرجع — بس لو الحالة فشل.
     بيتسجل مرة واحدة في عمر الصفحة. */
  function homeNewsWatch() {
    if (homeNewsWatching) return;
    homeNewsWatching = true;
    function again() { if (homeNews.state === "failed") homeNewsLoad(); }
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "visible") again();
    });
    window.addEventListener("online", again);
  }

  function homeFavsHtml() {
    var ids = favList();
    if (!ids.length) {
      return '<p class="home-empty">لسه مفيش حاجة في المفضلة — اضغط النجمة جنب أي سعر أو أي خط مواصلات، وهتلاقيه هنا.</p>';
    }
    var prods = ids.filter(function (x) { return String(x).indexOf("t:") !== 0; })
      .map(function (id) { return BY_ID[id]; }).filter(Boolean);
    var routeIds = ids.filter(function (x) { return String(x).indexOf("t:") === 0; })
      .map(function (x) { return String(x).slice(2); });
    var routes = routeFavs(routeIds);
    var out = "";
    prods.forEach(function (p) {
      out += '<a class="home-fav" href="#/p/' + esc(p.id) + '">' +
        '<span class="home-fav-n">' + esc(p.name) + "</span>" +
        '<b class="home-fav-v">' + priceText(p) + "</b></a>";
    });
    routes.forEach(function (r) {
      out += '<a class="home-fav" href="#/transport">' +
        '<span class="home-fav-n">' + esc(routeName(r)) + "</span>" +
        '<b class="home-fav-v">' + esc(routeFareText(r)) + "</b></a>";
    });
    return '<div class="home-favs">' + out + "</div>";
  }

  /* العنوان كلمات كاملة بس — ممنوع تقطيع الحروف عشان تشكيل العربي يفضل سليم */
  function heroTitleHtml() {
    var words = ["منصة", "مصرية", "للأسعار،", "كل", "رقم", "بمصدره", "وتاريخه"];
    var out = '<h1 class="hm-h1" data-words="1">';
    words.forEach(function (w, i) {
      out += '<span class="hm-w" style="--i:' + i + '">' + esc(w) + "</span> ";
    });
    return out + "</h1>";
  }


  /* ---------- حركة الصفحة الرئيسية ---------- */
  /* كله CSS + IntersectionObserver. مفيش مكتبات، ومفيش حاجة مخفية قبل الجافاسكريبت:
     العناصر ظاهرة في الـHTML، والكلاس هو اللي بيشغّل الحركة. */

  function fmtCount(n, dec) {
    return new Intl.NumberFormat("en-US", {
      minimumFractionDigits: dec, maximumFractionDigits: dec
    }).format(n);
  }

  function countUp(el) {
    /* عقدة الرقم بس هي اللي بنكتب فيها. لو العنصر فيه أطفال (زي خلية فيها
       اسم ورقم ووحدة) ومفيش عقدة .home-num-v، مش بنعدّ خالص — ما نلمسش محتواه. */
    var b = el.querySelector(".home-num-v");
    if (!b) {
      if (el.children && el.children.length === 0) b = el;
      else return;
    }
    if (!b) return;
    var finalTxt = el.getAttribute("data-final") || b.textContent;
    var target = Number(el.getAttribute("data-count")) || 0;
    var dec = Number(el.getAttribute("data-dec")) || 0;
    if (!target) { b.textContent = finalTxt; return; }
    var t0 = 0;
    function frame(t) {
      if (!t0) t0 = t;
      var k = Math.min(1, (t - t0) / 620);
      var e = 1 - Math.pow(1 - k, 3);
      b.textContent = k >= 1 ? finalTxt : fmtCount(target * e, dec);
      if (k < 1) requestAnimationFrame(frame);
    }
    b.textContent = fmtCount(0, dec);
    requestAnimationFrame(frame);
  }


  /* ---------- حركة كل الصفحات ---------- */
  var motionIO = null;

  function motionAllowed() {
    return !(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }

  /* العنوان كلمات كاملة، مرة واحدة للصفحة */
  function wrapHeadlineWords(h1) {
    if (!h1 || h1.getAttribute("data-words") === "1") return;
    var text = String(h1.textContent || "").trim();
    if (!text) return;
    var words = text.split(/\s+/);
    if (words.length < 2) return;
    h1.innerHTML = words.map(function (w, i) {
      return '<span class="hm-w" style="--i:' + i + '">' + esc(w) + "</span>";
    }).join(" ");
    h1.setAttribute("data-words", "1");
    h1.classList.add("hm-on");
  }

  /* الحركة على مستوى الصفحة: انتقال هادي + كلمات العنوان + كروت بتطلع + عدّاد الأرقام الملخّصة.
     سقف صارم: 20 عنصر لكل صفحة، ومفيش أي مراقب على صفوف الجداول. */

  /* ---------- حركة الأرقام نفسها ---------- */
  /* رقم واحد لكل صف بيتلّف بمراقب واحد مشترك. مفيش عدّاد هنا: الرقم مقروء من أول لحظة،
     وبيتزح 6px ويظهر في 280ms مرة واحدة بس. سقف 10 أرقام متحركة في نفس اللحظة. */
  var numIO = null, numQueue = [], numActive = 0, NUM_MAX = 10;

  function pumpNums() {
    while (numActive < NUM_MAX && numQueue.length) {
      var el = numQueue.shift();
      if (!el || !el.isConnected) continue;
      numActive++;
      el.classList.add("num-in");
      (function () {
        setTimeout(function () { numActive = Math.max(0, numActive - 1); pumpNums(); }, 320);
      })();
    }
  }

  function observeNums() {
    var list = app.querySelectorAll("[data-num-anim]");
    if (!list.length) return;
    if (!("IntersectionObserver" in window)) {
      Array.prototype.forEach.call(list, function (el) { el.classList.add("num-in"); });
      return;
    }
    if (!numIO) {
      numIO = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (!en.isIntersecting) return;
          numIO.unobserve(en.target);
          numQueue.push(en.target);
        });
        pumpNums();
      }, { threshold: 0.4 });
    }
    Array.prototype.forEach.call(list, function (el) {
      if (el.getAttribute("data-num-watched") === "1") return;
      el.setAttribute("data-num-watched", "1");
      numIO.observe(el);
    });
  }

  function pageMotion() {
    if (!app || !motionAllowed()) return;

    app.classList.remove("page-in");
    void app.offsetWidth;
    app.classList.add("page-in");

    Array.prototype.forEach.call(app.querySelectorAll("h1"), wrapHeadlineWords);

    var nodes = [];
    var sel = ".card, .table-card, .home-num, .home-sec, .home-news-item, .home-fav, .news-card, .detail-card, .side-card, .ad-card, .tr-hero";
    Array.prototype.forEach.call(app.querySelectorAll(sel), function (el) {
      if (nodes.length < 20) nodes.push(el);
    });
    var counters = [];
    Array.prototype.forEach.call(app.querySelectorAll("[data-count]"), function (el) {
      if (counters.length < 8) counters.push(el);
    });

    if (!("IntersectionObserver" in window)) {
      nodes.forEach(function (el) { el.classList.add("is-in"); });
      counters.forEach(countUp);
      return;
    }
    if (motionIO) motionIO.disconnect();
    motionIO = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        var el = en.target;
        el.classList.add("is-in");
        if (el.hasAttribute("data-count")) countUp(el);
        motionIO.unobserve(el);
      });
    }, { threshold: 0.25 });
    nodes.forEach(function (el) { motionIO.observe(el); });
    counters.forEach(function (el) { if (nodes.indexOf(el) < 0) motionIO.observe(el); });
    observeNums();
  }

  function homeMotion() {
    pageMotion();
    if (!app) return;
    var reduce = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    var hero = app.querySelector(".home-hero");
    var tiles = app.querySelectorAll(".home-num");
    var cards = app.querySelectorAll(".home-sec, .home-news-item, .home-fav");
    if (reduce) return;

    if (hero) hero.classList.add("hm-on");

    var io = ("IntersectionObserver" in window) ? new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        var el = en.target;
        el.classList.add("is-in");
        if (el.classList.contains("home-num") && !el.classList.contains("is-check")) countUp(el);
        io.unobserve(el);
      });
    }, { threshold: 0.3 }) : null;

    Array.prototype.forEach.call(tiles, function (el) {
      if (io) io.observe(el); else { el.classList.add("is-in"); if (!el.classList.contains("is-check")) countUp(el); }
    });
    Array.prototype.forEach.call(cards, function (el) {
      if (io) io.observe(el); else el.classList.add("is-in");
    });
  }

  function wireHomeNews() {
    [].slice.call(app.querySelectorAll(".home-news-item[data-article]")).forEach(function (a) {
      if (a.getAttribute("data-wired") === "1") return;
      a.setAttribute("data-wired", "1");
      a.addEventListener("click", function (e) {
        if (!window.EGY_NEWS || typeof window.EGY_NEWS.openArticle !== "function") return;
        e.preventDefault();
        window.EGY_NEWS.openArticle(a.getAttribute("data-article"), true);
      });
    });
  }

  /* فيديو تعريفي داخل الصفحة — بعرض محتوى الموقع نفسه (مش max-width ثابت)،
     16:9، بوستر خفيف، وبيتشغّل لما يبان في الشاشة بس. */
  function introHtml(slug, label) {
    return '<section class="ep-intro" aria-label="' + esc(label) + '">' +
      '<video class="ep-intro__v" poster="/assets/intro/' + slug + '-poster.jpg" width="960" height="540" ' +
      'muted playsinline loop preload="none" disablepictureinpicture>' +
      '<source src="/assets/intro/' + slug + '.webm" type="video/webm">' +
      '<source src="/assets/intro/' + slug + '.mp4" type="video/mp4">' +
      "</video></section>";
  }

  function wireIntro() {
    var vids = [].slice.call(app.querySelectorAll(".ep-intro__v"));
    if (!vids.length) return;
    var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)");
    vids.forEach(function (v) {
      if (v.getAttribute("data-wired") === "1") return;
      v.setAttribute("data-wired", "1");
      v.addEventListener("error", function () {
        v.style.display = "none";
        var img = document.createElement("img");
        img.src = v.getAttribute("poster") || "";
        img.alt = "";
        img.className = "ep-intro__img";
        if (v.parentNode) v.parentNode.appendChild(img);
      });
      if (reduce && reduce.matches) return;
      if (!("IntersectionObserver" in window)) { v.play().catch(function () {}); return; }
      var io = new IntersectionObserver(function (es) {
        es.forEach(function (e) {
          if (e.isIntersecting) { v.play().catch(function () {}); } else { try { v.pause(); } catch (x) {} }
        });
      }, { threshold: 0.25 });
      io.observe(v);
    });
  }

  function renderHomePage() {
    app.innerHTML =
      '<section class="home-hero">' +
      '<p class="eyebrow">اسعار مصر - Egy Prices</p>' +
      heroTitleHtml() +
      '<p class="home-lede">الوقود والكهرباء والغاز والخبز ومواد البناء والغذاء والذهب، وأجرة المواصلات في المحافظات.</p>' +
      "</section>" +

      introHtml("egyprices-intro-opt1", "نظرة سريعة على اسعار مصر") +

      '<form class="home-search" id="home-search" role="search">' +
      '<input id="home-q" type="search" autocomplete="off" placeholder="دوّر على سعر: بنزين، أرز، أسمنت…" aria-label="ابحث عن سعر">' +
      '<button type="submit" class="btn btn-primary">دوّر</button>' +
      "</form>" +

      homeNumsHtml() +

      introHtml("egyprices-intro-opt2", "لوحة أسعار حية — نظرة سريعة على اسعار مصر") +

      '<h2 class="home-h2">أقسام الموقع</h2>' +
      homeSectionsHtml() +

      '<h2 class="home-h2">آخر الأخبار</h2>' +
      '<div id="home-news">' + homeNewsHtml() + "</div>" +

      '<h2 class="home-h2">المفضلة</h2>' +
      homeFavsHtml() +

      '<div class="home-rule card">' +
      '<p><b>«رسمي»</b> صادر بقرار أو نشرة حكومية، و<b>«سوقي»</b> متوسط منشور مش سعر ملزم. ولو مفيش مصدر موثق بنكتب «بانتظار السعر» بدل ما نخمّن.</p>' +
      '<p class="home-links"><a href="#/about">المنهجية</a> · <a href="#/sources">المصادر</a></p>' +
      "</div>" +

      '<p class="home-note">الأرقام للاسترشاد فقط، مش سعر ملزم في تعامل تجاري ولا نصيحة شراء.</p>';

    wireHomeNews();
    wireIntro();

    var form = document.getElementById("home-search");
    if (form) form.addEventListener("submit", function (e) {
      e.preventDefault();
      var v = String(document.getElementById("home-q").value || "").trim();
      location.hash = v ? "#/prices?q=" + encodeURIComponent(v) : "#/prices";
    });

    homeMotion();

    homeNewsWatch();
    if (homeNews.state === "failed" && Date.now() - homeNews.triedAt > 20000) homeNewsLoad();
    else if (homeNews.state === "idle") homeNewsLoad();
  }


  /* بيانات الأقسام الثقيلة بتتحمّل عند فتح القسم بس — والأوفلاين بيرجع للنسخة المخزّنة */
  /* كل نداء بيرسم قسم بياخد رقم دور. اللي بيرجع بعد ما المستخدم ساب القسم
     بيتجاهل نفسه، بدل ما يرسم فوق الصفحة اللي هو واقف عليها دلوقتي. */
  var mountSeq = 0;

  function lazyRetryButton() {
    return '<button class="btn" type="button" style="width:auto;display:inline-flex;padding:2px 10px" data-lazy-retry>↻ جرّب تاني</button>';
  }

  function wireLazyRetry(name, run) {
    var b = app.querySelector("[data-lazy-retry]");
    if (!b || b.__lazyWired) return;
    b.__lazyWired = true;
    b.addEventListener("click", function () {
      if (window.EGY_DATA_RETRY) window.EGY_DATA_RETRY(name);
      withData(name, run);
    });
  }

  function dataError(name, run) {
    app.innerHTML = '<div class="prose"><h1>البيانات مش متاحة</h1>' +
      '<p class="muted">القسم ده محتاج تحميل بياناته مرة واحدة. يبان إن النت قطع — جرّب تاني، ولو فضلت واقفة افتح الصفحة بعد ما الاتصال يرجع.</p>' +
      '<p>' + lazyRetryButton() + ' ' +
      '<a class="btn" style="width:auto;display:inline-flex" href="#/">→ الرئيسية</a></p></div>';
    wireLazyRetry(name, run);
  }

  function withData(name, run) {
    if (!window.EGY_LOAD) { run(); return; }
    var seq = ++mountSeq;
    var here = (location.hash || "").split("?")[0];
    app.innerHTML = '<div class="card" style="margin:16px"><p class="muted" style="margin:0">بيتحمّل…</p>' +
      '<p class="muted lazy-slow" hidden style="margin:6px 0 0">الملف لسه بينزل، ولو وقف مكانه ' +
      lazyRetryButton() + '</p></div>';
    wireLazyRetry(name, run);
    /* بعد 4 ثواني بنقول للمستخدم إنه لسه بينزل، من غير ما نلغي التحميل */
    var slow = setTimeout(function () {
      if (seq !== mountSeq) return;
      var el = app.querySelector(".lazy-slow");
      if (el) el.hidden = false;
    }, 4000);
    window.EGY_LOAD(name).then(function (ok) {
      clearTimeout(slow);
      if (seq !== mountSeq) return;
      if ((location.hash || "").split("?")[0] !== here) return;
      if (!ok) { dataError(name, run); return; }
      try {
        run();
      } catch (e) {
        if (window.console && window.console.error) window.console.error("section render failed", name, e);
        dataError(name, run);
      }
    });
  }

  function renderHome() {
    var c = counts();
    var tabs = '<button class="tab" type="button" data-cat="all" aria-pressed="true">كل الأسعار' +
      '<span class="n">' + c.total + "</span></button>";
    CATS.forEach(function (cat) {
      var pend = catPending(cat.id);
      tabs += '<button class="tab" type="button" data-cat="' + esc(cat.id) + '" aria-pressed="false">' +
        esc(cat.name) + '<span class="n">' + catCount(cat.id) + "</span>" +
        (pend ? '<span class="n n-pending" title="بانتظار السعر">+' + pend + "</span>" : "") + "</button>";
    });

    app.innerHTML =
      '<section class="hero">' +
      '<p class="eyebrow">منصة أسعار · بيانات موثقة</p>' +
      "<h1>أسعار مصر الرسمية والسوقية في مكان واحد</h1>" +
      '<p class="lede">كل رقم بمصدره وتاريخه. الرسمي هو ما صدر به قرار أو نشرة من جهة حكومية، ' +
      "والباقي متوسط سوقي معلَّم بوضوح — عشان تعرف الفرق قبل ما تعتمد على أي رقم.</p>" +
      '<div class="kpis">' +
      '<div class="kpi"><b data-count="' + c.total + '" data-dec="0" data-final="' + c.total + '">' + c.total + '</b><span>سعر مسجل</span></div>' +
      '<div class="kpi"><b data-count="' + c.official + '" data-dec="0" data-final="' + c.official + '">' + c.official + '</b><span>رسمي بقرار</span></div>' +
      '<div class="kpi"><b data-count="' + c.market + '" data-dec="0" data-final="' + c.market + '">' + c.market + '</b><span>متوسط سوقي</span></div>' +
      (c.tamween ? '<div class="kpi"><b data-count="' + c.tamween + '" data-dec="0" data-final="' + c.tamween + '">' + c.tamween + '</b><span>تموين</span></div>' : "") +
      '<div class="kpi"><b>' + esc(checkSpan()) + '</b><span>آخر تحقق</span></div>' +
      (c.pending ? '<div class="kpi kpi-pending"><b>' + c.pending + '</b><span>بانتظار السعر</span></div>' : "") +
      "</div></section>" +

      '<div class="toolbar">' +
      '<div class="search">' +
      '<span class="s-icon" aria-hidden="true">' +
      '<svg viewBox="0 0 20 20" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="9" cy="9" r="6"></circle><path d="M13.5 13.5 17 17"></path></svg>' +
      "</span>" +
      '<input id="q" type="search" autocomplete="off" placeholder="ابحث عن سعر: بنزين، أسمنت، أرز…" aria-label="ابحث عن سعر" value="' + esc(state.q) + '">' +
      '<button class="clear" id="clear" type="button" aria-label="مسح البحث">×</button>' +
      "</div>" +
      '<div class="seg" id="badges" role="group" aria-label="تصفية حسب نوع السعر">' +
      '<button type="button" data-badge="all">الكل</button>' +
      '<button type="button" data-badge="official">رسمي</button>' +
      '<button type="button" data-badge="tamween">تموين</button>' +
      '<button type="button" data-badge="market">سوقي</button>' +
      "</div></div>" +

      '<div class="tabs" id="cats" role="group" aria-label="تصفية حسب القسم">' + tabs + "</div>" +
      '<div class="result-line"><span id="count"></span>' +
      "<span>اضغط على أي صف تشوف مصدره كامل</span></div>" +

      '<div class="table-card"><table class="prices"><thead><tr>' +
      "<th>المادة</th><th class=\"num-h\">السعر</th><th>المصدر</th><th>تاريخ المصدر</th><th>النوع</th>" +
      '</tr></thead><tbody id="list"></tbody></table></div>' +

      '<div class="callout"><strong>قاعدة الموقع:</strong> مفيش رقم بيتكتب هنا على إنه «رسمي» غير لو وراه قرار أو نشرة ' +
      "من جهة حكومية. أي رقم تاني مكتوب جنبه <em>متوسط سوقي</em> أو <em>نطاق سوقي</em> لو السعر بيتراوح، " +
      "ومصدره وتاريخه ظاهرين معاه.</div>";

    var input = document.getElementById("q");
    input.addEventListener("input", function () {
      state.q = input.value;
      refresh();
    });

    document.getElementById("clear").addEventListener("click", function () {
      state.q = "";
      input.value = "";
      input.focus();
      refresh();
    });

    document.getElementById("cats").addEventListener("click", function (e) {
      var b = e.target.closest(".tab");
      if (!b) return;
      state.cat = b.getAttribute("data-cat");
      refresh();
    });

    document.getElementById("badges").addEventListener("click", function (e) {
      var b = e.target.closest("button[data-badge]");
      if (!b) return;
      state.badge = b.getAttribute("data-badge");
      refresh();
    });

    document.getElementById("list").addEventListener("click", function (e) {
      var star = e.target.closest(".star");
      if (star) {
        e.preventDefault();
        e.stopPropagation();
        toggleFav(star.getAttribute("data-fav"));
        return;
      }
      var tr = e.target.closest("tr.price-row");
      if (tr) { noteTap(tr); location.hash = "#/p/" + tr.getAttribute("data-id"); }
    });

    document.getElementById("list").addEventListener("keydown", function (e) {
      if (e.key !== "Enter" && e.key !== " " && e.key !== "Spacebar") return;
      var tr = e.target.closest("tr.price-row");
      if (!tr) return;
      e.preventDefault();
      noteTap(tr);
      location.hash = "#/p/" + tr.getAttribute("data-id");
    });

    refresh();
  }

  /* ---------- detail ---------- */

  function provRow(label, value) {
    if (!value) return "";
    return "<div><dt>" + esc(label) + "</dt><dd>" + value + "</dd></div>";
  }

  function relatedHtml(p) {
    var list = D.prices.filter(function (x) {
      return x.category === p.category && x.id !== p.id;
    }).slice(0, 5);
    if (!list.length) return "";
    var out = '<div class="card side-card"><h2>نفس القسم</h2><ul class="rel">';
    list.forEach(function (x) {
      out += '<li><a href="#/p/' + esc(x.id) + '"><span class="rn">' + esc(x.name) + "</span>" +
        '<span class="rv">' + priceText(x) + ' <i class="ru">' + esc(x.unit) + "</i></span></a></li>";
    });
    return out + "</ul></div>";
  }

  function renderDetail(id) {
    var p = BY_ID[id];
    if (!p) {
      app.innerHTML = '<div class="prose"><h1>السعر مش موجود</h1>' +
        '<p class="muted">يمكن الرابط قديم أو الرقم اتشال من القائمة.</p>' +
        '<p><a class="btn" style="width:auto;display:inline-flex" href="#/prices">→ رجوع لكل الأسعار</a></p></div>';
      return;
    }

    app.innerHTML =
      '<div class="detail-top">' +
      '<button class="back-btn" type="button" data-back aria-label="رجوع للصفحة السابقة">' +
      '<span aria-hidden="true">→</span> رجوع</button>' +
      '<nav class="crumbs" aria-label="مسار التنقل">' +
      '<a href="#/prices">الأسعار</a><span class="sep">/</span>' +
      '<a href="#/prices">' + esc(CAT_NAME[p.category] || "") + "</a><span class=\"sep\">/</span>" +
      "<span>" + esc(p.name) + "</span></nav></div>" +

      '<div class="detail-grid">' +
      '<article class="card detail-card">' +
      '<div class="detail-head">' +
      "<div>" +
      "<h1>" + esc(p.name) + "</h1>" +
      '<p class="detail-sub">' + esc(CAT_NAME[p.category] || "") + " · " + esc(p.group) + "</p>" +
      '<p class="detail-badges">' + badgeOf(p) + basisChip(p) +
      ' <span class="muted" style="font-size:13px">' + esc(p.badgeDetail || "") + "</span>" +
      starHtml(p.id) + "</p>" +
      "</div>" +
      (p.officialValue && !officialIsShown(p) ? '<p class="official-note" style="margin:6px 0 0;font-size:12.5px;line-height:1.7;color:var(--muted)">' +
        '<strong>آخر رقم رسمي من البوابة:</strong> ' + esc(String(p.officialValue)) + (p.unit ? " " + esc(p.unit) : "") +
        (p.officialDate ? ' · منشور ' + esc(fmtDate(p.officialDate)) : "") +
        ' — الرقم الرسمي مش السعر اليومي، والسعر اللي فوق من السوق.</p>' : '') +
      '<div class="detail-price"><span data-num-anim class="v' + (isRange(p) ? " is-range" : "") + (hasPrice(p) ? "" : " is-pending") + '">' + priceText(p) + "</span>" +
      (hasPrice(p) ? '<span class="u">' + esc(p.unit) + "</span>" : "") + "</div>" +
      "</div>" +

      '<dl class="prov">' +
      (!hasPrice(p) ? provRow("الحالة", "مسجلة على الموقع وبانتظار سعر موثق — مفيش رقم معروض لحد ما يبقى فيه مصدر") : "") +
      (!hasPrice(p) ? "" : (p.badge === "editorial"
        ? provRow("المصدر", "<strong>بدون مصدر خارجي</strong> — نطاق تحريري")
        : provRow("المصدر", "<strong>" + esc(p.sourceName) + "</strong>"))) +
      (!hasPrice(p) || p.badge === "editorial" ? "" : provRow("تاريخ المصدر", esc(fmtDate(p.sourceDate)))) +
      (!hasPrice(p) || p.badge === "editorial" ? "" : provRow("تاريخ سريان السعر", p.effectiveDate ? esc(fmtDate(p.effectiveDate)) : "")) +
      (!hasPrice(p) || p.badge === "editorial" ? "" : provRow("المرجع", esc(p.reference))) +
      (!hasPrice(p) || p.badge === "editorial" ? "" : provRow("مصادر تأكيد", confirmRowHtml(p))) +
      (isRange(p) ? provRow("مدى السعر", "من " + fmtNum(p.valueMin) + " لـ " + fmtNum(p.valueMax) + " " + esc(p.unit)) : "") +
      provRow("النطاق الجغرافي", esc(p.geography)) +
      provRow(!hasPrice(p) ? "تاريخ التسجيل" : (p.badge === "editorial" ? "تاريخ الإدخال" : "آخر تحقق"), esc(fmtDate(p.checkedAt))) +
      provRow("نوع السعر", !hasPrice(p)
        ? "بانتظار السعر — مسجلة بدون رقم موثق"
        : p.badge === "official"
        ? "رسمي — صادر بقرار أو نشرة من جهة حكومية"
        : p.badge === "tamween"
          ? "سعر مدعّم رسمي على بطاقة التموين — صادر عن وزارة التموين"
        : p.badge === "editorial"
          ? "نطاق تحريري — مش سعر رسمي ومش منقول من مصدر خارجي"
          : "متوسط سوقي — مش سعر رسمي") +
      provRow("ملاحظة", esc(p.note)) +
      "</dl>" +

      (hasPrice(p)
        ? '<div class="callout" style="margin-top:20px">الرقم ده منقول من المصدر المكتوب جنبه بتاريخه. ' +
          "لو لقيت فرق بينه وبين السعر اللي بتدفعه فعلًا، السبب الغالب إن النشرة استرشادية أو إن فيه قرار أحدث.</div>"
        : '<div class="callout" style="margin-top:20px">السلعة دي مسجلة على الموقع من غير سعر، لأن مفيش مصدر موثق ' +
          "نقدر ننسب له رقم. أول ما يبقى فيه قرار أو نشرة أو متوسط منشور، الرقم بيظهر هنا معاه مصدره وتاريخه.</div>") +
      reportedPriceHtml(p) +
      (hasPrice(p) ? '<div class="detail-rep">' + reportBtn(p) + "</div>" : "") +
      "</article>" +

      '<aside class="side">' +
      '<div class="card side-card">' +
      "<h2>مصدر السعر</h2>" +
      (!hasPrice(p)
        ? '<p class="side-src-name">مفيش سعر موثق لسه</p>' +
          '<p class="side-src-meta">السلعة مسجلة، والسعر بيتضاف أول ما يبقى له مصدر</p>' +
          '<p class="side-note">مش بنحط رقم تقديري مكان السعر. أول ما يبقى فيه قرار أو نشرة أو متوسط منشور، الرقم بيظهر هنا معاه مصدره وتاريخه.</p>' +
          '<a class="btn" href="#/prices">كل الأسعار</a>'
        : p.badge === "editorial" || !p.sourceUrl
        ? '<p class="side-src-name">بدون مصدر خارجي</p>' +
          '<p class="side-src-meta">نطاق تحريري — مش منقول من نشرة أو قرار</p>' +
          '<p class="side-note">الرقم ده تقدير تحريري بيتحدّث يدويًا، ومكتوب معاه تاريخ الإدخال: ' +
          esc(fmtDate(p.checkedAt)) + "</p>" +
          '<a class="btn" href="#/prices">كل الأسعار</a>'
        : '<p class="side-src-name">' + esc(p.sourceName) + "</p>" +
          '<p class="side-src-meta">' + esc(hostOf(p.sourceUrl)) + " · " + esc(fmtDate(p.sourceDate)) + "</p>" +
          '<a class="btn btn-primary" href="' + esc(p.sourceUrl) + '" target="_blank" rel="noopener noreferrer">افتح صفحة المصدر ↗</a>' +
          confirmSideHtml(p) +
          '<a class="btn" style="margin-top:8px" href="#/prices">كل الأسعار</a>') +
      "</div>" +
      relatedHtml(p) +
      "</aside></div>";
  }

  /* ---------- about ---------- */

  /* صفحة الدعم: رسالة بسيطة توصل للمشرف، من غير أي بيانات شخصية إجبارية. */
  function renderSupport() {
    app.innerHTML =
      '<div class="prose support-page">' +
      "<h1>الدعم</h1>" +
      '<p class="muted">عندك سؤال أو ملاحظة أو رقم غلط على الموقع؟ اكتبه هنا وهيوصلك للمشرف. ' +
      "تقدر كمان تبعت صورة أو تسجيل صوتي. مش مطلوب اسم ولا إيميل — لو عايز رد، سيب وسيلة تواصل في الخانة الاختيارية.</p>" +
      '<form id="sup-form" class="sup-form" novalidate>' +
      '<label class="sup-label" for="sup-body">رسالتك</label>' +
      '<textarea id="sup-body" name="body" rows="5" maxlength="1000" placeholder="اكتب رسالتك هنا…" required></textarea>' +
      '<label class="sup-label" for="sup-reply">وسيلة تواصل للرد <span class="sup-opt">(اختياري)</span></label>' +
      '<input id="sup-reply" name="replyTo" type="text" maxlength="120" placeholder="إيميل أو تليجرام أو رقم — لو حابب رد">' +
      '<div class="sup-atts">' +
      '<button type="button" class="btn sup-att-btn" id="sup-photo-btn">صورة</button>' +
      '<button type="button" class="btn sup-att-btn" id="sup-voice-btn">تسجيل صوت</button>' +
      '<span class="sup-rec" id="sup-rec" hidden><span class="sup-rec-dot" aria-hidden="true"></span>' +
      '<b id="sup-rec-time">0:00</b><span class="sup-rec-max">/ 1:00</span></span>' +
      "</div>" +
      '<p class="sup-att-hint" id="sup-att-hint">صورة واحدة أو تسجيل صوتي واحد، الاتنين اختياريين. الصورة بتتصغّر تلقائيًا قبل الإرسال.</p>' +
      '<div class="sup-att-list" id="sup-att-list"></div>' +
      '<input id="sup-photo" type="file" accept="image/*" hidden>' +
      '<input class="tr-report-hp" name="website" type="text" tabindex="-1" autocomplete="off" aria-hidden="true">' +
      '<div class="sup-actions"><button type="submit" class="btn btn-primary" id="sup-send">ابعت الرسالة</button>' +
      '<button type="button" class="btn" id="sup-send-text" hidden>ابعت النص لوحده</button></div>' +
      '<p class="sup-msg" id="sup-msg" role="status" aria-live="polite"></p>' +
      "</form></div>";

    var form = document.getElementById("sup-form");
    if (!form) return;

    var msgEl = document.getElementById("sup-msg");
    var sendBtn = document.getElementById("sup-send");
    var sendTextBtn = document.getElementById("sup-send-text");
    var photoBtn = document.getElementById("sup-photo-btn");
    var photoInput = document.getElementById("sup-photo");
    var voiceBtn = document.getElementById("sup-voice-btn");
    var recBox = document.getElementById("sup-rec");
    var recTime = document.getElementById("sup-rec-time");
    var listEl = document.getElementById("sup-att-list");

    var photo = null;   /* {file, url} */
    var voice = null;   /* {file, url} */
    var recorder = null, chunks = [], recTimer = null, recStart = 0, recStream = null;
    var busy = false;

    function setMsg(text, kind) {
      msgEl.className = "sup-msg" + (kind ? " is-" + kind : "");
      msgEl.textContent = text || "";
    }

    function fmtSec(n) {
      var m = Math.floor(n / 60), s = n % 60;
      return m + ":" + (s < 10 ? "0" : "") + s;
    }

    function renderAtts() {
      listEl.innerHTML = "";
      [["photo", photo], ["voice", voice]].forEach(function (pair) {
        var kind = pair[0], item = pair[1];
        if (!item) return;
        var row = document.createElement("div");
        row.className = "sup-att";
        if (kind === "photo") {
          var img = document.createElement("img");
          img.className = "sup-att-thumb";
          img.alt = "الصورة المرفقة";
          img.src = item.url;
          row.appendChild(img);
          var nm = document.createElement("span");
          nm.className = "sup-att-name";
          nm.textContent = "صورة · " + Math.round(item.file.size / 1024) + " كيلوبايت";
          row.appendChild(nm);
        } else {
          var au = document.createElement("audio");
          au.controls = true;
          au.preload = "metadata";
          au.className = "sup-att-audio";
          au.src = item.url;
          row.appendChild(au);
          var nm2 = document.createElement("span");
          nm2.className = "sup-att-name";
          nm2.textContent = "تسجيل صوتي · " + fmtSec(item.secs || 0);
          row.appendChild(nm2);
        }
        var del = document.createElement("button");
        del.type = "button";
        del.className = "sup-att-del";
        del.textContent = "امسح";
        del.addEventListener("click", function () {
          if (kind === "photo") { URL.revokeObjectURL(photo.url); photo = null; }
          else { URL.revokeObjectURL(voice.url); voice = null; }
          renderAtts();
        });
        row.appendChild(del);
        listEl.appendChild(row);
      });
    }

    /* صورة: تصغير لأقصى 1200 بكسل على الضلع الطويل وتحويلها JPEG */
    function shrinkImage(file) {
      return new Promise(function (resolve, reject) {
        var img = new Image();
        var url = URL.createObjectURL(file);
        img.onload = function () {
          var w = img.naturalWidth || 0, h = img.naturalHeight || 0;
          if (!w || !h) { URL.revokeObjectURL(url); reject(new Error("صورة مش مقروءة")); return; }
          var max = 1200;
          if (w > max || h > max) {
            var k = max / Math.max(w, h);
            w = Math.round(w * k); h = Math.round(h * k);
          }
          var cv = document.createElement("canvas");
          cv.width = w; cv.height = h;
          cv.getContext("2d").drawImage(img, 0, 0, w, h);
          URL.revokeObjectURL(url);
          cv.toBlob(function (b) {
            if (!b) { reject(new Error("صورة مش مقروءة")); return; }
            resolve(new File([b], "support-photo.jpg", { type: "image/jpeg" }));
          }, "image/jpeg", 0.82);
        };
        img.onerror = function () { URL.revokeObjectURL(url); reject(new Error("صورة مش مقروءة")); };
        img.src = url;
      });
    }

    photoBtn.addEventListener("click", function () { if (!busy) photoInput.click(); });

    photoInput.addEventListener("change", function () {
      var f = photoInput.files && photoInput.files[0];
      photoInput.value = "";
      if (!f) return;
      if (!/^image\//.test(f.type || "")) { setMsg("الملف ده مش صورة.", "err"); return; }
      if (f.size > 5 * 1024 * 1024) { setMsg("الصورة أكبر من 5 ميجا. اختار صورة أصغر.", "err"); return; }
      setMsg("بجهّز الصورة…");
      shrinkImage(f).then(function (small) {
        if (small.size > 5 * 1024 * 1024) throw new Error("الصورة أكبر من 5 ميجا بعد التصغير.");
        if (photo) URL.revokeObjectURL(photo.url);
        photo = { file: small, url: URL.createObjectURL(small) };
        renderAtts();
        setMsg("");
      }).catch(function (e) { setMsg(e && e.message ? e.message : "مش قادر أقرا الصورة.", "err"); });
    });

    function stopStream() {
      if (recStream) { recStream.getTracks().forEach(function (t) { t.stop(); }); recStream = null; }
    }

    function stopRec() {
      if (recorder && recorder.state !== "inactive") recorder.stop();
      if (recTimer) { clearInterval(recTimer); recTimer = null; }
    }

    voiceBtn.addEventListener("click", function () {
      if (busy) return;
      if (recorder && recorder.state === "recording") { stopRec(); return; }
      if (voice) { URL.revokeObjectURL(voice.url); voice = null; renderAtts(); }
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === "undefined") {
        setMsg("المتصفح ده مش بيسجل صوت. جرّب من كروم أو سيب رسالتك مكتوبة.", "err");
        return;
      }
      navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
        recStream = stream;
        var type = "";
        ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"].forEach(function (t) {
          if (!type && MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t)) type = t;
        });
        recorder = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
        chunks = [];
        recorder.addEventListener("dataavailable", function (e) { if (e.data && e.data.size) chunks.push(e.data); });
        recorder.addEventListener("stop", function () {
          stopStream();
          recBox.hidden = true;
          voiceBtn.textContent = "تسجيل صوت";
          var secs = Math.round((Date.now() - recStart) / 1000);
          var blob = new Blob(chunks, { type: recorder.mimeType || "audio/webm" });
          if (!blob.size) { setMsg("التسجيل طلع فاضي، جرّب تاني.", "err"); return; }
          if (blob.size > 5 * 1024 * 1024) { setMsg("التسجيل أكبر من 5 ميجا.", "err"); return; }
          var ext = (recorder.mimeType || "").indexOf("mp4") > -1 ? "m4a" : "webm";
          /* البكت بيطابق الـmime بالظبط: audio/webm;codecs=opus مرفوض، فبنبعت النوع الأساسي */
          var baseType = String(blob.type || "audio/webm").split(";")[0].trim() || "audio/webm";
          voice = { file: new File([blob], "support-voice." + ext, { type: baseType }), url: URL.createObjectURL(blob), secs: secs };
          renderAtts();
          setMsg("");
        });
        recorder.start();
        recStart = Date.now();
        recBox.hidden = false;
        voiceBtn.textContent = "اقفل التسجيل";
        setMsg("بسجّل… أقصى مدة دقيقة واحدة.");
        recTimer = setInterval(function () {
          var s = Math.floor((Date.now() - recStart) / 1000);
          recTime.textContent = fmtSec(s);
          if (s >= 60) stopRec();
        }, 250);
      }).catch(function () {
        setMsg("مش قادر أوصل للمايك. اسمح للمتصفح بالتسجيل وجرّب تاني.", "err");
      });
    });

    function newPath(file) {
      var ext = /jpeg/.test(file.type) ? "jpg" : /png/.test(file.type) ? "png" : /webp/.test(file.type) ? "webp"
        : /mp4/.test(file.type) ? "m4a" : "webm";
      var rnd = (window.crypto && crypto.randomUUID) ? crypto.randomUUID()
        : String(Date.now()) + Math.random().toString(16).slice(2, 10);
      var d = new Date();
      var day = d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2);
      return "sup/" + day + "/" + rnd + "." + ext;
    }

    function submit(includeAtts) {
      var S = window.EGY_STORE;
      var body = String(form.body.value || "").trim();
      if (body.length < 3) { setMsg("اكتب رسالتك الأول.", "err"); return; }
      if (String(form.website.value || "") !== "") { setMsg("مش قادر أستقبل الرسالة.", "err"); return; }
      if (!S || typeof S.sendSupport !== "function" || !S.configured()) {
        setMsg("الدعم مش متاح دلوقتي، جرّب بعدين.", "err"); return;
      }
      if (busy) return;
      var pending = includeAtts ? [photo, voice].filter(Boolean) : [];
      busy = true;
      sendBtn.disabled = true;
      sendTextBtn.disabled = true;
      setMsg(pending.length ? "برفع المرفقات…" : "بيبعت…");

      var uploaded = [];
      var phase = "upload";
      var chain = Promise.resolve();
      pending.forEach(function (item) {
        chain = chain.then(function () {
          return S.uploadSupportFile(item.file, newPath(item.file)).then(function (meta) { uploaded.push(meta); });
        });
      });

      chain.then(function () {
        phase = "insert";
        return S.sendSupport({ body: body, replyTo: String(form.replyTo.value || "").trim(), hp: "", attachments: uploaded });
      }).then(function () {
        form.body.value = "";
        form.replyTo.value = "";
        if (photo) { URL.revokeObjectURL(photo.url); photo = null; }
        if (voice) { URL.revokeObjectURL(voice.url); voice = null; }
        renderAtts();
        sendTextBtn.hidden = true;
        busy = false;
        sendBtn.disabled = false;
        setMsg("وصلت. المشرف هيقراها، ولو سبت وسيلة تواصل هيحاول يرد.", "ok");
      }).catch(function (e) {
        busy = false;
        sendBtn.disabled = false;
        sendTextBtn.disabled = false;
        if (phase === "upload") {
          setMsg("المرفق مش اترفع. رسالتك المكتوبة لسه موجودة — تقدر تبعت النص لوحده أو تجرّب تاني.", "err");
          sendTextBtn.hidden = false;
        } else {
          setMsg("مش قادر أبعت دلوقتي. اتأكد من النت وجرّب تاني.", "err");
        }
      });
    }

    form.addEventListener("submit", function (e) { e.preventDefault(); submit(true); });
    sendTextBtn.addEventListener("click", function () { submit(false); });
  }

  function renderAbout() {
    app.innerHTML =
      '<div class="prose">' +
      "<h1>المنهجية</h1>" +
      '<p class="muted">آخر تحديث للصفحة: ' + esc(fmtDate(D.meta.lastChecked)) + "</p>" +

      "<h2>إيه اللي بنعتبره «رسمي»</h2>" +
      "<p>الرقم بيتكتب «رسمي» في حالتين بس:</p>" +
      "<ul>" +
      "<li>سعر صدر بيه <strong>قرار منشور</strong> في الوقائع المصرية أو قرار من مجلس الوزراء، زي بنزين 80 و92 و95 والسولار وأنبوبة البوتاجاز.</li>" +
      "<li>سعر أو تعريفة منشورة على موقع <strong>جهة تنظيم حكومية</strong> في جدول تعريفة، زي جداول الكهرباء عند جهاز تنظيم مرفق الكهرباء، ونشرة جهاز تنظيم سوق الغاز.</li>" +
      "</ul>" +
      "<p>أي رقم تاني — حتى لو مصدره وزارة أو مركز حكومي — بيتكتب «سوقي» لأنه <strong>متوسط سوق</strong> مش سعر مقرر. " +
      "مواد البناء عند وزارة الإسكان مثلًا نشرة استرشادية للقاهرة الكبرى، ومركز المعلومات (IDSC) بينشر متوسطات يومية للغذاء.</p>" +

      "<h2>البيانات بتتجمع إزاي</h2>" +
      "<ul>" +
      "<li><strong>قراءة آلية مجدولة:</strong> الذهب والفضة: قراءة آلية من إدهابapp وآي صاغة · بوابة IDSC للرقم الرسمي · 925: يدوي. والغذاء من بوابة IDSC كل يوم.</li>" +
      "<li><strong>إدخال يدوي من المستندات المنشورة:</strong> نص القرار في الوقائع المصرية أو الجريدة الرسمية، جداول تعريفة الكهرباء والغاز، نشرة مواد البناء، نشرة سوق العبور من آفاق نيوز، وعيار 22 و14 من آي صاغة.</li>" +
      "<li>القراءة الآلية بترفض الصف اللي المصدر بيرجّعه بشكل مش سليم (رقم مكرر بقيمتين، قفزة كبيرة، أو تغير فوق الحد المسموح)، والصف بيفضل على رقمه وتاريخه القديم لحد ما تيجي قراءة سليمة.</li>" +
      "<li>كل رقم معاه تاريخين: <strong>تاريخ المصدر</strong> — يوم ما الرقم اتنشر في مصدره، و<strong>آخر تحقق</strong> — آخر مرة اتأكدنا إن ده لسه الرقم المنشور. ومعاهم المرجع والنطاق الجغرافي ونوع السعر.</li>" +
      "<li>الموقع ملفات ثابتة، والأرقام بتتقرأ من قاعدة بيانات وقت الفتح، ومعاها نسخة مدمجة في الموقع بتشتغل لو القاعدة مش متاحة.</li>" +
      "</ul>" +

      "<h2>حاجات مقصودة إنها ناقصة</h2>" +
      "<ul>" +
      "<li><strong>الذهب والفضة:</strong> مفيش سعر رسمي للبيع بالتجزئة، فكل صفوفهم «سوقي» ومصدرها مكتوب معاها. عيار 24 و21 و18 وجنيه الذهب من بوابة IDSC (سعر البيع)، عيار 22 و14 من آي صاغة، والفضة من edahabapp. عيار 22 و14 والفضة 925 لسه بيتدخلوا يدوي، فتاريخهم ممكن يبقى أقدم من البوابة.</li>" +
      "<li><strong>السكر:</strong> مسجّل من بوابة الأسعار التابعة لوزارة التموين (IDSC) بالكيلو، مع رابط المصدر وتاريخ التحقق. " +
      "أي رقم تاني للسكر بيتسجل في قسم «السلع التموينية» بمرجعه، ومفيش رقم بيتعرض من غير مصدر.</li>" +
      "<li><strong>أسعار سلع البطاقة التموينية:</strong> ليها قسم مستقل «السلع التموينية». كل سعر فيه لازم يتحفظ بمرجع قرار أو نشرة " +
      "ورابط مصدر، وده مفروض بقيد في قاعدة البيانات نفسها — يعني مستحيل يتخزن سعر تموين من غير مرجع.</li>" +
      "<li><strong>مواد البناء:</strong> النشرة تخص القاهرة الكبرى فقط، والأسعار استرشادية وغير شاملة النقل.</li>" +
      "<li><strong>الكهرباء:</strong> الشرائح المنزلية والتجارية فقط. الصناعي والجهد المتوسط والعالى موجودين على صفحة الجهاز ومش مدخلين هنا.</li>" +
      "<li><strong>الغاز:</strong> أحدث نشرة منشورة هي عدد أبريل 2025، فالأرقام بتاريخها ده ومكتوب معاها إن مراجعة أحدث قد تكون صدرت.</li>" +
      "</ul>" +

      "<h2>أمثلة على إن التاريخ مهم</h2>" +
      "<p>وقت التحقق لقينا إن widget موقع وزارة البترول لسه بيعرض أسعار ما قبل قرار 9 ديسمبر 2026 " +
      "(80 بـ20.75 جنيه بدل 22.75). وده بالظبط سبب وجود عمود التاريخ في كل صف.</p>" +

      "<h2>الحقوق والاستخدام</h2>" +
      "<p>الموقع بيعرض أرقام منقولة من مستندات حكومية منشورة، مع ذكر المصدر ورابطه. حقوق البيانات لأصحابها، " +
      "والموقع لا يعيد نشر قواعد بيانات كاملة ولا يدّعي ملكيتها. بيانات الجهاز المركزي للتعبئة والإحصاء (CAPMAS) " +
      "غير مستخدمة هنا لأن شروط استخدامها تمنع إعادة الاستخدام التجاري بدون تصريح.</p>" +

      "<h2>لو لقيت رقم غلط</h2>" +
      "<p>افتح صفحة السعر وشوف «المصدر» و«المرجع»، وقارنهم بالمستند الأصلي. الصفحة دي مش سعر ملزم في تعامل تجاري.</p>" +
      "</div>";
  }

  /* ---------- sources ---------- */

  /* أحدث تاريخ تحقق فعلي لصفوف الغذاء — مش نص ثابت */
  function foodLatestCheck() {
    var best = "";
    (D.prices || []).forEach(function (p) {
      if (p.category !== "food") return;
      var d = p.checkedAt || p.sourceDate || "";
      if (d && d > best) best = d;
    });
    return best || (D.meta && D.meta.lastChecked) || "";
  }

  function daysBetween(a, b) {
    var da = Date.parse(a + "T00:00:00"), db = Date.parse(b + "T00:00:00");
    if (isNaN(da) || isNaN(db)) return 0;
    return Math.round((db - da) / 86400000);
  }

  /* قسم الغذاء: بوابة IDSC لما بتتوقف الأرقام بتقف على آخر تاريخ منشور.
     المتصفح مابيشوفش حالة البوابة نفسها، فالمعيار هنا من الداتا: أحدث تاريخ مصدر
     في صفوف الغذاء، ولو عدّى عنه أكتر من يومين بنقولها في سطر واحد.
     أول ما الأرقام تتحرك، التاريخ بيقرب والسطر بيختفي لوحده. */
  var FOOD_STALE_DAYS = 3;

  function foodLatestSourceDate() {
    var best = "";
    (D.prices || []).forEach(function (p) {
      if (p.category !== "food") return;
      var d = p.sourceDate || "";
      if (d && d > best) best = d;
    });
    return best;
  }

  function todayIso() {
    var t = new Date();
    return t.getFullYear() + "-" + String(t.getMonth() + 1).padStart(2, "0") + "-" +
      String(t.getDate()).padStart(2, "0");
  }

  function dayMonth(iso) {
    var p = String(iso || "").slice(0, 10).split("-");
    if (p.length < 3) return iso || "";
    return parseInt(p[2], 10) + " " + (MONTHS[parseInt(p[1], 10) - 1] || "");
  }

  /* صياغة وقائعية: بنقول اللي بنعرفه بالظبط — آخر رقم منشور وعدد الأيام اللي
     عدت من غيره. مابنقولش إن البوابة نفسها واقفة لأن المتصفح مابيشوفهاش. */
  function daysLabel(n) {
    if (n === 1) return "يوم";
    if (n === 2) return "يومين";
    if (n >= 3 && n <= 10) return n + " أيام";
    return n + " يوم";
  }

  function foodPortalNote() {
    var d = foodLatestSourceDate();
    if (!d) return "";
    var gap = daysBetween(d, todayIso());
    if (gap < FOOD_STALE_DAYS) return "";
    return '<span class="sec-note" title="أحدث رقم منشور في قسم الغذاء بتاريخ ' +
      esc(fmtDate(d)) + ' — ' + esc(daysLabel(gap)) + ' من غير تحديث">' +
      'آخر رقم منشور ' + esc(dayMonth(d)) + ' — الأرقام مابتتحدثش من ' + esc(daysLabel(gap)) +
      "</span>";
  }

  /* السطر بياخد صف لوحده تحت عنوان القسم، بنفس عرض الكارت وبنفس حافة العنوان */
  function foodPortalRow() {
    var note = foodPortalNote();
    if (!note) return "";
    return '<tr class="section-note-row"><td colspan="5">' + note + "</td></tr>";
  }

  /* ---------- المصادر ---------- */
  /* كل سطر هنا بيتحسب من الصفوف اللي على الموقع فعلاً: اسم اللي ناشر الرقم،
     وتاريخ المصدر، وآخر تحقق. مفيش تاريخ مكتوب بالإيد عشان مايبوظش لوحده. */
  function srcRows(cat, namePrefix) {
    return (D.prices || []).filter(function (p) {
      if (cat && p.category !== cat) return false;
      if (!namePrefix) return true;
      return (p.sourceName || "").indexOf(namePrefix) === 0;
    });
  }
  function srcLatest(rows, key) {
    var best = "";
    rows.forEach(function (r) { var d = r[key] || ""; if (d > best) best = d; });
    return best;
  }
  function srcDates(rows, opt) {
    opt = opt || {};
    var out = [];
    var sd = srcLatest(rows, "sourceDate");
    var ck = srcLatest(rows, "checkedAt");
    if (sd) out.push((opt.sourceLabel || "تاريخ المصدر") + ": " + fmtDate(sd));
    if (ck) out.push("آخر تحقق: " + fmtDate(ck));
    return out.join(" · ");
  }
  function srcNames(rows) {
    var n = rows.map(function (r) { return r.name; });
    if (n.length === 2) return n[0] + " و" + n[1];
    return n.join("، ");
  }

  function renderSources() {
    var goldE = srcRows("gold", "edahabapp");
    var goldE19 = goldE.filter(function (r) { return (r.sourceDate || "") === srcLatest(goldE, "sourceDate"); });
    var goldE925 = goldE.filter(function (r) { return goldE19.indexOf(r) < 0; });
    var sagha = srcRows("gold", "آي صاغة");
    var idscGold = srcRows("gold").filter(function (r) { return r.officialValue != null && r.officialValue !== ""; });
    var food = srcRows("food", "بوابة الأسعار المحلية والعالمية");
    var afaq = srcRows("food", "آفاق نيوز");
    var tamween = srcRows("tamween", "بوابة الجمهورية");
    var housing = srcRows("building", "وزارة الإسكان");
    var elec = srcRows("energy", "جهاز تنظيم مرفق الكهرباء");
    var gas = srcRows("energy", "جهاز تنظيم أنشطة سوق الغاز");
    var fuel = srcRows("energy").filter(function (r) {
      return /البترول|المصري اليوم/.test(r.sourceName || "");
    });
    var bread = srcRows("bread");
    var housingEd = "";
    housing.forEach(function (r) {
      var m = /عدد\s+([^)]+?)\s*2026/.exec(r.sourceName || "");
      if (m && !housingEd) housingEd = m[1] + " 2026";
    });

    var list = [
      ["المصري اليوم — جدول أسعار الوقود بعد قرار لجنة التسعير", "بنزين 80/92/95، سولار، CNG، أنابيب البوتاجاز", "https://www.petroleum.gov.eg/",
        "قرارات 2595 و2597 و2598 لسنة 2026 + قرار وزاري 3945 لسنة 2026 · " + srcDates(fuel)],
      ["جهاز تنظيم مرفق الكهرباء وحماية المستهلك", "شرائح الكهرباء المنزلية والتجارية", "https://egyptera.org/ar/TarrifApril2026.aspx",
        "جدول التعريفة المنشور على موقع الجهاز · " + srcDates(elec, { sourceLabel: "تاريخ التعريفة" })],
      ["جهاز تنظيم أنشطة سوق الغاز", "أسعار الغاز الطبيعي المنزلي والتجاري", "https://gasreg.org.eg",
        "النشرة الدورية، العدد 16، أبريل 2025 · " + srcDates(gas, { sourceLabel: "تاريخ النشرة" })],
      ["وزارة التموين والتجارة الداخلية", "سعر رغيف الخبز البلدي", "https://www.msit.gov.eg",
        "السعر المقرر: 20 قرشًا للرغيف · " + srcDates(bread)],
      ["بوابة الجمهورية — قائمة أسعار السلع التموينية", "السلع التموينية: زيت، سكر، أرز، مكرونة، شاي", "https://www.gomhuriaonline.com/",
        srcDates(tamween)],
      ["وزارة الإسكان — نشرة أسعار مواد البناء", "حديد، أسمنت، خرسانة، طوب، رمل، زلط، جبس", "https://mhuc.gov.eg/%D9%86%D8%B4%D8%B1%D8%A9_%D8%A3%D8%B3%D8%B9%D8%A7%D8%B1_%D9%85%D9%88%D8%A7%D8%AF_%D8%A7%D9%84%D8%A8%D9%86%D8%A7%D8%A1",
        (housingEd ? "عدد " + housingEd : "النشرة الدورية") + " — متوسط استرشادي للقاهرة الكبرى · " + srcDates(housing, { sourceLabel: "تاريخ النشرة" })],
      ["بوابة الأسعار المحلية والعالمية (IDSC) — الغذاء", "الغذاء: أرز، فول، دقيق، زيت، خضروات، لحوم، دواجن، أجبان، لبن · قراءة آلية كل يوم", "http://www.agriprice.gov.eg/",
        "متوسط وطني يومي · " + srcDates(food)],
      ["بوابة الأسعار المحلية والعالمية (IDSC) — الذهب (الرقم الرسمي)", "الرقم الرسمي المرجعي (" + (idscGold.length ? srcNames(idscGold) : "الذهب") + ") — معروض جنب سعر السوق، مش بدله", "http://www.agriprice.gov.eg/",
        (srcLatest(idscGold, "officialDate") ? "آخر رقم رسمي منشور: " + fmtDate(srcLatest(idscGold, "officialDate")) : "مفيش رقم رسمي مسجّل")],
      ["آي صاغة (iSagha)", (sagha.length ? srcNames(sagha) : "ذهب") + " — سعر البيع · إدخال يدوي", "https://market.isagha.com/prices",
        srcDates(sagha)],
      ["edahabapp", (goldE19.length ? srcNames(goldE19) : "ذهب وفضة") + " · قراءة آلية كل 6 ساعات" +
        (goldE925.length ? "، و" + srcNames(goldE925) + " إدخال يدوي بتاريخ " + fmtDate(srcLatest(goldE925, "sourceDate")) : ""),
        "https://edahabapp.com/prices-dashboard", srcDates(goldE19)],
      ["آفاق نيوز — نشرة سوق العبور للجملة", "خضار وفاكهة بأسعار الجملة من المزاد الصباحي · إدخال يدوي", "https://afaq.news/",
        "نشرات يومية · " + srcDates(afaq, { sourceLabel: "آخر نشرة استخدمناها" })]
    ];
    var html = '<div class="prose"><h1>المصادر</h1>' +
      '<p class="muted">كل مصدر هنا هو اللي بيتنسب له الرقم في صفحته، ومكتوب مع كل رقم تاريخين: تاريخ المصدر (يوم ما الرقم اتنشر) وآخر تحقق (آخر مرة اتأكدنا إنه لسه ده الرقم). اضغط على الرابط تشوف الصفحة الأصلية.</p>' +
      '<ul class="src-list">';
    list.forEach(function (s) {
      html += "<li><span class=\"s-name\">" + esc(s[0]) + "</span>" +
        '<span class="s-meta">' + esc(s[1]) + " · " + esc(s[3]) + "</span>" +
        '<a class="s-link" href="' + esc(s[2]) + '" target="_blank" rel="noopener noreferrer">' + esc(hostOf(s[2])) + " ↗</a></li>";
    });
    html += "</ul>" +
      "<h2>إيه اللي مش مستخدم</h2>" +
      "<ul><li>الجهاز المركزي للتعبئة والإحصاء (CAPMAS): شروط الاستخدام تمنع إعادة الاستخدام التجاري بدون تصريح مكتوب.</li>" +
      "<li>الصحف والمتاجر: بتتسجل منها أرقام قليلة لما مفيش نشرة رسمية للسلعة (زي كتالوج متجر أو صفحة سعر منتج)، وكل صف مكتوب معاه اسم المصدر ورابطه وتاريخه.</li></ul></div>";
    app.innerHTML = html;
  }

  /* ---------- المفضلة ---------- */

  function favTable(items) {
    var out = "";
    CATS.forEach(function (c) {
      var group = items.filter(function (p) { return p.category === c.id; });
      if (!group.length) return;
      out += '<tr class="section-row"><td colspan="5">' + esc(c.name) +
        '<span class="n">' + group.length + " سعر</span>" +
        (c.cadence ? '<span class="cad">' + esc(c.cadence) + "</span>" : "") + "</td></tr>";
      group.forEach(function (p) { out += rowHtml(p); });
    });
    return out;
  }

  /* خطوط المواصلات المحفوظة: بنقراها من بيانات المواصلات المدمجة */
  function routeFavs(ids) {
    var all = (window.EGY_TRANSPORT && window.EGY_TRANSPORT.routes) || [];
    var out = [];
    ids.forEach(function (rid) {
      for (var i = 0; i < all.length; i++) { if (all[i].id === rid) { out.push(all[i]); return; } }
    });
    return out;
  }

  function routeFareText(r) {
    var fs = (r.fares || []).map(function (f) { return Number(f.fare); }).filter(function (n) { return isFinite(n); });
    if (!fs.length) return "—";
    var lo = Math.min.apply(null, fs), hi = Math.max.apply(null, fs);
    return (lo === hi ? fmtNum(lo) : fmtNum(lo) + "–" + fmtNum(hi)) + " جنيه";
  }

  function routeName(r) {
    if (r.from || r.to) return (r.from || "") + (r.from && r.to ? " ← " : "") + (r.to || "");
    return r.label || "خط مواصلات";
  }

  function routeFavRows(routes) {
    return routes.map(function (r) {
      var f0 = (r.fares || [])[0] || {};
      var b = f0.badge || "market";
      var bTxt = b === "official" ? "رسمي" : b === "tamween" ? "تموين" : "سوقي";
      var sub = r.label || "";
      if (!sub) {
        sub = { service: "سرفيس داخلي", bus: "أتوبيس نقل عام", taxi: "تاكسي", inter: "خط بين المحافظات" }[r.type] || "خط مواصلات";
      }
      return '<div class="fav-route" data-route="' + esc(r.id) + '" role="button" tabindex="0">' +
        '<span class="fav-route-main">' +
        '<span class="fav-route-name">' + esc(routeName(r)) + "</span>" +
        '<span class="fav-route-sub">' + esc(sub) + " · آخر تحقق " + esc(fmtDate(f0.checkedAt || "")) + "</span>" +
        "</span>" +
        '<span class="fav-route-side">' +
        '<span class="fav-route-fare">' + esc(routeFareText(r)) + "</span>" +
        '<span class="badge badge-' + (b === "official" ? "official" : b === "tamween" ? "tamween" : "market") + '">' + bTxt + "</span>" +
        starHtml("t:" + r.id) +
        "</span></div>";
    }).join("");
  }

  var transportFocus = "";

  function renderFavs() {
    var ids = favList();
    var priceIds = ids.filter(function (x) { return String(x).indexOf("t:") !== 0; });
    var routeIds = ids.filter(function (x) { return String(x).indexOf("t:") === 0; })
      .map(function (x) { return String(x).slice(2); });
    var items = D.prices.filter(function (p) { return priceIds.indexOf(p.id) !== -1; });
    var routes = routeFavs(routeIds);

    if (!items.length && !routes.length) {
      app.innerHTML =
        '<div class="favs-empty">' +
        '<span class="favs-star" aria-hidden="true">' +
        '<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"><path d="M12 3.6l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8L3.5 9.8l5.9-.9z"></path></svg></span>' +
        "<h1>المفضلة فاضية</h1>" +
        '<p class="muted">لسه مفيش سعر في المفضلة. اضغط على النجمة اللي جنب أي سعر في قائمة الأسعار، ' +
        "وهتلاقيه هنا على طول — والمفضلة محفوظة على جهازك، مش على السيرفر.</p>" +
        '<p><a class="btn btn-primary" style="width:auto;display:inline-flex" href="#/prices">تصفح الأسعار</a></p>' +
        "</div>";
      return;
    }

    var total = items.length + routes.length;
    app.innerHTML =
      '<div class="page-head"><h1>المفضلة</h1>' +
      '<p class="muted">' + total + " عنصر محفوظ على جهازك. اضغط النجمة تاني عشان تشيله.</p></div>" +
      (routes.length
        ? '<section class="fav-sec"><h2 class="fav-sec-h">مواصلات <span class="fav-sec-n">' + routes.length + "</span></h2>" +
          '<div class="fav-routes">' + routeFavRows(routes) + "</div></section>"
        : "") +
      (items.length
        ? '<div class="table-card"><table class="prices"><thead><tr>' +
          '<th>المادة</th><th class="num-h">السعر</th><th>المصدر</th><th>تاريخ المصدر</th><th>النوع</th>' +
          '</tr></thead><tbody id="list">' + favTable(items) + "</tbody></table></div>"
        : "") +
      '<p class="ad-hint muted">المفضلة مشتركة مع كل صفحات الموقع على نفس الجهاز.</p>';

    var listEl = document.getElementById("list");
    if (listEl) listEl.addEventListener("click", function (e) {
      var tr = e.target.closest("tr.price-row");
      if (tr) { noteTap(tr); location.hash = "#/p/" + tr.getAttribute("data-id"); }
    });

    var routesEl = app.querySelector(".fav-routes");
    if (routesEl) routesEl.addEventListener("click", function (e) {
      if (e.target.closest(".star")) return; /* النجمة بيتصرف فيها معالج المستند */
      var b = e.target.closest("[data-route]");
      if (!b) return;
      var rid = b.getAttribute("data-route");
      transportFocus = rid;
      if ((location.hash || "") === "#/transport" && window.EGY_TRANSPORT_UI) {
        window.EGY_TRANSPORT_UI.focusRoute(rid);
        transportFocus = "";
      } else {
        location.hash = "#/transport";
      }
    });
  }

  /* ---------- router ---------- */

  function setNav(name) {
    var links = document.querySelectorAll(".site-nav a, .drawer-nav a");
    Array.prototype.forEach.call(links, function (a) {
      if (a.getAttribute("data-nav") === name) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
  }

  var prevHash = "";

  /* ---------- الرجوع لموضع القراءة ---------- */

  var scrollMemo = {};
  var scrollAnchor = {};
  var routeCount = 0;

  /* بنفتكر الصف اللي اتضغط هو نفسه، مش رقم بيكسل بس: الصفحة بترسم على مراحل،
     فرقم البيكسل ممكن يتقصّ لو الجدول لسه ما كملش، لكن الصف بيفضل هو هو. */
  function noteTap(tr) {
    if (!tr) return;
    var id = tr.getAttribute("data-id");
    if (!id) return;
    var key = (location.hash || "#/").replace(/^#/, "") || "/";
    var rect = tr.getBoundingClientRect();
    scrollAnchor[key] = { id: id, offset: Math.round(rect.top), y: curY() };
  }

  function isDetailHash(h) { return !!h && (h.indexOf("/p/") === 0 || h.indexOf("/news/") === 0); }
  function isListHash(h) {
    return !h || h === "/" || h === "/prices" || h === "/favs" || h === "/transport" || h === "/trains" || h === "/news" ||
      h === "/sources" || h === "/about" || h === "/support" || h === "/settings" || h === "/account";
  }
  function curY() { return window.pageYOffset || document.documentElement.scrollTop || document.body.scrollTop || 0; }

  function memoScroll(h) { if (isListHash(h)) scrollMemo[h || "/"] = curY(); }

  /* بيرجّع الموضع المحفوظ، ولو الصفحة بقت أقصر بيروح لأقرب موضع ليه معنى بدل أول الصفحة */
  function restoreScroll(h) {
    var y = scrollMemo[h || "/"];
    if (y == null) return false;
    var docH = Math.max(document.documentElement.scrollHeight || 0, document.body.scrollHeight || 0);
    window.scrollTo(0, Math.min(y, Math.max(0, docH - window.innerHeight)));
    return true;
  }

  /* الاسترجاع بيحصل بعد الرسم، والجداول بترسم على مراحل (بيانات بتوصل بعدين)،
     فبنعيد المحاولة لحد ما نوصل، وبنقف فورًا لو القارئ لمس الشاشة أو عمل سكرول */
  function restoreScrollSoon(h) {
    var key = h || "/";
    var target = scrollMemo[key];
    var anchor = scrollAnchor[key];
    if (target == null && !anchor) return;
    var cancelled = false;
    function cancel() { cancelled = true; }
    try {
      window.addEventListener("wheel", cancel, { once: true, passive: true });
      window.addEventListener("touchstart", cancel, { once: true, passive: true });
      window.addEventListener("keydown", cancel, { once: true });
    } catch (e) {}
    var tries = 0;
    (function tick() {
      if (cancelled) return;
      var landed = false;

      /* الأولوية للصف اللي اتضغط: نرجّعه لنفس مكانه في الشاشة */
      if (anchor && anchor.id) {
        var row = document.querySelector('tr[data-id="' + anchor.id + '"]');
        if (row) {
          var want = Math.max(0, row.getBoundingClientRect().top + curY() - (anchor.offset || 0));
          window.scrollTo(0, want);
          landed = Math.abs(curY() - want) < 4;
        }
      }

      /* الاحتياطي: رقم البيكسل، بس بنستنى لحد ما الجدول يطول كفاية */
      if (!landed && target != null) {
        var docH = Math.max(document.documentElement.scrollHeight || 0, document.body.scrollHeight || 0);
        var maxY = Math.max(0, docH - window.innerHeight);
        if (maxY >= target) {
          window.scrollTo(0, target);
          landed = Math.abs(curY() - target) < 4;
        } else if (!anchor) {
          window.scrollTo(0, maxY);
        }
      }

      if (landed) return;
      if (++tries >= 25) {
        /* آخر حل: أقرب موضع متاح بدل ما نطير لأول الصفحة */
        var docH2 = Math.max(document.documentElement.scrollHeight || 0, document.body.scrollHeight || 0);
        var maxY2 = Math.max(0, docH2 - window.innerHeight);
        if (target != null) window.scrollTo(0, Math.min(target, maxY2));
        return;
      }
      setTimeout(tick, 80);
    })();
  }

  window.EGY_SCROLL = {
    memo: memoScroll,
    restore: restoreScroll,
    take: function (h) { var y = scrollMemo[h || "/"]; return y == null ? null : y; }
  };

  /* زرار «رجوع» في صفحات التفاصيل: بيرجع للشاشة اللي قبلها (زي زرار رجوع المتصفح) */
  function goBack() {
    if (routeCount > 1 && window.history && history.back) { history.back(); return; }
    location.hash = "#/";
  }

  function wireBackButtons() {
    document.addEventListener("click", function (e) {
      var b = e.target.closest && e.target.closest("[data-back]");
      if (!b) return;
      e.preventDefault();
      goBack();
    });
  }

  function route() {
    /* مسار القسم/المقال بيكسب دايمًا: لو إحنا على /news أو /news/<slug> من غير هام،
       مفيش حاجة تانية ليها حق ترسم الصفحة الرئيسية. */
    if ((location.hash || "") === "" && /^\/news(\/|$)/.test(location.pathname || "")) return;
    /* لو إحنا على مسار مقال واتنقلنا لهام تاني، نرجّع المسار للأصل */
    if ((location.hash || "") !== "" && location.pathname !== "/" && location.pathname !== "/index.html") {
      try { history.replaceState(null, "", "/" + location.hash); } catch (e) {}
    }
    var hash = (location.hash || "").replace(/^#/, "");
    var hashQuery = "";
    var hashQi = hash.indexOf("?");
    if (hashQi >= 0) { hashQuery = hash.slice(hashQi + 1); hash = hash.slice(0, hashQi); }
    var cameFromAdmin = prevHash === "/admin";
    var wasHash = prevHash;
    var fromDetail = isDetailHash(wasHash);
    /* بنسجّل الموضع وقت مغادرة الصفحة بس — إعادة رسم نفس الصفحة (تحديث بيانات)
       مينفعش تمسح الموضع المحفوظ */
    if (wasHash !== hash) memoScroll(wasHash);
    prevHash = hash;
    routeCount++;
    document.body.classList.toggle("is-admin", hash === "/admin");
    closeDrawer();
    if (!hash || hash === "/") {
      setNav("home");
      renderHomePage();
      if (!window.EGY_TRANSPORT && typeof window.EGY_LOAD === "function") {
        var trCardFail = function () {
          var cn = document.getElementById("home-transport-count");
          var cs = document.getElementById("home-transport-sub");
          if (cn) cn.textContent = "—";
          if (cs) cs.textContent = "مش متاح دلوقتي";
        };
        window.EGY_LOAD("transport").then(function (ok) {
          var cn = document.getElementById("home-transport-count");
          var cs = document.getElementById("home-transport-sub");
          if (!ok || !window.EGY_TRANSPORT) { trCardFail(); return; }
          var tr2 = window.EGY_TRANSPORT || {};
          if (cn) cn.textContent = String((tr2.routes || []).length);
          if (cs) cs.textContent = "خط في " + (tr2.governorates || []).length + " محافظة";
        }).catch(trCardFail);
      }
    } else if (hash === "/prices") {
      setNav("prices");
      var qv = "";
      var qm = /(?:^|&)q=([^&]*)/.exec(hashQuery);
      if (qm) { try { qv = decodeURIComponent(qm[1].replace(/\+/g, " ")); } catch (e) { qv = ""; } }
      state.q = qv;
      renderHome();
    } else if (hash.indexOf("/p/") === 0) {
      setNav("");
      renderDetail(decodeURIComponent(hash.slice(3)));
    } else if (hash === "/transport") {
      setNav("transport");
      withData("transport", function () {
        if (window.EGY_TRANSPORT_UI) {
          window.EGY_TRANSPORT_UI.render(app);
          if (transportFocus) {
            var f = transportFocus;
            transportFocus = "";
            setTimeout(function () { window.EGY_TRANSPORT_UI.focusRoute(f); }, 60);
          }
        }
      });
    } else if (hash === "/trains") {
      setNav("trains");
      withData("railway", function () {
        if (window.EGY_RAILWAY_UI) window.EGY_RAILWAY_UI.render(app);
      });
    } else if (hash === "/news") {
      setNav("news");
      if (window.EGY_NEWS) window.EGY_NEWS.renderList(app);
    } else if (hash === "/favs") {
      setNav("favs");
      renderFavs();
    } else if (hash === "/about") {
      setNav("about");
      renderAbout();
    } else if (hash === "/support") {
      setNav("support");
      renderSupport();
    } else if (hash === "/sources") {
      setNav("sources");
      renderSources();
    } else if (hash === "/settings") {
      setNav("settings");
      renderSettings();
    } else if (hash === "/account") {
      setNav(store && store.session() ? "account" : "signin");
      renderAccount();
    } else if (hash === "/admin") {
      setNav("admin");
      if (!store || !store.session()) {
        renderAdminGate("out");
      } else if (!store.isAdmin()) {
        if (!store.adminKnown()) {
          if (store.adminFailed && store.adminFailed()) {
            /* التحقق نفسه فشل (نت/سيرفر): مش رفض — نقولها بصراحة ونسمح بمحاولة تانية */
            renderAdminGate("unknown");
          } else {
            /* لسه بنسأل قاعدة البيانات عن الصلاحية */
            renderAdminGate("checking");
            store.refreshAdmin().then(function () { paintAccountBtn(); route(); });
          }
        } else {
          renderAdminGate("denied");
        }
      } else if (window.EGY_ADMIN) {
        window.EGY_ADMIN.render(app);
      } else {
        app.innerHTML = '<div class="prose"><h1>لوحة التحكم مش متاحة</h1>' +
          '<p class="muted">جرّب تحديث الصفحة.</p></div>';
      }
    } else {
      setNav("");
      app.innerHTML = '<div class="prose"><h1>الصفحة مش موجودة</h1>' +
        '<p><a href="#/prices">ارجع لقائمة الأسعار</a></p></div>';
    }
    /* رجوع من صفحة تفاصيل → نرجع لنفس الموضع؛ إعادة رسم نفس الصفحة → نحافظ على الموضع؛
       غير كده (فتح صفحة جديدة) → أول الصفحة */
    if (fromDetail && isListHash(hash)) {
      restoreScrollSoon(hash);
    } else if (wasHash === hash) {
      restoreScrollSoon(hash);
    } else {
      window.scrollTo(0, 0);
    }
    if (cameFromAdmin && hash !== "/admin") refreshPublic(true);
    pageMotion();
  }

  function paintStamp() {
    if (!stamp) return;
    var c = counts();
    stamp.textContent = "النسخة " + (D.meta.version || "") + " · بناء " + BUILD + " · آخر تحقق " + checkSpan() +
      " · " + c.total + " سعر مسجل" + (c.pending ? " · " + c.pending + " بانتظار السعر" : "");
  }

  /* ---------- التشغيل ---------- */

  /* الأقسام بتيجي من قاعدة البيانات من غير سطر إيقاع التحديث — بنكمّله من النسخة المدمجة */
  function mergeCats(list) {
    if (!list || !list.length) return CATS;
    return list.map(function (c) {
      var b = CATS.filter(function (x) { return x.id === c.id; })[0];
      if (b && b.cadence && !c.cadence) c.cadence = b.cadence;
      return c;
    });
  }

  function refreshPublic(fresh) {
    if (!store || !store.configured()) return;
    store.loadPublic(fresh).then(function (snap) {
      var changed = false;
      if (snap.prices && snap.prices.length) {
        changed = setData({
          meta: {
            version: D.meta.version,
            lastChecked: latestCheck(snap.prices) || D.meta.lastChecked,            categories: mergeCats(snap.categories)
          },
          prices: snap.prices
        });
      }
      D.meta.lastChecked = newestCheck() || D.meta.lastChecked;
      document.documentElement.removeAttribute("data-offline");
      setOfflineNote(false);
      renderTicker(snap.notices);
      renderMenu();
      /* ما نعيدش رسم الصفحة لو إحنا على صفحة مقال بمسار حقيقي */
      var onArticle = /^\/news(\/|$)/.test(location.pathname || "");
      var newsList = (location.hash || "").split("?")[0] === "#/news";
      if (changed && location.hash.indexOf("/admin") === -1 && !onArticle && !newsList) route();
    }).catch(function (err) {
      /* مش بنقول «مفيش اتصال» غير لما الطلب يفشل فعلًا على مستوى الشبكة
         أو لما الجهاز نفسه يقول إنه أوفلاين. الطلب البطيء مش فشل. */
      var reallyOffline = (navigator.onLine === false) || !!(err && err.offline === true);
      if (!reallyOffline) return;
      /* قاعدة البيانات مش متاحة: نفضل على البيانات المدمجة، الصفحة مش بتفضل فاضية */
      document.documentElement.setAttribute("data-offline", "1");
      setOfflineNote(true);
      renderTicker(BUNDLED_NOTICES);
    });
  }

  function boot() {
    applyTextSize(textSizePref());
    wireTheme();
    wireDrawer();
    wireInstall();
    wireConnection();
    registerWorker();
    D.meta.lastChecked = newestCheck() || D.meta.lastChecked;
    paintStamp();
    loadReported();
    wirePriceReports();
    var accBtn = document.getElementById("account-btn");
    if (accBtn) accBtn.addEventListener("click", function (e) {
      var target = accBtn.getAttribute("href") || "#/account";
      if ((location.hash || "#/") === target) { e.preventDefault(); authNotice = null; route(); }
    });

    /* معالج واحد بس لكل نجمة في الموقع (أسعار ومواصلات ومفضلة).
       ممنوع أي معالج تاني على .star في ملف تاني: الضغطتين مع بعض كانوا
       بيحفظوا ويشيلوا في نفس الضغطة. */
    document.addEventListener("click", function (e) {
      var star = e.target.closest && e.target.closest(".star");
      if (!star) return;
      e.preventDefault();
      e.stopPropagation();
      var fid = star.getAttribute("data-fav");
      if (!fid) return;
      var nowOn = toggleFav(fid);
      /* نجوم المواصلات ليها توست؛ نجوم الأسعار زي ما هي بدون توست */
      if (window.EGY_FAVS && window.EGY_FAVS.isRoute(fid) && window.EGY_TOAST) {
        window.EGY_TOAST(nowOn ? "اتحفظ في المفضلة" : "اتشال من المفضلة");
      }
      if ((location.hash || "").indexOf("/favs") !== -1) renderFavs();
    }, true);

    /* جلسة طويلة مفتوحة: نعيد التحقق لما التاب يرجع للواجهة */
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState !== "visible") return;
      if (!store || !store.session || !store.session()) return;
      store.refreshAdmin().then(function () {
        paintAccountBtn();
        renderMenu();
        if ((location.hash || "") === "#/admin") route();
      });
    });

    var fromAuthLink = handleAuthFragment();
    if (window.EGY_NEWS) window.EGY_NEWS.wireLinks();
    wireBackButtons();
    paintAccountBtn();
    /* الصلاحية بتيجي من السيرفر بعد أول رسمة: نحدّث الزر ونعيد رسم ‎#/admin لو هو واقف عليه */
    store.refreshAdmin().then(function () {
      paintAccountBtn();
      renderMenu();
      if ((location.hash || "") === "#/admin") route();
    });
    /* /news/<slug> مسار حقيقي: لو إحنا عليه، بنرسم المقال بدل راوتر الهاش */
    var onArticlePath = window.EGY_NEWS ? window.EGY_NEWS.onPathArticle() : false;
    if (onArticlePath) setNav("news");
    window.addEventListener("hashchange", function () {
      /* إشعار التأكيد بيفضل ظاهر لحد ما يسيب صفحة الحساب (الرسمة بتتكرر بعد تحميل البيانات) */
      if ((location.hash || "") !== "#/account") authNotice = null;
      /* شيت البلاغ ما يفضلش مفتوح فوق صفحة تانية */
      closeReportSheet();
      route();
    });
    if (!onArticlePath) route();
    if (fromAuthLink) { location.hash = "#/account"; }

    if (!store || !store.configured()) renderTicker(BUNDLED_NOTICES);
    refreshPublic();
  }

  /* إعادة رسم الهيدر والقايمة من برّه (admin.js بعد تسجيل الخروج) */
  window.EGY_REPAINT_HEADER = function () { paintAccountBtn(); renderMenu(); };

  /* راوتر الهاش مكشوف لـ news.js: الرجوع من مقال لصفحة مش مقال لازم يعيد الرسم */
  window.EGY_ROUTE = route;
  /* news.js بينادي الحركة بعد ما يرسم قائمة أو مقال، عشان العنوان والكروت تدخل معاها */
  window.EGY_MOTION = function () { try { pageMotion(); } catch (e) {} };

  boot();
})();
