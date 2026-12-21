/* اسعار مصر — قسم «اسعار تذاكر القطارات»
   صفحة واحدة: اختيار محافظة المغادرة أو الوصول، بحث في المسارات، وكل مسار بيفتح على صفوف قطاراته
   بدرجاتها وأسعارها ومصادرها، ومعه زر «دفعت كام؟» لبلاغ الراكب. */
window.EGY_RAILWAY_UI = (function () {
  "use strict";

  var D = window.EGY_RAILWAY || { meta: {}, governorates: [], routes: [], tariff: [] };
  var MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو",
    "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
  var state = { fromGov: "", toGov: "", fromStation: "", toStation: "", q: "", mode: "all", day: "", routes: [], shown: 0, rendered: 0, open: "" };
  var CUR_HOST = null;

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function fmtDate(iso) {
    var p = String(iso || "").slice(0, 10).split("-");
    if (p.length < 3) return iso || "";
    var d = Number(p[2]), m = Number(p[1]);
    if (!d || !m) return iso || "";
    return d + " " + (MONTHS[m - 1] || "") + " " + p[0];
  }

  function travelLine(m) {
    var days = (m.travelDates || []).slice();
    if (!days.length) return "مواعيد السفر بتتحدث من بوابة الهيئة كل يوم.";
    var label = days.length === 1 ? "مواعيد يوم " + fmtDate(days[0])
      : "مواعيد أيام " + days.map(fmtDate).join(" · ");
    if (state.day) label = "مواعيد يوم " + fmtDate(state.day);
    return label + (m.verifiedDate ? " · آخر تحقق " + fmtDate(m.verifiedDate) : "") + ".";
  }

  function sampleDays(m) {
    var days = m.travelDates || (m.travelDate ? [m.travelDate] : []);
    if (!days.length) return "";
    if (days.length === 1) return "ليوم " + fmtDate(days[0]);
    return "ليومي " + days.map(fmtDate).join(" و").replace(/ (\d+ \S+ 2026)$/, " و$1");
  }

  function govName(id) {
    for (var i = 0; i < D.governorates.length; i++) if (D.governorates[i].id === id) return D.governorates[i].name;
    return id;
  }

  /* تطبيع عربي للبحث: همزات وألف مقصورة وتاء مربوطة وتشكيل */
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

  /* أسماء بديلة لنفس المحطة: المتراس هي المحطة المدرجة في الورديان */
  /* أسماء دارجة للبحث بس — مش بتتكتب على الكارت. «رمسيس» و«محطة مصر» مش أسماء محطات رسمية. */
  var STATION_ALIASES = {
    "المتراس": ["الورديان"], "الورديان": ["المتراس"],
    "القاهرة": ["رمسيس", "محطة رمسيس", "مصر"],
    "الإسكندرية": ["محطة مصر", "مصر"]
  };

  function hayFor(r) {
    var parts = [r.from, r.to, r.fromGovName, r.toGovName];
    [r.from, r.to].forEach(function (s) {
      (STATION_ALIASES[s] || []).forEach(function (a) { parts.push(a); });
    });
    return normAr(parts.join(" "));
  }

  /* «ال» البادئة بتتشال في المقارنة عشان «الضبع» تلاقي «الضبعة» */
  function stripAl(s) {
    return String(s || "").replace(/(^|\s)ال/g, "$1");
  }

  function buildSearchKey(r) {
    var parts = [r.from, r.to, r.fromGovName, r.toGovName];
    [r.from, r.to].forEach(function (s) {
      (STATION_ALIASES[s] || []).forEach(function (a) { parts.push(a); });
    });
    return stripAl(normAr(parts.join(" ")));
  }

  /* نفس المفتاح من غير مسافات — عشان «بور سعيد» تلاقي «بورسعيد» والعكس */
  function squash(s) { return String(s || "").replace(/[\s\u00a0\u200f\u200e]+/g, ""); }

  /* فهرس ومفاتيح بحث جاهزة — بتتحسب مرة واحدة عند التحميل، مش مع كل ضغطة حرف */
  var routeIndex = {};
  var searchKeys = {};
  (D.routes || []).forEach(function (r) {
    routeIndex[r.id] = r;
    searchKeys[r.id] = buildSearchKey(r);
  });

  function byMode(r) {
    if (state.mode === "short") return r.kind === "short";
    if (state.mode === "timed") {
      return r.trains.some(function (t) { return !!(t.timeDep || t.timeArr); });
    }
    return true;
  }

  /* dir = from: المسارات اللي بتغادر المحافظة · dir = to: المسارات اللي بتوصل لها */
  function pairGov(r, dir) { return dir === "to" ? r.fromGov : r.toGov; }

  /* «محافظات» لو الطرفين على مستوى محافظة، و«مراكز» لو محطة/مركز محلي جوه المحافظة */
  function routeLevel(r) {
    var sameA = String(r.from || "") === govName(r.fromGov);
    var sameB = String(r.to || "") === govName(r.toGov);
    return (sameA && sameB) ? "محافظات" : "مراكز";
  }

  function levelTag(txt) { return '<span class="rail-tag">' + esc(txt) + "</span>"; }

  /* فلتر المحافظتين: المغادرة والوصول، وكل واحدة ليها خيار «كل المحافظات» */
  function nearestDay() {
    var days = (D.meta && D.meta.travelDates) || [];
    if (!days.length) return "";
    var today = new Date();
    var iso = today.getFullYear() + "-" + String(today.getMonth() + 1).padStart(2, "0") + "-" + String(today.getDate()).padStart(2, "0");
    for (var i = 0; i < days.length; i++) if (days[i] >= iso) return days[i];
    return days[days.length - 1];
  }

  function applyDay(day) {
    var all = D.routesAll || D.routes || [];
    D.routesAll = all;
    state.day = day || "";
    if (!state.day) { D.routes = all; return; }
    D.routes = all.map(function (r) {
      var trains = (r.trains || []).filter(function (t) { return t.travelDate === state.day; });
      if (!trains.length) return null;
      var c = {};
      for (var k in r) if (Object.prototype.hasOwnProperty.call(r, k)) c[k] = r[k];
      c.trains = trains;
      var prices = trains.map(function (t) { return Number(t.price); }).filter(function (n) { return n > 0; });
      c.minPrice = prices.length ? String(Math.min.apply(null, prices)) : null;
      c.maxPrice = prices.length ? String(Math.max.apply(null, prices)) : null;
      c.pricedCount = prices.length;
      c.officialCount = prices.length;
      return c;
    }).filter(Boolean);
  }

  function filteredRoutes() {
    return (D.routes || []).filter(function (r) {
      if (!byMode(r)) return false;
      if (state.fromGov && r.fromGov !== state.fromGov) return false;
      if (state.toGov && r.toGov !== state.toGov) return false;
      if (state.fromStation && r.from !== state.fromStation) return false;
      if (state.toStation && r.to !== state.toStation) return false;
      return true;
    });
  }

  /* محطات المحافظة المختارة في الناحية دي */
  function stationOptions(side, gov) {
    if (!gov) return [];
    var counts = {};
    (D.routes || []).forEach(function (r) {
      if (!byMode(r)) return;
      if ((side === "from" ? r.fromGov : r.toGov) !== gov) return;
      var name = side === "from" ? r.from : r.to;
      if (!name) return;
      counts[name] = (counts[name] || 0) + 1;
    });
    return Object.keys(counts).sort(function (a, b) { return a.localeCompare(b, "ar"); })
      .map(function (n) { return { name: n, count: counts[n] }; });
  }

  /* لو اختار المغادرة بس: نرتّب الوجهات بالترتيب، والمسارات الجوّانية آخر الحاجة */
  function groupSide() {
    if (state.fromGov && !state.toGov) return "toGov";
    if (state.toGov && !state.fromGov) return "fromGov";
    return "";
  }

  function orderRoutes(list) {
    var gs = groupSide();
    if (!gs) return list;
    var own = gs === "toGov" ? state.fromGov : state.toGov;
    var order = {};
    (D.governorates || []).forEach(function (g, i) { order[g.id] = i; });
    return list.slice().sort(function (a, b) {
      var ai = a[gs] === own ? 1 : 0, bi = b[gs] === own ? 1 : 0;
      if (ai !== bi) return ai - bi;
      var ao = order[a[gs]] == null ? 999 : order[a[gs]];
      var bo = order[b[gs]] == null ? 999 : order[b[gs]];
      if (ao !== bo) return ao - bo;
      return String(a.from || "").localeCompare(String(b.from || ""), "ar");
    });
  }

  /* محافظات ليها مسارات فعلًا في الناحية دي، بترتيب النسخة، وكل واحدة بعدد مساراتها */
  function govOptions(side) {
    var counts = {};
    (D.routes || []).forEach(function (r) {
      if (!byMode(r)) return;
      var id = side === "from" ? r.fromGov : r.toGov;
      if (!id) return;
      counts[id] = (counts[id] || 0) + 1;
    });
    return (D.governorates || [])
      .map(function (g) { return { id: g.id, name: g.name, count: counts[g.id] || 0 }; });
  }

  /* البحث بيغطي أطراف المسار ومحافظاتهم — البيانات مفيهاش محطات وسطية */
  function searchRoutes(q) {
    var nq = stripAl(normAr(q));
    if (!nq) return [];
    var nqNS = squash(nq);
    var out = [];
    (D.routes || []).forEach(function (r) {
      if (!byMode(r)) return;
      var key = searchKeys[r.id] || (searchKeys[r.id] = buildSearchKey(r));
      if (key.indexOf(nq) >= 0 || (nqNS && squash(key).indexOf(nqNS) >= 0)) out.push(r);
    });
    return out;
  }

  /* أعلى درجة في المسار — عشان المدى الواسع يبقى واضح إنه من درجة تالتة لدرجة أولى/تالجو */
  function topClass(r) {
    var best = null;
    r.trains.forEach(function (t) {
      if (t.price && (!best || Number(t.price) > Number(best.price))) best = t;
    });
    if (!best) return "";
    return [best.service, best.class].filter(Boolean).join(" — ");
  }

  function priceText(min, max) {
    if (!min) return "";
    return min === max ? '<bdi>' + esc(min) + '</bdi> جنيه' :
      'من <bdi>' + esc(min) + '</bdi> لـ <bdi>' + esc(max) + '</bdi> جنيه';
  }

  function badgeHtml(t) {
    if (!t.badge) return '<span class="point-hold">السعر لسه مش موثوق</span>';
    var cls = t.badge === "official" ? "badge-official"
      : (t.badge === "press" || t.badge === "conflict") ? "badge-press" : "badge-independent";
    return '<span class="badge ' + cls + '">' + esc(t.badgeLabel) + '</span>';
  }

  /* ---------- المواعيد ---------- */
  var TIME_KIND = {
    "official": "ميعاد من حجز الهيئة",
    "schedule": "ميعاد من جدول الهيئة",
    "independent-directory": "ميعاد من دليل مستقل — مش جدول الهيئة"
  };

  /* الوقت مخزّن 24 ساعة في الداتا، وبيتعرض 12 ساعة + صباحًا/مساءً بخط صغير */
  function fmt12(hhmm) {
    var m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || "").trim());
    if (!m) return null;
    var h = parseInt(m[1], 10), mm = m[2];
    var h12 = h % 12; if (h12 === 0) h12 = 12;
    return { h: String(h12), m: mm, ap: h < 12 ? "صباحًا" : "مساءً", half: h < 12 ? "am" : "pm" };
  }

  function timeSpan(hhmm) {
    var t = fmt12(hhmm);
    if (!t) return esc(hhmm || "");
    return "<bdi>" + t.h + ":" + t.m + '</bdi><span class="rt-ap">' + t.ap + "</span>";
  }

  function rangeSpan(first, last) {
    var a = fmt12(first), b = fmt12(last);
    if (!a || !b) return esc(first || "");
    var tail = (a.half === b.half) ? "" : '<span class="rt-ap">' + b.ap + "</span>";
    return "<bdi>" + a.h + ":" + a.m + '</bdi><span class="rt-ap">' + a.ap + "</span>–" +
      "<bdi>" + b.h + ":" + b.m + "</bdi>" + tail;
  }

  function timesInText(txt) {
    return String(txt || "").replace(/(\d{1,2}):(\d{2})/g, function (all, hh, mm) {
      var t = fmt12(hh + ":" + mm);
      return t ? (t.h + ":" + t.m + " " + t.ap) : all;
    });
  }

  function timeChip(t) {
    var label = TIME_KIND[t.timeKind];
    if (!label) return "";
    var cls = (t.timeKind === "official" || t.timeKind === "schedule") ? "rt-official" : "rt-independent";
    var dated = (t.timeKind === "official" || t.timeKind === "schedule") && t.timeDate;
    var date = dated ? " · عينة " + esc(fmtDate(t.timeDate)) : "";
    var undated = (t.timeKind === "independent-directory" && !t.timeDate)
      ? '<span class="rt-undated">مواعيد غير مؤرخة</span>' : "";
    return '<span class="rt-src ' + cls + '">' + esc(label) + date + "</span>" + undated;
  }

  function timeHtml(t) {
    if (t.timeKind === "conflict") {
      var note = String(t.timeNote || "")
        .replace(/\(\s*([^()]*?)[،,]?\s*https?:\/\/[^()]*\)/g, "($1)")
        .replace(/https?:\/\/\S+/g, "")
        /* ملاحظات داخلية عن الجدول نفسه مبتخص القارئ */
        .replace(/\s*الخانتان متروكتان فارغتين\.?\s*/g, " ")
        .replace(/\s*دون تعميم\s*/g, " ")
        .replace(/\s+([،.:])/g, "$1")
        .replace(/\s{2,}/g, " ")
        .trim();
      var head = "", alts = [];
      var ci = note.indexOf(":");
      if (ci > 0) { head = note.slice(0, ci + 1); note = note.slice(ci + 1); }
      alts = note.split("|").map(function (x) {
        return x.replace(/\s*\(\s*/g, " (").replace(/\s*\)\s*/g, ") ")
          .replace(/\s+([،.:])/g, "$1").replace(/[\s.]+$/, "").trim();
      }).filter(Boolean);
      /* «?» في الجدول معناها الخانة مش منشورة — بنقولها بالعربي بدل علامة استفهام */
      alts = alts.map(function (a) {
        var sides = a.split("→");
        if (sides.length === 2) {
          var fix = function (v, word) {
            return /^\s*\?\s*(?=\(|$)/.test(v) ? v.replace(/^\s*\?/, word) : v;
          };
          return fix(sides[0], "قيام غير منشور") + "→" + fix(sides[1], "وصول غير منشور");
        }
        return a;
      });
      var headTxt = esc(t.timeNote || head);
      var altHtml;
      if (t.timeAlts && t.timeAlts.length) {
        /* كل بديل برابط مصدره — مفيش اختيار بينهم */
        altHtml = t.timeAlts.map(function (a) {
          var bits = [];
          bits.push(a.dep ? "قيام " + timeSpan(a.dep) : '<span class="rt-missing-inline">قيام غير منشور</span>');
          bits.push(a.arr ? "وصول " + timeSpan(a.arr) : '<span class="rt-missing-inline">وصول غير منشور</span>');
          return '<div class="rt-alt">' + bits.join('<span class="rt-arrow">←</span>') +
            '<a class="rt-alt-src" href="' + esc(a.url || t.timeSource || "#") + '" target="_blank" rel="noopener">' +
            esc(a.label || "المصدر") + " ↗</a></div>";
        }).join("");
      } else {
        altHtml = alts.map(function (a) { return '<div class="rt-alt">' + esc(timesInText(a)) + "</div>"; }).join("");
      }
      return '<div class="rail-time is-conflict"><p class="rt-conflict-head"><span class="rt-badge">تعارض في الميعاد</span>' +
        (headTxt ? '<span class="rt-note">' + headTxt + "</span>" : "") + "</p>" + altHtml +
        "</div>";
    }
    if (t.timeDep || t.timeArr) {
      /* فرق من دليل مستقل غير مؤرخ — سطر صغير جوه نفس صف الميعاد، مش بديل للميعاد الرسمي */
      var altNote = (t.timeAltNote && t.timeAltNote.length) ? t.timeAltNote.map(function (a) {
        return '<a class="rt-alt-inline" href="' + esc(a.url || "#") + '" target="_blank" rel="noopener">' +
          "دليل مستقل غير مؤرخ: " + timeSpan(a.dep) + " ← " + timeSpan(a.arr) + " ↗</a>";
      }).join("") : "";
      var bits = [];
      if (t.timeDep) bits.push('<span class="rt-dep">قيام ' + timeSpan(t.timeDep) + "</span>");
      if (t.timeArr) bits.push('<span class="rt-arr">وصول ' + timeSpan(t.timeArr) + "</span>");
      var partial = t.timePartial ? '<span class="rt-partial">وقت جزئي في المصدر</span>' : "";
      return '<p class="rail-time">' + bits.join('<span class="rt-arrow">←</span>') + " " + timeChip(t) + partial +
        (t.timeSource ? '<a class="rt-link" href="' + esc(t.timeSource) + '" target="_blank" rel="noopener">مصدر الميعاد ↗</a>' : "") +
        altNote + "</p>";
    }
    return '<p class="rail-time is-missing"><span class="rt-missing">الميعاد لسه مش منشور</span></p>';
  }

  /* ملخص مواعيد المسار: أقل وأكبر قيام بين صفوفه */
  /* عدد المحطات في الاتجاه الواحد: من صفوف القطارات اللي ليها قايمة محطات */
  function stopsStat(r) {
    var ns = [];
    (r.trains || []).forEach(function (t) { if (t.stops && t.stops.length) ns.push(t.stops.length); });
    if (!ns.length) return null;
    ns.sort(function (a, b) { return a - b; });
    return { min: ns[0], max: ns[ns.length - 1], trains: ns.length };
  }

  function arCount(n) {
    if (n === 1) return "محطة واحدة";
    if (n === 2) return "محطتان";
    if (n >= 3 && n <= 10) return n + " محطات";
    return n + " محطة";
  }

  function stopsCountText(r) {
    var st = stopsStat(r);
    if (!st) return "";
    return st.min === st.max ? arCount(st.min) : ("من " + st.min + " لـ " + st.max + " محطة");
  }

  /* الاتجاه التاني لنفس الزوج — عشان عدد المحطات يبان للاتجاهين */
  function reverseRoute(r) {
    for (var i = 0; i < (D.routes || []).length; i++) {
      var x = D.routes[i];
      if (x.from === r.to && x.to === r.from) return x;
    }
    return null;
  }

  function bothDirectionsCounts(r) {
    var mine = stopsCountText(r);
    var rev = reverseRoute(r);
    var theirs = rev ? stopsCountText(rev) : "";
    if (!mine && !theirs) return "";
    var bits = [];
    if (mine) bits.push('<span class="rail-dirc"><b>' + esc(r.from) + " ← " + esc(r.to) + ":</b> " + esc(mine) + "</span>");
    if (theirs) bits.push('<span class="rail-dirc"><b>' + esc(rev.from) + " ← " + esc(rev.to) + ":</b> " + esc(theirs) + "</span>");
    return '<div class="rail-intro rail-dir-counts"><span class="rail-dirc-head">عدد المحطات</span>' +
      bits.join("") + "</div>";
  }

  function routeTimes(r) {
    var deps = [];
    r.trains.forEach(function (t) { if (t.timeDep) deps.push(t.timeDep); });
    if (!deps.length) return "";
    deps.sort();
    var first = deps[0], last = deps[deps.length - 1];
    return first === last ? "قيام " + timeSpan(first) : "قيام " + rangeSpan(first, last);
  }

  function routeTimeNote(r) {
    var dates = {};
    r.trains.forEach(function (t) {
      if ((t.timeKind === "official" || t.timeKind === "schedule") && t.timeDate) dates[t.timeDate] = 1;
    });
    var list = Object.keys(dates).sort();
    if (!list.length) return "";
    return "مواعيد الهيئة عينة " + (list.length > 1 ? "ليومي " : "ليوم ") +
      list.map(fmtDate).join(" و") + "، مش جدول أسبوعي.";
  }

  /* الاتجاه اللي المصادر ما ظهرش فيه — بنقولها بصراحة بدل ما نسيب القايمة فاضية بلا تفسير */
  function routeAbsenceNote(r) {
    if (!r.timeAbsence) return "";
    return '<p class="rail-intro rail-absent">' + esc(r.timeAbsence) + "</p>";
  }

  /* أسماء نوع القطار بالشكل المختصر اللي المستخدم طلبه.
     المفتاح لازم يطابق قيمة البيانات بالحرف — اللي مش في الجدول بيفضل زي ما هو، ومفيش تخمين لنوع مش موجود. */
  var SVC_LABELS = {
    "تالجو": "تالجو",
    "ثانية مكيفة": "ثانية",
    "ثالثة مكيفة": "مكيف",
    "مكيف (ثالثة)": "مكيف",
    "ثالثة تهوية": "عادي تهوية",
    "ثالثة تهوية/تحيا مصر (لم يفصل المصدر)": "عادي تهوية",
    "مكيف عادي (نوع القطار غير محدد)": "مكيف عادي"
  };

  function svcShort(service) {
    var v = String(service == null ? "" : service).trim();
    if (!v) return "";
    return Object.prototype.hasOwnProperty.call(SVC_LABELS, v) ? SVC_LABELS[v] : v;
  }

  /* محطات التوقف: أسماء بالترتيب بس. الهيئة مش بتنشر ساعة للمحطات الوسيطة، فمفيش أي وقت هنا. */
  function stopsHtml(t) {
    if (!t.stops || !t.stops.length) return "";
    var last = t.stops.length - 1;
    var items = t.stops.map(function (name, i) {
      var tag = i === 0 ? levelTag("قيام") : (i === last ? levelTag("وصول") : "");
      /* رقم المحطة على نفس السطر — الترتيب زي ما هو في البيانات بالحرف */
      return '<li' + (i === 0 || i === last ? ' class="is-edge"' : "") + '>' +
        '<span class="rail-stop-line"><span class="rail-stop-i">' + (i + 1) + "</span>" +
        '<span class="rail-stop-name">' + esc(name) + "</span></span>" + tag + "</li>";
    }).join("");
    return '<details class="rail-stops"><summary>' +
      '<span class="rail-stops-lbl">محطات التوقف</span>' +
      '<span class="rail-stops-n">' + t.stops.length + " محطة</span>" +
      "</summary>" +
      '<ol class="rail-stops-list">' + items + "</ol>" +
      '<p class="rail-stops-note">البوابة بتعرض أسماء المحطات بالترتيب بس، ومش بتنشر توقيت للمحطات الوسيطة — مفيش ساعة جنب أي محطة في القائمة.</p>' +
      '<p class="rail-stops-note">القائمة بين المحطتين المختارتين مش المسار القومي كامل · عينة ' +
      esc(t.stopsDate ? fmtDate(t.stopsDate) : "19 ديسمبر 2026") +
      ' · محطة مش ظاهرة مش معناها إن القطار ما بيمرش بيها.</p>' +
      (t.stopsSource ? '<a class="rt-link" href="' + esc(t.stopsSource) + '" target="_blank" rel="noopener">مصدر المحطات ↗</a>' : "") +
      "</details>";
  }

  function trainHtml(t) {
    var no = t.trainNo ? ('قطار ' + esc(t.trainNo)) : "قطار غير محدد";
    var svc = svcShort(t.service);
    var cls = String(t.class == null ? "" : t.class).trim();
    if (cls && cls === String(t.service == null ? "" : t.service).trim()) cls = ""; /* مش بنكرر نفس النوع مرتين */
    var dist = t.distance ? ('المسافة <bdi>' + esc(t.distance) + '</bdi> كم') : "المسافة غير متاحة";
    var basis = t.distanceBasis === "official_booking" ? "حجز رسمي" :
      (t.distance ? "تقدير دليل" : "");
    var price = t.price ? ('<span class="rail-price"><bdi>' + esc(t.price) + '</bdi> <small>جنيه</small></span>') : "";
    var src = t.source ? '<a href="' + esc(t.source) + '" target="_blank" rel="noopener">المصدر ↗</a>' : "";
    (t.extraSources || []).forEach(function (u, i) {
      src += '<a class="rail-src-extra" href="' + esc(u) + '" target="_blank" rel="noopener">تأكيد ' + (i + 2) + ' ↗</a>';
    });
    return '<li class="rail-train' + (t.price ? "" : " is-noprice") + '">' +
      '<div class="rail-head"><span class="rail-no">' + no +
      (svc ? ' <span class="rail-svc">· ' + esc(svc) + '</span>' : "") + '</span></div>' +
      '<div class="rail-fig">' + (price || badgeHtml(t)) + (price ? badgeHtml(t) : "") +
      (cls ? '<span class="rail-class">' + esc(cls) + '</span>' : "") + '</div>' +
      timeHtml(t) +
      stopsHtml(t) +
      '<div class="rail-meta"><span>' + dist + (basis ? ' · ' + basis : '') + '</span>' +
      '<span>تحقق ' + esc(fmtDate(t.verified)) + '</span>' + src + '</div>' +
      (t.notes ? '<p class="rail-note">' + esc(t.notes) + '</p>' : '') + '</li>';
  }

  /* ---------- بلاغ «دفعت كام؟» على مسار قطار ---------- */

  var THROTTLE_MS = 45000, THROTTLE_MAX = 8, THROTTLE_WINDOW = 3600000;
  var TS_KEY = "egyprices-rail-report-ts";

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

  function sendReport(box) {
    var form = box.querySelector(".tr-report-form");
    if (!form) return;
    var send = form.querySelector(".tr-report-send");
    var fareRaw = String(form.fare.value || "").replace(",", ".").trim();
    var fare = Number(fareRaw);
    if (!fareRaw || !(fare >= 1 && fare <= 5000)) {
      say(box, "اكتب سعر تذكرة بين 1 و 5000 جنيه.", "err");
      form.fare.focus();
      return;
    }
    if (String(form.website.value || "") !== "") { say(box, "مش قادر أستقبل البلاغ.", "err"); return; }
    var wait = throttleLeft();
    if (wait > 0) { say(box, "استنى " + wait + " ثانية قبل ما تبعت بلاغ تاني.", "err"); return; }
    var S = window.EGY_STORE;
    if (!S || typeof S.reportFare !== "function" || !S.configured()) {
      say(box, "البلاغات مش متاحة دلوقتي، جرّب تاني بعدين.", "err");
      return;
    }
    send.disabled = true;
    say(box, "بيبعت…", "wait");
    var settled = false;
    var guard = setTimeout(function () {
      if (settled) return;
      settled = true;
      send.disabled = false;
      say(box, "السيرفر مش بيرد. البلاغ ما اتبعتش — اتأكد من النت وجرّب تاني.", "err");
    }, 15000);
    S.reportFare({
      routeId: form.getAttribute("data-route"),
      from: form.getAttribute("data-from"),
      to: form.getAttribute("data-to"),
      mode: "train",
      fare: Math.round(fare * 100) / 100,
      trackReport: true,
      comment: String(form.comment.value || "").trim().slice(0, 200),
      hp: ""
    }).then(function () {
      if (settled) return;
      settled = true;
      clearTimeout(guard);
      markSent();
      send.disabled = false;
      send.textContent = "اتبعت ✓";
      send.disabled = true;
      say(box, "تم استلام بلاغك ✓ هيظهر للمشرف في لوحة التحكم للمراجعة.", "ok");
      Array.prototype.forEach.call(form.querySelectorAll("input, select, textarea"), function (el) { el.disabled = true; });
    }, function (e) {
      if (settled) return;
      settled = true;
      clearTimeout(guard);
      send.disabled = false;
      send.textContent = "ابعت البلاغ";
      say(box, e && e.offline
        ? "البلاغ ما اتبعتش — مش قادر أوصل. اتأكد من النت وجرّب تاني."
        : "البلاغ ما اتبعتش دلوقتي. جرّب تاني بعد شوية، ولو فضل مش بيتبعت ابعتلنا من صفحة «الدعم».", "err");
    });
  }

  function wireReports(root) {
    Array.prototype.forEach.call(root.querySelectorAll(".tr-report"), function (box) {
      var open = box.querySelector(".tr-report-open");
      var form = box.querySelector(".tr-report-form");
      if (open && open.getAttribute("data-wired") !== "1") {
        open.setAttribute("data-wired", "1");
        open.addEventListener("click", function () {
          form.hidden = false;
          open.hidden = true;
          try { form.fare.focus(); } catch (e) {}
        });
      }
      if (form && form.getAttribute("data-wired") !== "1") {
        form.setAttribute("data-wired", "1");
        form.addEventListener("submit", function (e) {
          e.preventDefault();
          sendReport(box);
        });
      }
    });
  }

  /* زر «دفعت كام» بيتفعّل لما EGY_CONFIG.railReports تبقى true (بعد ما القيد في القاعدة يسمح بـmode=train) */
  function reportsOn() {
    return !!(window.EGY_CONFIG && window.EGY_CONFIG.railReports === true);
  }

  function reportHtml(r) {
    if (!reportsOn()) return "";
    return '<div class="tr-report">' +
      '<button type="button" class="tr-report-open">' +
      '<span class="tr-report-q">دفعت كام؟</span>' +
      '<span class="tr-report-cta">اضغط هنا</span></button>' +
      '<form class="tr-report-form" hidden novalidate data-route="' + esc(r.id) +
      '" data-from="' + esc(r.from || "") + '" data-to="' + esc(r.to || "") + '">' +
      '<div class="tr-report-fields">' +
      '<label class="tr-report-fare">سعر التذكرة <span class="tr-report-unit">جنيه</span>' +
      '<input name="fare" type="number" inputmode="decimal" step="0.25" min="1" max="5000" placeholder="مثال: 90" required></label>' +
      '</div>' +
      '<label class="tr-report-cmt"><span class="tr-report-note-l">اكتب ملاحظتك بكلامك <span class="tr-report-opt">(اختياري)</span></span>' +
      '<textarea name="comment" rows="3" maxlength="200" placeholder="مثال: دفعت 90 جنيه تالتة مكيفة النهاردة"></textarea></label>' +
      '<input class="tr-report-hp" name="website" type="text" tabindex="-1" autocomplete="off" aria-hidden="true">' +
      '<div class="tr-report-actions">' +
      '<button type="submit" class="btn btn-primary tr-report-send">ابعت البلاغ</button>' +
      '<p class="tr-report-msg" role="status"></p></div>' +
      '</form></div>';
  }

  /* ---------- رسم المسار ---------- */

  function routeHtml(r, idx) {
    var priced = r.trains.filter(function (t) { return t.price; }).length;
    var unpriced = r.trains.length - priced;
    var range = priceText(r.minPrice, r.maxPrice);
    var top = topClass(r);
    var topLine = (range && top && r.minPrice !== r.maxPrice)
      ? '<span class="rail-top">أعلى سعر: ' + esc(top) + '</span>' : "";
    return '<li><details class="rail-card" data-rail-route="' + esc(r.id) + '">' +
      '<summary class="rail-summary">' +
      '<span class="rail-pair">' +
      (idx ? '<span class="rail-idx" aria-hidden="true">' + idx + '</span>' : '') +
      '<span>' + esc(r.from) + '</span><span aria-label="إلى">←</span><span>' + esc(r.to) + '</span>' +
      levelTag(routeLevel(r)) + '</span>' +
      '<span class="rail-meta-line"><span>' + r.trains.length + ' قطار/درجة</span>' +
      (range ? '<span class="rail-range">' + range + '</span>' : '<span class="point-hold">السعر لسه مش موثوق</span>') +
      topLine +
      (unpriced && range ? '<span class="rail-unpriced">' + unpriced + ' بلا سعر</span>' : '') +
      (routeTimes(r) ? '<span class="rail-times">' + routeTimes(r) + '</span>' : '') +
      (r.kind === "short" && state.mode !== "short" ? '<span class="rail-kind">مسار قصير</span>' : '') +
      '<span class="rail-open" aria-hidden="true">التفاصيل</span>' +
      '</span></summary>' +
      '<div class="rail-body" data-lazy="1"></div></details></li>';
  }

  /* جسم المسار (القطارات + زر البلاغ) بيترسم أول مرة المسار يتفتح — مش مع كل رسم للقائمة */
  function routeBodyHtml(r) {
    return '<p class="rail-intro">' +
      ('من ' + esc(r.fromGovName) + ' لـ ' + esc(r.toGovName)) +
      (r.kind === "short" ? ' · مسار قصير (ضواحي ومراكز) — الأسعار من أدلة مستقلة، مش من حجز الهيئة'
        : ' · اتجاه واحد · السعر للدرجة الواحدة') + '</p>' +
      bothDirectionsCounts(r) +
      (routeTimeNote(r) ? '<p class="rail-intro rail-time-note">' + esc(routeTimeNote(r)) + '</p>' : '') +
      routeAbsenceNote(r) +
      '<ul class="rail-trains">' + r.trains.map(trainHtml).join('') + '</ul>' +
      reportHtml(r);
  }

  function wireLazy(host) {
    Array.prototype.forEach.call(host.querySelectorAll("details.rail-card[data-rail-route]"), function (d) {
      if (d.getAttribute("data-wired") === "1") return;
      d.setAttribute("data-wired", "1");
      d.addEventListener("toggle", function () {
        if (!d.open) return;
        var body = d.querySelector(".rail-body");
        if (!body || body.getAttribute("data-lazy") !== "1") return;
        var r = routeIndex[d.getAttribute("data-rail-route")];
        if (!r) return;
        body.innerHTML = routeBodyHtml(r);
        body.removeAttribute("data-lazy");
        wireReports(body);
        wireStops(body);
      });
    });
  }

  /* زرار محطات التوقف: لما القايمة تتفتح، لو الزرار طلع فوق حدود الشاشة نرجّعه في النص
     عشان المستخدم يشوف القايمة بتظهر تحته على طول بدل ما يحس إن الضغط ما عملش حاجة. */
  function wireStops(host) {
    Array.prototype.forEach.call(host.querySelectorAll("details.rail-stops"), function (d) {
      if (d.getAttribute("data-swired") === "1") return;
      d.setAttribute("data-swired", "1");
      d.addEventListener("toggle", function () {
        if (!d.open) return;
        var s = d.querySelector("summary");
        if (!s) return;
        var r = s.getBoundingClientRect();
        /* لو الزرار فوق حد الشاشة أو في نصها التحتاني، نطلّعه فوق عشان القايمة تبان تحته على طول */
        if (r.top < 8 || r.top > window.innerHeight * 0.45) {
          var hdr = document.querySelector("header.site-header");
          var off = (hdr ? hdr.getBoundingClientRect().height : 0) + 8;
          window.scrollTo({ top: window.scrollY + r.top - off, behavior: "smooth" });
        }
      });
    });
  }

  function tariffHtml() {
    var rows = D.tariff || [];
    if (!rows.length) return "";
    var inc = rows.filter(function (r) { return r.record_type === "fare_increase"; });
    var rnd = rows.filter(function (r) { return r.record_type === "rounding_rule"; });
    var none = rows.filter(function (r) { return r.record_type === "tariff_unavailable"; });
    var out = '<details class="rail-card rail-tariff"><summary class="rail-summary">' +
      '<span class="rail-pair"><span>آخر زيادة وقواعد التقريب</span></span>' +
      '<span class="rail-meta-line"><span>مرجع، مش أسعار شرائح</span></span></summary>' +
      '<div class="rail-body">' +
      '<p class="rail-intro">آخر زيادة عامة موثقة دخلت حيز التنفيذ ' + esc(fmtDate("2026-07-01")) + '. الأرقام دي نسب وقواعد تقريب، ومش سعر تذكرة لأي مسار.</p><ul class="rail-trains">';
    inc.forEach(function (r) {
      out += '<li class="rail-train"><div class="rail-head"><span class="rail-no">' + esc(r.service_ar) + '</span>' +
        '<span class="rail-svc">زيادة ' + esc(r.increase_pct) + '%</span></div>' +
        '<div class="rail-meta"><span>ساري ' + esc(fmtDate(r.effective_date)) + '</span>' +
        (r.source_url ? '<a href="' + esc(r.source_url) + '" target="_blank" rel="noopener">المصدر ↗</a>' : '') +
        '</div><p class="rail-note">' + esc(r.notes_ar) + '</p></li>';
    });
    rnd.forEach(function (r) {
      out += '<li class="rail-train"><div class="rail-head"><span class="rail-no">تقريب لأقرب ' + esc(r.round_to_egp) + ' جنيه</span>' +
        '<span class="rail-svc">' + esc(r.distance_min_km) + (r.distance_max_km ? '–' + esc(r.distance_max_km) : '+') + ' كم</span></div>' +
        '<div class="rail-meta">' + (r.source_url ? '<a href="' + esc(r.source_url) + '" target="_blank" rel="noopener">المصدر ↗</a>' : '') +
        '</div><p class="rail-note">' + esc(r.notes_ar) + '</p></li>';
    });
    none.forEach(function (r) {
      out += '<li class="rail-train is-noprice"><div class="rail-head"><span class="rail-no">' + esc(r.service_ar) + '</span></div>' +
        '<div class="rail-meta">' + (r.source_url ? '<a href="' + esc(r.source_url) + '" target="_blank" rel="noopener">المصدر ↗</a>' : '') +
        '</div><p class="rail-note">' + esc(r.notes_ar) + '</p></li>';
    });
    return out + '</ul></div></details>';
  }

  /* ---------- قائمة المسارات (بتترسم لوحدها عشان البحث ما يفقدش التركيز) ---------- */

  var PAGE_SIZE = 50;

  /* إعادة رسم كاملة: سطر النتيجة + أول دفعة كروت (كل كارت ملخص بس، الجسم بيتفتح عند الطلب) */
  /* رسالة فاضية بتقول مين اللي ضيّق النتيجة، وبتقول إيه المتاح بدل ما ضاع */
  function destsFrom(gov, side) {
    var out = {}, order = [];
    (D.routes || []).forEach(function (r) {
      if (!byMode(r)) return;
      if ((side === "from" ? r.fromGov : r.toGov) !== gov) return;
      var other = side === "from" ? r.toGov : r.fromGov;
      if (!out[other]) { out[other] = 0; order.push(other); }
      out[other] += 1;
    });
    var idx = {};
    (D.governorates || []).forEach(function (g, i) { idx[g.id] = i; });
    return order.sort(function (a, b) { return (idx[a] == null ? 999 : idx[a]) - (idx[b] == null ? 999 : idx[b]); })
      .map(function (id) { return { id: id, name: govName(id), n: out[id] }; });
  }

  function emptyHtml() {
    var from = state.fromGov ? govName(state.fromGov) : "";
    var to = state.toGov ? govName(state.toGov) : "";
    var st = state.fromStation || state.toStation;
    var head, hint = "";
    if (from && to) {
      var meta2 = (window.EGY_RAILWAY && window.EGY_RAILWAY.meta) || {};
      var note = (meta2.serviceNotes || []).filter(function (x) {
        return x.from === state.fromGov && x.to === state.toGov;
      })[0];
      if (note && !st) {
        return '<div class="card tr-empty"><b>مفيش قطار مباشر من ' + esc(from) + " لـ " + esc(to) + "</b>" +
          '<p class="muted">' + esc(note.note) + "</p></div>";
      }
      var known = meta2.noService || [];
      var noDirect = known.some(function (x) { return x.from === state.fromGov && x.to === state.toGov; });
      if (noDirect && !st) {
        return '<div class="card tr-empty"><b>مفيش خدمة مباشرة من ' + esc(from) + " لـ " + esc(to) + "</b>" +
          '<p class="muted">البوابة الرسمية اتراجعت لكل الاتجاهات: الاتجاه ده مش لاقي فيه قطار مباشر. ' +
          "جرّب محافظة تانية أو غيّر الوجهة.</p></div>";
      }
      head = "مفيش مسارات من " + from + " لـ " + to + " في البيانات المتاحة";
      var alts = destsFrom(state.fromGov, "from").filter(function (x) { return x.id !== state.toGov && x.id !== state.fromGov; });
      if (alts.length) {
        hint = "المتاح من " + from + ": " + alts.slice(0, 5).map(function (x) { return x.name; }).join(" · ") +
          (alts.length > 5 ? " وغيرها" : "") + ". اضغط «كل المحافظات» في الوصول عشان تشوفها.";
      }
    } else if (from) {
      head = "مفيش مسارات من " + from + (st ? " من محطة " + st : "") + " بالاختيار ده";
      hint = "جرّب محطة تانية أو غيّر نوع المسارات.";
    } else if (to) {
      head = "مفيش مسارات لـ " + to + (st ? " من محطة " + st : "") + " بالاختيار ده";
      hint = "جرّب محطة تانية أو غيّر نوع المسارات.";
    } else {
      head = "مفيش مسارات بالاختيار ده";
      hint = "جرّب «كل المحافظات» في الفلتر أو غيّر نوع المسارات.";
    }
    return '<div class="card tr-empty"><b>' + esc(head) + "</b>" +
      (hint ? '<p class="muted">' + esc(hint) + "</p>" : "") + "</div>";
  }

  function paintList(host) {
    var q = stripAl(normAr(state.q));
    var routes, line;
    if (q.length >= 1) {
      routes = searchRoutes(state.q);
      line = '<p class="point-intro rail-result-line">' +
        (routes.length ? 'نتايج البحث عن «' + esc(state.q.trim()) + '»: ' + routes.length + ' مسار'
          : 'مفيش مسار فيه «' + esc(state.q.trim()) + '» — جرّب اسم محطة أو محافظة تانية') +
        ' <button type="button" class="rail-clear">مسح البحث</button></p>';
    } else {
      routes = orderRoutes(filteredRoutes());
      var trains = routes.reduce(function (n, r) { return n + r.trains.length; }, 0);
      var where;
      if (state.fromGov && state.toGov) where = ' من ' + govName(state.fromGov) + ' لـ ' + govName(state.toGov);
      else if (state.fromGov) where = ' من ' + govName(state.fromGov);
      else if (state.toGov) where = ' واصلة لـ ' + govName(state.toGov);
      else where = ' في كل المحافظات';
      line = '<p class="point-intro">' + esc(String(trains)) + ' صف قطار/درجة في ' + esc(String(routes.length)) +
        ' مسار' + esc(where) +
        (state.mode === "short" ? ' (مسارات قصيرة)' : state.mode === "timed" ? ' (مسارات فيها مواعيد منشورة)' : '') + '.</p>';
    }
    state.routes = routes;
    state.shown = PAGE_SIZE;
    state.rendered = 0;
    host.innerHTML = line + '<div id="rail-cards"></div><div id="rail-more"></div>' +
      (routes.length ? "" : (q.length >= 1 ? "" : emptyHtml()));
    appendCards(host);
    var clear = host.querySelector(".rail-clear");
    if (clear) clear.addEventListener("click", function () {
      state.q = "";
      var inp = document.getElementById("rail-q");
      if (inp) { inp.value = ""; inp.focus(); }
      paintList(host);
    });
  }

  /* الدفعة التالية: innerHTML واحد لكل 50 كارت + ربط الفتح المتأخر */
  function appendCards(host) {
    var box = host.querySelector("#rail-cards"), more = host.querySelector("#rail-more");
    if (!box) return;
    var from = state.rendered || 0;
    var to = Math.min(state.shown, state.routes.length);
    if (to <= from) return;
    var ul = document.createElement("ul");
    ul.className = "rail-list";
    var gs = groupSide();
    var own = gs === "toGov" ? state.fromGov : state.toGov;
    var lastG = null;
    var html = [];
    state.routes.slice(from, to).forEach(function (r, i) {
      if (gs) {
        var g = r[gs];
        if (g !== lastG) {
          lastG = g;
          html.push('<li class="rail-grp">' + esc(govName(g)) +
            (g === own ? ' <span class="rail-grp-n">جوّه المحافظة</span>' : "") + "</li>");
        }
      }
      html.push(routeHtml(r, from + i + 1));
    });
    ul.innerHTML = html.join("");
    box.appendChild(ul);
    state.rendered = to;
    wireLazy(box);
    if (state.routes.length > to) {
      more.innerHTML = '<button type="button" class="rail-more-btn">اعرض المزيد (' +
        (state.routes.length - to) + ')</button>';
      more.querySelector(".rail-more-btn").addEventListener("click", function () {
        state.shown = state.rendered + PAGE_SIZE;
        appendCards(host);
      });
    } else {
      more.innerHTML = "";
    }
  }

  /* ---------- تعديلات المشرف على أرقام القطارات ---------- */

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
    var list = document.getElementById("rail-list");
    if (list) paintList(list);
  }

  function loadOverrides() {
    if (ovTried) return;
    var S = window.EGY_STORE;
    if (!S || typeof S.railwayOverrides !== "function" || !S.configured()) { ovTried = true; return; }
    ovTried = true;
    S.railwayOverrides().then(applyOverrides, function () {});
  }

  function render(host) {
    CUR_HOST = host;
    /* البيانات بقت بتتحمّل متأخر — لو الملف وصل بعد تحميل الكود، نقراه هنا */
    if (window.EGY_RAILWAY && window.EGY_RAILWAY.routes && !(D.routes || []).length) {
      D = window.EGY_RAILWAY;
      state.day = "";
    }
    if (!state.day) applyDay(nearestDay());
    var m = D.meta || {};
    var qs = (location.hash || "").split("?")[1] || "";
    function raw(name) {
      var m = new RegExp("(?:^|&)" + name + "=([^&]*)").exec(qs);
      return m ? decodeURIComponent(m[1]) : "";
    }
    var known = {};
    (D.governorates || []).forEach(function (g) { known[g.id] = g.name; });

    state.fromGov = raw("from");
    state.toGov = raw("to");
    state.fromStation = raw("fs");
    state.toStation = raw("ts");
    /* روابط قديمة: gov=...&dir=to|from */
    var legacyGov = raw("gov");
    var legacyDir = raw("dir");
    if (legacyGov && known[legacyGov]) {
      if (legacyDir === "to") state.toGov = state.toGov || legacyGov;
      else state.fromGov = state.fromGov || legacyGov;
    }
    if (state.fromGov && !known[state.fromGov]) state.fromGov = "";
    if (state.toGov && !known[state.toGov]) state.toGov = "";
    if (state.fromStation && stationOptions("from", state.fromGov).every(function (x) { return x.name !== state.fromStation; })) state.fromStation = "";
    if (state.toStation && stationOptions("to", state.toGov).every(function (x) { return x.name !== state.toStation; })) state.toStation = "";

    var modeVal = raw("mode");
    state.mode = (modeVal === "short" || modeVal === "timed") ? modeVal : "all";

    function selLabel(side, label) {
      var cur = side === "from" ? state.fromGov : state.toGov;
      var st = side === "from" ? state.fromStation : state.toStation;
      var open = state.open === side;
      var val = cur ? known[cur] : "كل المحافظات";
      if (st) val += " · " + st;
      return '<button type="button" class="rail-sel' + (open ? " is-open" : "") + '" data-sel="' + side +
        '" aria-expanded="' + (open ? "true" : "false") + '">' +
        '<span class="rail-sel-l">' + esc(label) + '</span>' +
        '<span class="rail-sel-v">' + esc(val) + '</span>' +
        '</button>';
    }

    function stationLabel(side) {
      var gov = side === "from" ? state.fromGov : state.toGov;
      if (!gov) return "";
      var cur = side === "from" ? state.fromStation : state.toStation;
      var open = state.open === "st" + side;
      return '<button type="button" class="rail-sel rail-sel-st' + (open ? " is-open" : "") + '" data-sel="st' + side +
        '" aria-expanded="' + (open ? "true" : "false") + '">' +
        '<span class="rail-sel-l">' + (side === "from" ? "حدد محطة المغادرة" : "حدد محطة الوصول") + '</span>' +
        '<span class="rail-sel-v">' + esc(cur || "كل المحطات") + '</span></button>';
    }

    var selRow = '<div class="rail-sel-row" role="group" aria-label="فلتر المحافظات">' +
      selLabel("from", "حدد محافظة المغادرة") + selLabel("to", "حدد محافظة الوصول") + "</div>";

    var stRow = (state.fromGov || state.toGov)
      ? '<div class="rail-sel-row rail-sel-row-st">' + stationLabel("from") + stationLabel("to") + "</div>"
      : "";

    var selPanel = "";
    if (state.open && state.open.indexOf("st") === 0) {
      var sSide = state.open.slice(2);
      var sGov = sSide === "from" ? state.fromGov : state.toGov;
      var sCur = sSide === "from" ? state.fromStation : state.toStation;
      var sOpts = stationOptions(sSide, sGov);
      var sItems = ['<button type="button" class="rail-sel-item" data-pickst="' + sSide + ':" aria-pressed="' +
        (sCur === "" ? "true" : "false") + '">كل المحطات</button>'];
      sOpts.forEach(function (x) {
        sItems.push('<button type="button" class="rail-sel-item" data-pickst="' + sSide + ":" + esc(x.name) +
          '" aria-pressed="' + (sCur === x.name ? "true" : "false") + '">' + esc(x.name) +
          '<span class="rail-sel-n">' + esc(String(x.count)) + "</span></button>");
      });
      selPanel = '<div class="rail-sel-panel" role="listbox" aria-label="المحطات">' + sItems.join("") + "</div>";
    } else if (state.open) {
      var side = state.open;
      var cur = side === "from" ? state.fromGov : state.toGov;
      var opts = govOptions(side);
      var items = ['<button type="button" class="rail-sel-item" data-pick="' + side + ':" aria-pressed="' +
        (cur === "" ? "true" : "false") + '">كل المحافظات</button>'];
      opts.forEach(function (g) {
        items.push('<button type="button" class="rail-sel-item" data-pick="' + side + ":" + esc(g.id) +
          '" aria-pressed="' + (cur === g.id ? "true" : "false") + '">' + esc(g.name) +
          '<span class="rail-sel-n">' + esc(String(g.count)) + "</span></button>");
      });
      selPanel = '<div class="rail-sel-panel" role="listbox" aria-label="' +
        (side === "from" ? "محافظة المغادرة" : "محافظة الوصول") + '">' + items.join("") + "</div>";
    }

    var destRow = "";
    if (state.fromGov && !state.toGov) {
      var cnt = {};
      filteredRoutes().forEach(function (r) { cnt[r.toGov] = (cnt[r.toGov] || 0) + 1; });
      var order = {};
      (D.governorates || []).forEach(function (g, i) { order[g.id] = i; });
      var dests = Object.keys(cnt).sort(function (a, b) {
        var ai = a === state.fromGov ? 1 : 0, bi = b === state.fromGov ? 1 : 0;
        if (ai !== bi) return ai - bi;
        return (order[a] == null ? 999 : order[a]) - (order[b] == null ? 999 : order[b]);
      });
      destRow = '<div class="rail-dests" role="group" aria-label="الوجهات">' +
        '<span class="rail-dests-l">الوجهات</span>' +
        dests.map(function (id) {
          return '<button type="button" class="rail-dest" data-dest="' + esc(id) + '">' + esc(govName(id)) +
            '<span class="rail-dest-n">' + cnt[id] + "</span></button>";
        }).join("") + "</div>";
    }

    var modeToggle = '<div class="tr-views rail-modes" role="group" aria-label="نوع المسارات">' +
      '<button type="button" data-rail-mode="all" aria-pressed="' + (state.mode === "all") + '">كل المسارات</button>' +
      '<button type="button" data-rail-mode="short" aria-pressed="' + (state.mode === "short") + '">مسارات قصيرة</button>' +
      '<button type="button" data-rail-mode="timed" aria-pressed="' + (state.mode === "timed") + '">فيها مواعيد</button></div>';

    var heroFrom = state.fromGov ? known[state.fromGov] : "";
    var heroTo = state.toGov ? known[state.toGov] : "";

    host.innerHTML = '<section class="tr-hero point-hero"><h1>اسعار تذاكر القطارات</h1>' +
      '<p class="tr-meta">' + (heroFrom && heroTo
        ? 'من <b>' + esc(heroFrom) + '</b> لـ <b>' + esc(heroTo) + '</b>'
        : heroFrom ? 'من <b>' + esc(heroFrom) + '</b> لأي محافظة'
        : heroTo ? 'من أي محافظة لـ <b>' + esc(heroTo) + '</b>'
        : '<b>كل المحافظات</b>') + '</p></section>' +
      '<section class="point-panel"><h2 id="rail-title">المسارات</h2>' + selRow + stRow + selPanel + destRow + modeToggle +
      '<p class="point-intro">' + travelLine(m) + '</p>' +
      '<p class="point-intro">السعر مربوط بالقطار والدرجة، مش بالمسار لوحده. ' +
      esc(m.coverageNote || ('العينة من ' + String(m.origins || 0) + ' محافظة مغادرة و' +
        String(m.destinationGovernorates || 0) + ' محافظة وصول.')) + '</p>' +
      '<p class="point-intro">' + esc(m.sampleNote || ('أسعار «رسمي (حجز الهيئة)» عينة ظاهرة على بوابة الحجز ' +
        sampleDays(m) + '، مش تعريفة دائمة، والسعر عند الشراء قد يختلف.')) + '</p>' +
      (m.shortRoutes ? '<p class="point-intro">مسارات قصيرة (ضواحي ومراكز): ' +
        esc(String(m.shortRoutes.pairs)) + ' مقطعًا و' + esc(String(m.shortRoutes.rows)) +
        ' صف قطار — منها ' + esc(String(m.shortRoutes.priced)) + ' بسعر منشور في دليل مستقل و' +
        esc(String(m.shortRoutes.unverified)) + ' من غير سعر منشور. مش أسعار حجز الهيئة.</p>' : "") +
      '<label class="tr-search rail-search"><input id="rail-q" type="search" autocomplete="off" ' +
      'placeholder="ابحث بمحطة أو محافظة: أسوان، رمسيس، الإسكندرية…" aria-label="بحث في المسارات" value="' +
      esc(state.q) + '"></label>' +
      '<div id="rail-list"></div>' +
      tariffHtml() + '</section>';

    var list = host.querySelector("#rail-list");
    state.q = "";
    paintList(list);
    loadOverrides();

    var input = host.querySelector("#rail-q");
    var timer = null;
    input.addEventListener("input", function () {
      state.q = input.value;
      clearTimeout(timer);
      timer = setTimeout(function () { paintList(list); }, 150);
    });

    Array.prototype.forEach.call(host.querySelectorAll("[data-sel]"), function (b) {
      b.addEventListener("click", function () {
        var side = b.getAttribute("data-sel");
        state.open = state.open === side ? "" : side;
        render(host);
      });
    });
    Array.prototype.forEach.call(host.querySelectorAll("[data-pick]"), function (b) {
      b.addEventListener("click", function () {
        var v = b.getAttribute("data-pick") || "";
        var i = v.indexOf(":");
        var side = v.slice(0, i);
        var gid = v.slice(i + 1);
        state.open = "";
        location.hash = trainsHash(side === "from" ? gid : state.fromGov, side === "to" ? gid : state.toGov, state.mode,
          side === "from" ? "" : state.fromStation, side === "to" ? "" : state.toStation);
      });
    });
    Array.prototype.forEach.call(host.querySelectorAll("[data-pickst]"), function (b) {
      b.addEventListener("click", function () {
        var v = b.getAttribute("data-pickst") || "";
        var i = v.indexOf(":");
        var side = v.slice(0, i);
        var name = v.slice(i + 1);
        state.open = "";
        location.hash = trainsHash(state.fromGov, state.toGov, state.mode,
          side === "from" ? name : state.fromStation, side === "to" ? name : state.toStation);
      });
    });
    Array.prototype.forEach.call(host.querySelectorAll("[data-dest]"), function (b) {
      b.addEventListener("click", function () {
        location.hash = trainsHash(state.fromGov, b.getAttribute("data-dest"), state.mode, state.fromStation, "");
      });
    });
    Array.prototype.forEach.call(host.querySelectorAll("[data-rail-mode]"), function (b) {
      b.addEventListener("click", function () {
        var next = b.getAttribute("data-rail-mode");
        if (next === state.mode) return;
        Array.prototype.forEach.call(host.querySelectorAll("[data-rail-mode]"), function (x) {
          x.setAttribute("aria-pressed", x === b ? "true" : "false");
        });
        location.hash = trainsHash(state.fromGov, state.toGov, next);
      });
    });
  }

  /* رابط الصفحة بيحمل الاختيارين، فالرجوع أو المشاركة بيفضلوا زي ما هما */
  function trainsHash(from, to, mode, fs, ts) {
    var p = [];
    if (from) p.push("from=" + encodeURIComponent(from));
    if (to) p.push("to=" + encodeURIComponent(to));
    if (fs) p.push("fs=" + encodeURIComponent(fs));
    if (ts) p.push("ts=" + encodeURIComponent(ts));
    if (mode && mode !== "all") p.push("mode=" + mode);
    return "#/trains" + (p.length ? "?" + p.join("&") : "");
  }

  function centerChip(host) {
    var box = host.querySelector(".point-areas");
    if (!box) return;
    var on = box.querySelector('[aria-pressed="true"]');
    if (!on || box.scrollWidth <= box.clientWidth + 1) return;
    var r = box.getBoundingClientRect();
    var vh = window.innerHeight || document.documentElement.clientHeight || 0;
    if (r.top < 0 || r.bottom > vh) return;
    if (on.scrollIntoView) on.scrollIntoView({ block: "nearest", inline: "center" });
  }

  return { render: render, applyOverrides: applyOverrides };
})();
