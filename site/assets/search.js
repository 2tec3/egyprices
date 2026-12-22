/* اسعار مصر — بحث ذكي في الموقع كله
   كل الحساب جوه المتصفح على بيانات الموقع نفسها (المدمجة أو المحمّلة)،
   مفيش أي خدمة خارجية ومفيش أي طلب شبكة غير مقالات الموقع نفسها. */
window.EGY_SEARCH = (function () {
  "use strict";

  /* ---------- تطبيع عربي ---------- */

  var DIACRITICS = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;

  function norm(s) {
    return String(s == null ? "" : s)
      .replace(DIACRITICS, "")
      .replace(/[أإآٱ]/g, "ا")
      .replace(/ى/g, "ي")
      .replace(/ؤ/g, "و")
      .replace(/ئ/g, "ي")
      .replace(/ة/g, "ه")
      .replace(/[٠-٩]/g, function (d) { return String(d.charCodeAt(0) - 1632); })
      .replace(/[۰-۹]/g, function (d) { return String(d.charCodeAt(0) - 1776); })
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim()
      .toLowerCase();
  }

  /* ---------- مرادفات مصرية ----------
     الكلمة اللي الناس بتكتبها ← الكلمات اللي بنبص عليها في البيانات.
     كل مجموعة بتتطبع في الاتجاهين، وبتتخزن بعد التطبيع (ة→ه، أإآ→ا، ى→ي). */
  var SYN_GROUPS = [
    ["دجاج", "فراخ", "دواجن", "فرخة", "دجاجة", "فراخة"],
    ["بطاطا", "بطاطس"],
    ["لبن", "حليب"],
    ["بيض", "بيضة", "بيضات"],
    ["ارز", "رز"],
    ["عيش", "خبز"],
    ["مكرونة", "معكرونة", "مكرونه"],
    ["لحمة", "لحم", "لحوم", "لحوم حمراء", "بتلو", "ضاني", "جاموسي", "كندوز"],
    ["كبدة", "كبده", "كبد", "قوانص"],
    ["سمك", "اسماك", "أسماك"],
    ["بن", "قهوة"],
    ["شاي", "شاى"],
    ["سكر", "سكره"],
    ["زيت", "زيوت"],
    ["فول", "فول مدمس"],
    ["طماطم", "طماطة", "بندورة"],
    ["بصل", "بصلة"],
    ["عسل", "عسل نحل"],
    ["ذرة", "ذره"],
    ["اسمنت", "أسمنت", "سمنت"],
    ["حديد", "حديد تسليح"],
    ["سولار", "ديزل"],
    ["بوتاجاز", "انبوبة", "أنبوبة", "اسطوانة"],
    ["مواصلات", "أجرة", "اجرة", "تاكسي", "سرفيس"],
    ["قطار", "قطارات", "سكة حديد"],
    ["دولار", "امريكي", "أمريكي"],
    ["ذهب", "دهب"],
    ["فضة", "فضه"]
  ];
  var SYN = {};
  SYN_GROUPS.forEach(function (group) {
    var keys = group.map(norm).filter(Boolean);
    keys.forEach(function (k) {
      var list = SYN[k] || (SYN[k] = []);
      keys.forEach(function (other) { if (other !== k && list.indexOf(other) < 0) list.push(other); });
    });
  });

  /* كل البدائل لكلمة واحدة (الكلمة نفسها الأول) */
  function variants(t) {
    var b = bare(t);
    var out = [t];
    if (b !== t) out.push(b);
    (SYN[t] || []).forEach(function (x) { if (out.indexOf(x) < 0) out.push(x); });
    (SYN[b] || []).forEach(function (x) { if (out.indexOf(x) < 0) out.push(x); });
    return out;
  }

  /* مطابقة نص حر: كل كلمة في البحث لازم تظهر (هي أو مرادفها) جوه النص،
     والكلمة اللي جزء من اسم أطول بتتحسب برضه. */
  /* كلمة قصيرة (3 حروف أو أقل) لازم تبدأ كلمة كاملة — عشان «بن» ما تمسكش «بنزين»،
     و«بيض» ما تمسكش «أبيض». الكلمة الطويلة ينفع تيجي جوه كلمة أطول. */
  function hitWord(h, v) {
    if (!v) return false;
    /* substring في أي موضع للكلمات من 3 حروف وطالع (عشان «فرا» تلاقي «فراخ»)،
       وبداية كلمة للكلمات الأقصر (عشان «بن» ما تمسكش «حسبن» لكن تمسك «بنزين»). */
    if (h.indexOf(v) >= 0) {
      /* 4 حروف وطالع: substring في أي موضع. 3 حروف: بداية كلمة بس،
         عشان «بيض» ما تمسكش «أبيض» و«فرا» تمسك «فراخ». */
      if (v.length >= 4) return true;
      return (" " + h).indexOf(" " + v) >= 0;
    }
    return false;
  }

  function match(hay, q) {
    var h = norm(hay);
    var toks = tokens(q);
    if (!toks.length) return true;
    return toks.every(function (t) {
      return variants(t).some(function (v) { return hitWord(h, v); });
    });
  }

  /* كلمات السؤال اللي مش جزء من اسم الحاجة */
  var STOP = {};
  ("سعر اسعار بكام كام كم اليوم دلوقتي النهارده جنيه جنية كيلو الكيلو جرام ايه ايش\n" +
   "من في على عن الي اللي هو هي ما ماذا بخصوص عايز عاوز ابحث دور لي\n" +
   "قطار قطارات تذكره تذكرة خط خطوط مواصلات مواصله اجره اجرة").split(/\s+/).forEach(function (w) {
    if (w) STOP[norm(w)] = 1;
  });

  function bare(w) { return w.length > 4 ? w.replace(/^ال/, "") : w; }

  function tokens(q) {
    var out = [];
    norm(q).split(/\s+/).forEach(function (t) {
      if (!t || t.length < 2 || STOP[t]) return;
      var b = bare(t);
      if (out.indexOf(b) < 0) out.push(b);
    });
    return out;
  }

  function lev(a, b) {
    if (a === b) return 0;
    var m = a.length, n = b.length;
    if (!m) return n;
    if (!n) return m;
    if (Math.abs(m - n) > 2) return 3;
    var prev = [], cur = [], i, j;
    for (j = 0; j <= n; j++) prev[j] = j;
    for (i = 1; i <= m; i++) {
      cur[0] = i;
      for (j = 1; j <= n; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1));
      }
      var t = prev; prev = cur; cur = t;
    }
    return prev[n];
  }

  /* ---------- الفهرس ---------- */

  var idx = { built: false, items: [], trains: [], articles: [], articlesTried: false };

  function pushPrice(p) {
    var v = p.value != null ? p.value : null;
    var range = p.valueMin != null && p.valueMax != null && p.valueMin !== p.valueMax;
    idx.items.push({
      type: "price",
      id: p.id,
      title: p.name || "",
      sub: (p.group || "") + (p.unit ? " · " + p.unit : ""),
      key: norm([p.name, p.group, p.category, p.badgeDetail].join(" ")),
      href: "/p/" + encodeURIComponent(p.id),
      price: range ? (p.valueMin + "–" + p.valueMax) : v,
      unit: p.unit || "",
      badge: p.badge || "",
      badgeDetail: p.badgeDetail || "",
      source: p.sourceName || "",
      sourceDate: p.sourceDate || "",
      checkedAt: p.checkedAt || ""
    });
  }

  function pushTrains(r) {
    (r.trains || []).forEach(function (t) {
      var no = String(t.trainNo || "").trim();
      var dep = t.timeDep || "", arr = t.timeArr || "";
      idx.trains.push({
        type: "train",
        no: no,
        title: (no ? "قطار " + no : "قطار") + (t.service ? " · " + t.service : "") +
          " — " + (r.from || "") + " ← " + (r.to || ""),
        sub: [t.class, t.price ? t.price + " جنيه" : "", dep ? "قيام " + dep : "", arr ? "وصول " + arr : ""]
          .filter(Boolean).join(" · "),
        key: norm([no, t.service, t.class, r.from, r.to, r.fromGovName, r.toGovName].join(" ")),
        numKey: norm(no),
        href: "#/trains" + (r.fromGov ? "?from=" + encodeURIComponent(r.fromGov) : "") +
          (r.toGov ? (r.fromGov ? "&" : "?") + "to=" + encodeURIComponent(r.toGov) : ""),
        price: t.price, cls: t.class, dep: dep, arr: arr
      });
    });
  }

  function pushRoute(r) {
    var n = (r.trains || []).length;
    var lo = r.minPrice, hi = r.maxPrice;
    var priceTxt = (lo > 0 && hi > 0 && hi !== lo) ? "من " + lo + " لـ " + hi + " جنيه"
      : (lo > 0 ? "من " + lo + " جنيه" : "");
    idx.items.push({
      type: "route",
      title: (r.from || r.fromGovName || "") + " ← " + (r.to || r.toGovName || ""),
      sub: "قطارات · " + n + " صف قطار/درجة" + (priceTxt ? " · " + priceTxt : ""),
      key: norm([r.from, r.to, r.fromGovName, r.toGovName].join(" ")),
      href: "#/trains" + (r.fromGov ? "?from=" + encodeURIComponent(r.fromGov) : "") +
        (r.toGov ? (r.fromGov ? "&" : "?") + "to=" + encodeURIComponent(r.toGov) : "")
    });
  }

  function pushLine(r) {
    var fare = (r.fares || [])[0];
    idx.items.push({
      type: "line",
      title: (r.from || r.label || r.id) + (r.to ? " ← " + r.to : ""),
      sub: "مواصلات" + (fare && fare.fare ? " · " + fare.fare + " جنيه" : ""),
      key: norm([r.from, r.to, r.label, r.id, r.gov].join(" ")),
      href: "#/transport?gov=" + encodeURIComponent(r.gov || "alexandria")
    });
  }

  function buildIndex() {
    if (idx.built) return;
    idx.built = true;
    var P = window.EGY_PRICES || {};
    (P.prices || []).forEach(pushPrice);
    var R = window.EGY_RAILWAY || {};
    (R.routes || []).forEach(pushRoute);
    (R.routes || []).forEach(pushTrains);
    var T = window.EGY_TRANSPORT || {};
    (T.routes || []).forEach(pushLine);
  }

  function loadArticles() {
    if (idx.articlesTried) return;
    var S = window.EGY_STORE;
    if (!S || typeof S.loadArticles !== "function" || !S.configured()) { idx.articlesTried = true; return; }
    idx.articlesTried = true;
    S.loadArticles({ kind: "all", limit: 60, offset: 0 }).then(function (rows) {
      idx.articles = (rows || []).map(function (a) {
        return {
          type: "article",
          title: a.title || a.slug,
          sub: "مقال" + (a.source_name ? " · " + a.source_name : ""),
          key: norm([a.title, a.summary, (a.tags || []).join(" "), a.kind].join(" ")),
          href: "/news/" + encodeURIComponent(a.slug),
          date: a.published_at || ""
        };
      });
      if (panelOpen()) paint();
    }, function () {});
  }

  /* ---------- الترتيب ---------- */

  function score(item, toks, full) {
    var s = 0, hit = 0, strong = 0;
    var key = item.key;
    if (!key) return 0;
    if (full && key.indexOf(full) >= 0) s += 40;
    var words = key.split(" ");
    toks.forEach(function (t) {
      var alts = variants(t);
      for (var a = 0; a < alts.length; a++) {
        var v = alts[a];
        if (!v) continue;
        if (key.indexOf(v) === 0) { s += (a ? 11 : 14); hit++; strong++; return; }
        if ((" " + key).indexOf(" " + v) >= 0) { s += (a ? 8 : 10); hit++; strong++; return; }
        if (key.indexOf(v) >= 0) { s += (a ? 6 : 7); hit++; strong++; return; }
      }
      for (var i = 0; i < words.length; i++) {
        var w = bare(words[i]);
        if (w.length < 3) continue;
        var d = lev(t, w);
        if (d === 1 && t.length >= 5) { s += 4; hit++; return; }
        if (d === 2 && t.length >= 7) { s += 2; hit++; return; }
      }
    });
    if (!hit) return 0;
    if (strong === toks.length) s += 12;
    else if (hit === toks.length) s += 5;
    if (item.type === "price" && strong) s += 6;
    return s;
  }

  /* نية السؤال: «قطار/خط/مواصلات» بترجّح المسارات، و«سعر/بكام/كام» بترجّح الأسعار */
  function intentOf(q) {
    var n = " " + norm(q) + " ";
    var route = /(قطار|قطارات|مسار|مسارات|تذكره|مواصلات|خط|خطوط|مترو|ترام)/.test(n);
    var price = /(سعر|اسعار|بكام|كام|بكام|جنيه)/.test(n);
    return { route: route, price: price };
  }

  var heavyAsked = false;

  /* البحث محتاج بيانات القطارات والمواصلات — بنحمّلها أول ما حد يبحث، مش مع أول تحميل للصفحة */
  function ensureHeavy() {
    if (heavyAsked || !window.EGY_LOAD) return;
    var need = [];
    if (!window.EGY_RAILWAY) need.push("railway");
    if (!window.EGY_TRANSPORT) need.push("transport");
    if (!need.length) return;
    heavyAsked = true;
    Promise.all(need.map(window.EGY_LOAD)).then(function (res) {
      if (res.indexOf(false) >= 0) { heavyAsked = false; return; }
      idx.items = [];
      idx.built = false;
      buildIndex();
      if (panelOpen()) paint();
    });
  }

  function search(q) {
    ensureHeavy();
    buildIndex();
    loadArticles();
    var toks = tokens(q);
    var full = norm(q);
    if (!toks.length) return { prices: [], others: [], trains: [] };
    var intent = intentOf(q);
    var digits = norm(q).replace(/[^0-9]/g, "");
    var trains = [];
    if (digits.length >= 2) {
      idx.trains.forEach(function (t) { if (t.numKey && t.numKey === digits) trains.push(t); });
    }
    if (!trains.length) {
      var tscored = [];
      idx.trains.forEach(function (t) {
        var sc = score(t, toks, full);
        if (sc > 0) tscored.push({ it: t, s: sc + (intent.route ? 12 : 0) });
      });
      tscored.sort(function (a, b) { return b.s - a.s; });
      trains = tscored.slice(0, 3).map(function (x) { return x.it; });
    }
    var all = idx.items.concat(idx.articles);
    var scored = [];
    all.forEach(function (it) {
      var s = score(it, toks, full);
      if (!s) return;
      if (intent.route && (it.type === "route" || it.type === "line")) s += 12;
      if (intent.price && it.type === "price") s += 8;
      if (s < 12) return;
      scored.push({ it: it, s: s });
    });
    scored.sort(function (a, b) { return b.s - a.s; });
    var prices = [], others = [];
    scored.forEach(function (x) {
      if (x.it.type === "price" && prices.length < (intent.route ? 1 : 4)) prices.push(x.it);
      else if (x.it.type !== "price" && others.length < 6) others.push(x.it);
    });
    return { prices: prices, others: others, trains: trains.slice(0, 3) };
  }

  /* ---------- الواجهة ---------- */

  var wrap = null, input = null, listEl = null, btn = null;

  function panelOpen() { return !!wrap && !wrap.hidden; }

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function money(n) {
    var v = Math.round(Number(n) * 100) / 100;
    if (!isFinite(v)) return "—";
    return v % 1 === 0 ? String(v) : v.toFixed(2);
  }

  var MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
  function fmtDate(s) {
    var p = String(s || "").slice(0, 10).split("-");
    if (p.length < 3) return "";
    return Number(p[2]) + " " + (MONTHS[Number(p[1]) - 1] || "") + " " + p[0];
  }

  function badgeTxt(b) {
    return b === "official" ? "رسمي" : b === "tamween" ? "تموين" : b === "editorial" ? "تحريري" : "سوقي";
  }

  function iconSvg(kind) {
    var p = {
      price: '<path d="M4 6h16M4 12h10M4 18h7"/>',
      article: '<path d="M5 4h11l3 3v13H5z"/><path d="M8 9h7M8 13h7M8 17h4"/>',
      route: '<rect x="4" y="5" width="16" height="12" rx="3"/><path d="M4 11h16M9 17v3M15 17v3"/>',
      line: '<rect x="4" y="5" width="16" height="12" rx="2"/><path d="M7 17v2M17 17v2M7 9h10"/>'
    };
    return '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" ' +
      'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (p[kind] || p.price) + "</svg>";
  }

  function priceCard(it) {
    var v = it.price;
    return '<a class="sq-card sq-price" href="' + esc(it.href) + '">' +
      '<span class="sq-price-v">' + (v == null ? "السعر لسه مش موثوق" : esc(money(v))) +
      (v == null ? "" : '<i>' + esc(it.unit) + "</i>") + "</span>" +
      '<span class="sq-price-body"><b>' + esc(it.title) + "</b>" +
      '<span class="sq-badge is-' + esc(it.badge) + '">' + esc(badgeTxt(it.badge)) + "</span>" +
      '<em>' + esc(it.source) + (it.sourceDate ? " · " + esc(fmtDate(it.sourceDate)) : "") + "</em></span></a>";
  }

  function trainCard(t) {
    return '<a class="sq-card sq-row sq-train" href="' + esc(t.href) + '">' +
      '<span class="sq-ico sq-ico-train">' + iconSvg("route") + "</span>" +
      '<span class="sq-row-body"><b>' + esc(t.title) + "</b><em>" + esc(t.sub) + "</em></span>" +
      '<span class="sq-go" aria-hidden="true">›</span></a>';
  }

  function rowCard(it) {
    return '<a class="sq-card sq-row" href="' + esc(it.href) + '">' +
      '<span class="sq-ico">' + iconSvg(it.type) + "</span>" +
      '<span class="sq-row-body"><b>' + esc(it.title) + "</b><em>" + esc(it.sub || "") + "</em></span>" +
      '<span class="sq-go" aria-hidden="true">›</span></a>';
  }

  function paint() {
    if (!listEl) return;
    var q = input.value.trim();
    if (!q) {
      listEl.innerHTML = '<p class="sq-hint">اكتب أي حاجة: سعر البطاطس، كيلو الطماطم بكام، قطار القاهرة، خط المنشية…</p>';
      return;
    }
    var r = search(q);
    if (!r.prices.length && !r.others.length && !(r.trains && r.trains.length)) {
      listEl.innerHTML = '<div class="sq-empty"><b>مفيش نتايج لـ «' + esc(q) + '»</b>' +
        '<p>جرّب كلمة أقصر زي «بطاطس» أو «قطار» أو «سجق».</p></div>';
      return;
    }
    var out = "";
    if (r.prices.length) {
      out += '<p class="sq-h">الأسعار</p>' + r.prices.map(priceCard).join("");
    }
    if (r.trains && r.trains.length) {
      out += '<p class="sq-h">قطارات</p>' + r.trains.map(trainCard).join("");
    }
    if (r.others.length) {
      out += '<p class="sq-h">كمان في الموقع</p>' + r.others.map(rowCard).join("");
    }
    listEl.innerHTML = out;
  }

  function open() {
    if (!wrap) return;
    wrap.hidden = false;
    document.documentElement.classList.add("sq-open");
    paint();
    setTimeout(function () { try { input.focus(); } catch (e) {} }, 30);
  }

  function close() {
    if (!wrap || wrap.hidden) return;
    wrap.hidden = true;
    document.documentElement.classList.remove("sq-open");
  }

  function mount() {
    if (wrap || document.querySelector(".sq-fab")) return;
    btn = document.createElement("button");
    btn.type = "button";
    btn.className = "sq-fab";
    btn.setAttribute("aria-label", "ابحث في الموقع");
    btn.innerHTML = '<span class="sq-fab-orb" aria-hidden="true">' +
      '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" ' +
      'stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>' +
      '</span><span class="sq-fab-ring" aria-hidden="true"></span>';

    wrap = document.createElement("div");
    wrap.className = "sq-wrap";
    wrap.hidden = true;
    wrap.innerHTML = '<div class="sq-bd" data-sq-close></div>' +
      '<div class="sq-panel" role="dialog" aria-modal="true" aria-label="ابحث في الموقع">' +
      '<div class="sq-top"><span class="sq-orb-sm" aria-hidden="true">' +
      '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" ' +
      'stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg></span>' +
      '<input class="sq-input" type="search" autocomplete="off" enterkeyhint="search" ' +
      'placeholder="ابحث عن سعر أو قطار أو خط أو مقال" aria-label="ابحث في الموقع">' +
      '<button type="button" class="sq-x" data-sq-close aria-label="إغلاق">✕</button></div>' +
      '<div class="sq-list" role="status" aria-live="polite"></div></div>';

    document.body.appendChild(btn);
    document.body.appendChild(wrap);

    input = wrap.querySelector(".sq-input");
    listEl = wrap.querySelector(".sq-list");

    btn.addEventListener("click", function () { panelOpen() ? close() : open(); });
    wrap.addEventListener("click", function (e) {
      if (e.target.closest("[data-sq-close]")) close();
      var a = e.target.closest("a.sq-card");
      if (a) close();
    });
    input.addEventListener("input", paint);
    input.addEventListener("keydown", function (e) {
      if (e.key === "Escape") close();
      if (e.key === "Enter") {
        var first = listEl.querySelector("a.sq-card");
        if (first) { first.click(); }
      }
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && panelOpen()) close();
    });
    window.addEventListener("hashchange", close);
    document.addEventListener("visibilitychange", function () { if (document.hidden) close(); });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount);
  else mount();

  return { mount: mount, open: open, close: close, search: search, norm: norm, match: match, variants: variants };
})();
