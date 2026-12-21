/* اسعار مصر — لوحة التحكم
   صفحة واحدة (#/admin) بنفس ملفات الموقع: تعديل أي سعر، إضافة سلعة، إدارة الأقسام،
   وكتابة إشعارات بتظهر كشريط متحرك على كل صفحات الموقع. */
window.EGY_ADMIN = (function () {
  "use strict";

  var S = window.EGY_STORE;
  var host = null;
  var D = { categories: [], prices: [], notices: [], reports: null, reportsBusy: false, reportsError: "",
            preps: null, prepsBusy: false, prepsError: "",
            support: null, supportBusy: false, supportError: "",
            tr: null, trBusy: false, trError: "",
            settings: null, settingsBusy: false, settingsError: "",
            railOv: null, railOvBusy: false, railOvError: "" };
  var trState = { gov: "all", q: "", form: null, page: 40 };
  /* عدد خطوط المواصلات اللي بتترسم في المرة الواحدة — الباقي بزرار «عرض كمان» */
  var TR_PAGE = 40;
  var ui = { tab: "dash", q: "", cat: "all", basis: "all", editing: null, loading: false, page: 50 };
  /* عدد صفوف الأسعار اللي بتترسم في المرة الواحدة — الباقي بزرار «عرض المزيد» */
  var PRICE_PAGE = 50;
  var wired = false;

  var MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو",
    "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];

  /* ---------- أدوات ---------- */

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  /* نفس صيغة السعر اللي على الموقع العام: 5.50 و 10 و 7.25 */
  function money(n) {
    var v = Math.round(Number(n) * 100) / 100;
    if (!isFinite(v)) return "—";
    return (v % 1 === 0) ? String(v) : v.toFixed(2);
  }

  function fmtNum(n) {
    return new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(n);
  }

  function fmtDate(s) {
    if (!s) return "—";
    var m = /^(\d{4})-(\d{2})$/.exec(s);
    if (m) return MONTHS[parseInt(m[2], 10) - 1] + " " + m[1];
    var d = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
    if (!d) return s;
    return parseInt(d[3], 10) + " " + MONTHS[parseInt(d[2], 10) - 1] + " " + d[1];
  }

  function catName(id) {
    var c = D.categories.filter(function (x) { return x.id === id; })[0];
    return c ? c.name : id;
  }

  function $(sel, root) { return (root || host).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || host).querySelectorAll(sel)); }

  var msgTimer = null;
  function msg(text, kind) {
    var box = document.getElementById("ad-msg");
    if (!box) return;
    box.className = "ad-msg show " + (kind || "ok");
    box.textContent = text;
    if (msgTimer) clearTimeout(msgTimer);
    msgTimer = setTimeout(function () { box.className = "ad-msg"; }, 6000);
  }

  function today() {
    var d = new Date();
    var m = String(d.getMonth() + 1).padStart(2, "0");
    var day = String(d.getDate()).padStart(2, "0");
    return d.getFullYear() + "-" + m + "-" + day;
  }

  /* ---------- إعداد ---------- */

  function viewSetup(errText) {
    var c = S.config();
    host.innerHTML =
      '<div class="ad-setup">' +
      '<h1>لوحة التحكم محتاجة إعداد لمرة واحدة</h1>' +
      '<p class="muted">التعديلات لازم توصل للموقع اللي بيشوفه الناس، فمحتاجة قاعدة بيانات صغيرة مجانية. ' +
      "الخطوات تحت بتاخد حوالي ٣ دقايق، ومفيش كارت بنكي ولا اشتراك مدفوع.</p>" +

      '<ol class="ad-steps">' +
      "<li>افتح <a href=\"https://supabase.com\" target=\"_blank\" rel=\"noopener noreferrer\">supabase.com</a> واعمل حساب مجاني (إيميل + كلمة سر)، واعمل مشروع جديد.</li>" +
      "<li>من <b>SQL Editor</b> الصق الكود اللي في ملف <code>supabase-schema.sql</code> واضغط Run.</li>" +
      "<li>من <b>Authentication ← Users ← Add user</b> اعمل مستخدم بإيميلك وكلمة سر، وعلّم على Auto Confirm.</li>" +
      "<li>من <b>Project Settings ← API</b> انسخ <b>Project URL</b> و<b>anon public key</b> وحطهم تحت.</li>" +
      "</ol>" +

      '<form id="ad-setup-form" class="ad-form">' +
      '<label>Project URL<input name="apiUrl" type="url" dir="ltr" placeholder="https://xxxxx.supabase.co" value="' + esc(c.apiUrl) + '" required></label>' +
      '<label>anon public key<input name="apiKey" type="text" dir="ltr" placeholder="eyJhbGciOi..." value="' + esc(c.apiKey) + '" required></label>' +
      (errText ? '<p class="ad-err">' + esc(errText) + "</p>" : "") +
      '<div class="ad-actions"><button class="btn btn-primary" type="submit">حفظ الإعداد</button>' +
      '<a class="btn" href="#/">رجوع للموقع</a></div>' +
      "</form>" +

      '<p class="ad-hint">الإعداد بيتحفظ على الجهاز ده. عشان الموقع يقرأ البيانات الحية عند كل الزوار، ' +
      "لازم نفس القيم تتحط في <code>assets/config.js</code> قبل النشر.</p>" +
      "</div>";

    $("#ad-setup-form").addEventListener("submit", function (e) {
      e.preventDefault();
      var f = e.target;
      try {
        S.setConfig(f.apiUrl.value, f.apiKey.value);
        render(host);
      } catch (err) {
        viewSetup(err.message);
      }
    });
  }

  /* ---------- التحميل ---------- */

  /* بوابة الأمان: اللوحة بتحمّل بياناتها async، ولو القارئ ساب /admin وفتح صفحة تانية
     الرسمة القديمة كانت بتكتب فوق الصفحة الجديدة. أي رسم بعد انتظار لازم يتأكد
     إننا لسه على صفحة الإدارة. */
  function stillMine() {
    return !!host && document.getElementById("app") === host &&
      document.body.classList.contains("is-admin") &&
      (location.hash || "") === "#/admin";
  }

  var loadBusy = false;
  function load() {
    /* الصفحة بتتنادى أكتر من مرة وهي بتفتح (التحقق من صلاحية المشرف بيعيد التوجيه)،
       وكل نداء كان بيجيب نفس البيانات تاني. واحد بس بيشتغل. */
    if (loadBusy) return;
    loadBusy = true;
    host.innerHTML = '<div class="ad-loading"><span class="spinner"></span> بيحمّل بيانات الموقع…</div>';
    /* الأولوية للأسعار والأقسام والإشعارات — الأخبار بتتجاب بعد ما اللوحة تظهر */
    var core = (typeof S.loadAdminCore === "function") ? S.loadAdminCore() : S.loadAdmin();
    core.then(function (snap) {
      loadBusy = false;
      if (!stillMine()) return;
      /* loadAdmin بترجع بيانات الموقع العامة بس. الأقسام اللي بتتحمّل لوحدها
         (البلاغات، الدعم، تعديلات الخطوط) لازم تفضل موجودة، وإلا بتتحوّل undefined
         وأول عرض للتبويب بيقع. */
      /* بنحدّث حقول البيانات العامة في مكانها بدل ما نستبدل D بكائن جديد:
         الاستبدال كان بيرمي الحالات اللي بتتحمّل لوحدها (بلاغات المنتجات،
         التعديلات)، فالتبويب كان بيرجع لحالة «بيحمل» ومفيش حاجة هتخلّصها. */
      D.categories = snap.categories || [];
      D.prices = snap.prices || [];
      D.notices = snap.notices || [];
      if (snap.articles) D.articles = snap.articles;
      viewDash();
      loadArticlesLater();
      ensureSiteData("transport");
    }, function (e) {
      loadBusy = false;
      if (!stillMine()) return;
      if (e.status === 401) { S.signOut(); repaintHeader(); location.hash = "#/admin"; return; }
      host.innerHTML =
        '<div class="card ad-card ad-error">' +
        "<h1>مش قادر أقرأ البيانات</h1>" +
        '<p class="muted">' + esc(e.message || "خطأ غير معروف") + "</p>" +
        '<div class="ad-actions"><button class="btn btn-primary" id="ad-retry" type="button">جرّب تاني</button>' +
        '<a class="btn" href="#/">الموقع</a></div></div>';
      $("#ad-retry").addEventListener("click", function () { load(); });
    });
  }

  /* ---------- الواجهة ---------- */

  /* بعد تسجيل الخروج الهيدر والقايمة لازم يتعاد رسمهم فورًا:
     app.js بيحقن الدالة دي عشان admin.js ميعرفش يوصل لدواله الداخلية. */
  function repaintHeader() {
    try {
      if (typeof window.EGY_REPAINT_HEADER === "function") window.EGY_REPAINT_HEADER();
    } catch (e) {}
  }

  /* ---------- حماية التحميل: مفيش سبينر بيفضل للأبد ----------
     كل قراءة من السيرفر ليها سقف زمني، وبترجع يا بيانات يا رسالة خطأ،
     مش حالة «بيحمل» مفتوحة. */
  function withTimeout(fn, ms, label) {
    return new Promise(function (resolve, reject) {
      var done = false;
      var timer = setTimeout(function () {
        if (done) return;
        done = true;
        var e = new Error(label + " ما وصلتش في " + Math.round(ms / 1000) + " ثانية — اضغط «جرّب تاني»");
        e.timeout = true;
        reject(e);
      }, ms);
      var p;
      try { p = fn(); } catch (err) { clearTimeout(timer); reject(err); return; }
      Promise.resolve(p).then(function (v) {
        if (done) return;
        done = true; clearTimeout(timer); resolve(v);
      }, function (err) {
        if (done) return;
        done = true; clearTimeout(timer); reject(err);
      });
    });
  }

  /* ---------- بيانات الموقع الثقيلة (الخطوط والقطارات) ----------
     ملفاتها كبيرة (4.7 و10.9 ميجا) وبتتجاب بعد أول رسمة. الأرقام اللي بتعتمد
     عليها بتتعرض «—» لحد ما توصل — مش صفر. */
  var siteData = { transport: false, railway: false };
  var siteDataFailed = { transport: false, railway: false };
  var siteDataLoading = {};

  function siteDataReady(name) {
    if (siteData[name]) return true;
    if (window.EGY_DATA_READY && window.EGY_DATA_READY(name)) { siteData[name] = true; return true; }
    return false;
  }

  function ensureSiteData(name) {
    if (siteDataReady(name)) { refreshDashCounts(); return Promise.resolve(true); }
    if (typeof window.EGY_LOAD !== "function") return Promise.resolve(false);
    if (siteDataLoading[name]) return siteDataLoading[name];
    siteDataLoading[name] = window.EGY_LOAD(name).then(function (ok) {
      siteDataLoading[name] = null;
      siteData[name] = !!ok;
      siteDataFailed[name] = !ok;
      if (ok) refreshDashCounts();
      if (stillMine() && ui.tab === "reports") renderTab();
      return !!ok;
    }, function () {
      siteDataLoading[name] = null;
      siteDataFailed[name] = true;
      if (stillMine() && ui.tab === "reports") renderTab();
      return false;
    });
    return siteDataLoading[name];
  }

  function govCount(routes, id) {
    var n = 0;
    for (var i = 0; i < routes.length; i++) if (routes[i].gov === id) n += 1;
    return n;
  }

  function setCardSub(key, txt) {
    var el = document.querySelector('.ad-card-s[data-c="' + key + '"]');
    if (el) el.textContent = txt;
  }

  /* الأرقام اللي معتمدة على ملفات الأقسام بتتحدّث أول ما الملف يوصل */
  function refreshDashCounts() {
    if (!stillMine()) return;
    var T = window.EGY_TRANSPORT;
    if (siteData.transport && T && T.routes) {
      var rs = T.routes;
      var alex = govCount(rs, "alexandria");
      var cai = govCount(rs, "cairo");
      setCardCount("routes", fmtNum(rs.length));
      setCardSub("routes", fmtNum(alex) + " إسكندرية · " + fmtNum(cai) + " القاهرة");
      setKpi("transport", fmtNum(rs.length));
      var sub = document.querySelector('[data-kpi="transport"] i');
      if (sub) sub.textContent = fmtNum(alex) + " في الإسكندرية";
    }
    var R = window.EGY_RAILWAY;
    if (siteData.railway && R && R.routes) {
      var trainRows = 0;
      R.routes.forEach(function (r) { trainRows += (r.trains || []).length; });
      setKpi("trains", fmtNum(R.routes.length));
      var sub2 = document.querySelector('[data-kpi="trains"] i');
      if (sub2) sub2.textContent = fmtNum(trainRows) + " صف قطار/درجة";
    }
  }

  function reportsTotal() { return ((D.reports || []).length) + ((D.preps || []).length); }

  /* ---------- إحصائيات الموقع ---------- */

  /* كل الأرقام من نفس الملفات اللي الموقع العام بيقراها، مفيش رقم مكتوب بالإيد */
  function siteStats() {
    var T = window.EGY_TRANSPORT || { routes: [] };
    var R = window.EGY_RAILWAY || { routes: [] };
    var routes = T.routes || [];
    var rail = R.routes || [];
    var trainRows = 0, railAlex = 0;
    rail.forEach(function (r) {
      trainRows += (r.trains || []).length;
      if (r.fromGov === "alexandria") railAlex += 1;
    });
    var priced = D.prices.filter(function (p) { return p.value != null || (p.valueMin != null && p.valueMax != null); });
    var off = priced.filter(function (p) { return p.badge === "official"; }).length;
    var tam = priced.filter(function (p) { return p.badge === "tamween"; }).length;
    return {
      priced: priced, off: off, tam: tam, mkt: priced.length - off - tam,
      pend: D.prices.length - priced.length,
      live: D.notices.filter(function (n) { return n.active; }).length,
      last: D.prices.map(function (p) { return p.checkedAt || ""; }).sort().pop() || "",
      routes: siteData.transport ? routes.length : null,
      routesAlex: siteData.transport ? routes.filter(function (r) { return r.gov === "alexandria"; }).length : null,
      railPairs: siteData.railway ? rail.length : null,
      trainRows: siteData.railway ? trainRows : null, railAlex: railAlex,
      articles: (D.articles || []).filter(function (a) { return a.status === "published"; }).length,
      reports: (D.reports || []).length,
      preps: (D.preps || []).length,
      support: (D.support || []).filter(function (m) { return m.status === "new"; }).length
    };
  }

  function kpiTile(key, big, label, sub, cls) {
    return '<button type="button" class="kpi kpi-btn' + (cls ? " " + cls : "") + '" data-kpi="' + key + '">' +
      '<b>' + big + '</b><span>' + esc(label) + '</span>' +
      (sub ? '<i>' + esc(sub) + '</i>' : "") + '</button>';
  }

  /* شريط إحصائيات الموقع: كل مربع بيفتح تفاصيله بالضغط */
  function kpiRow() {
    var s = siteStats();
    return '<div class="kpis ad-kpis">' +
      kpiTile("prices", s.priced.length, "سعر مسجل", "من " + D.prices.length + " صف") +
      kpiTile("official", s.off, "رسمي بقرار", "سعر مثبت بقرار") +
      kpiTile("market", s.mkt, "متوسط سوقي", "متوسط بمصدر") +
      (s.tam ? kpiTile("tamween", s.tam, "تموين", "سعر تمويني") : "") +
      (s.pend ? kpiTile("pending", s.pend, "بانتظار السعر", "من غير رقم", "kpi-pending") : "") +
      kpiTile("notices", s.live, "إشعار ظاهر", "شريط على الموقع") +
      kpiTile("lastcheck", esc(fmtDate(s.last)), "آخر تحقق", "أحدث سعر") +
      kpiTile("transport", s.routes == null ? "—" : fmtNum(s.routes), "خط مواصلات",
        s.routes == null ? "بيتحمّل…" : fmtNum(s.routesAlex) + " في الإسكندرية") +
      kpiTile("trains", s.railPairs == null ? "—" : fmtNum(s.railPairs), "قطارات",
        s.railPairs == null ? "بيتحمّل لما تفتحه" : fmtNum(s.trainRows) + " صف قطار/درجة") +
      kpiTile("articles", s.articles, "مقال منشور", "اخبار ومقالات") +
      kpiTile("reports", s.reports + s.preps, "بلاغ مستني", "أسعار ومواصلات") +
      kpiTile("support", s.support, "دعم جديد", "رسايل جديدة") +
      "</div>";
  }

  /* ---------- تفاصيل المربع ---------- */

  function listRows(items) {
    if (!items.length) return '<p class="ad-hint">مفيش حاجة هنا دلوقتي.</p>';
    return '<ul class="ad-list">' + items.join("") + "</ul>";
  }
  function li(name, value, extra) {
    return '<li><span>' + esc(name) + '</span><b>' + esc(value) + '</b>' +
      (extra ? '<em>' + esc(extra) + "</em>" : "") + "</li>";
  }

  function priceList(list, emptyNote) {
    if (!list.length) return '<p class="ad-hint">' + esc(emptyNote) + "</p>";
    return listRows(list.slice(0, 60).map(function (p) {
      return li(p.name, curPriceTxt(p), p.checkedAt ? "آخر تحقق " + fmtDate(p.checkedAt) : "");
    })) + (list.length > 60 ? '<p class="ad-hint">وباقي ' + (list.length - 60) + " صف في تبويب الأسعار.</p>" : "");
  }

  function kpiDetail(key) {
    var s = siteStats();
    var T = window.EGY_TRANSPORT || { routes: [], governorates: [] };
    var R = window.EGY_RAILWAY || { routes: [] };
    if (key === "prices") {
      return { title: "الأسعار المسجلة", tab: "prices", html: priceList(s.priced, "مفيش أسعار مسجلة.") };
    }
    if (key === "official") {
      return { title: "الأسعار الرسمية بقرار", tab: "prices", html: priceList(s.priced.filter(function (p) { return p.badge === "official"; }), "مفيش أسعار رسمية.") };
    }
    if (key === "market") {
      return { title: "الأسعار السوقية", tab: "prices", html: priceList(s.priced.filter(function (p) { return p.badge !== "official" && p.badge !== "tamween"; }), "مفيش أسعار سوقية.") };
    }
    if (key === "tamween") {
      return { title: "أسعار التموين", tab: "prices", html: priceList(s.priced.filter(function (p) { return p.badge === "tamween"; }), "مفيش أسعار تموين.") };
    }
    if (key === "pending") {
      return { title: "سلع بانتظار السعر", tab: "prices", html: priceList(D.prices.filter(function (p) { return !(p.value != null || (p.valueMin != null && p.valueMax != null)); }), "كل السلع ليها سعر.") };
    }
    if (key === "notices") {
      var live = D.notices.filter(function (n) { return n.active; });
      return { title: "الإشعارات الظاهرة", tab: "notices",
        html: live.length ? listRows(live.map(function (n) { return li(n.body, "ظاهر", n.createdAt ? fmtDate(n.createdAt) : ""); })) : '<p class="ad-hint">مفيش إشعار ظاهر.</p>' };
    }
    if (key === "lastcheck") {
      var byDate = {};
      s.priced.forEach(function (p) { var d = p.checkedAt || "—"; byDate[d] = (byDate[d] || 0) + 1; });
      var rows = Object.keys(byDate).sort().reverse().map(function (d) { return li(fmtDate(d), byDate[d] + " صف", ""); });
      return { title: "آخر تحقق لكل سعر", tab: "prices", html: listRows(rows) };
    }
    if (key === "transport") {
      var govs = T.governorates || [];
      var counts = {};
      (T.routes || []).forEach(function (r) { counts[r.gov] = (counts[r.gov] || 0) + 1; });
      var rowsT = govs.map(function (g) { return li(g.name || g.id, (counts[g.id] || 0) + " خط", ""); });
      if (!rowsT.length) rowsT = Object.keys(counts).map(function (k) { return li(k, counts[k] + " خط", ""); });
      return { title: "خطوط المواصلات", tab: "reports",
        html: '<p class="ad-hint">' + fmtNum(s.routes) + " خط في " + rowsT.length + " محافظة. التعديل من تبويب «المواصلات والبلاغات».</p>" + listRows(rowsT) };
    }
    if (key === "trains") {
      var pairs = (R.routes || []).slice().sort(function (a, b) { return (b.trains || []).length - (a.trains || []).length; });
      var rowsR = pairs.slice(0, 40).map(function (r) {
        return li((r.from || r.fromGovName) + " ← " + (r.to || r.toGovName), (r.trains || []).length + " صف", (r.minPrice > 0 ? "من " + money(r.minPrice) + " جنيه" : "من غير سعر"));
      });
      return { title: "القطارات", tab: null,
        html: '<p class="ad-hint">' + fmtNum(s.railPairs) + " مسار و" + fmtNum(s.trainRows) + " صف قطار/درجة، منها " + s.railAlex + " مسار من الإسكندرية. أعلى 40 مسار بعدد الصفوف.</p>" + listRows(rowsR) };
    }
    if (key === "articles") {
      var arts = (D.articles || []).filter(function (a) { return a.status === "published"; });
      return { title: "المقالات المنشورة", tab: "articles",
        html: arts.length ? listRows(arts.slice(0, 50).map(function (a) { return li(a.title || a.slug, "منشور", a.published_at ? fmtDate(a.published_at) : ""); })) : '<p class="ad-hint">مفيش مقالات منشورة.</p>' };
    }
    if (key === "reports") {
      var g = reportGroups();
      return { title: "البلاغات المستنية", tab: "reports",
        html: listRows([
          li("الأسعار", g.prices.length + " بلاغ", ""),
          li("السلع", g.goods.length + " بلاغ", ""),
          li("القطارات", g.trains.length + " بلاغ", ""),
          li("المواصلات", g.transport.length + " بلاغ", "")
        ]) + '<p class="ad-hint">الموافقة والرفض من تبويب «المواصلات والبلاغات».</p>' };
    }
    if (key === "support") {
      var msgs = (D.support || []).filter(function (m) { return m.status === "new"; });
      return { title: "رسايل الدعم الجديدة", tab: "support",
        html: msgs.length ? listRows(msgs.slice(0, 30).map(function (m) { return li(String(m.body || "").slice(0, 60), "جديدة", m.created_at ? fmtWhen(m.created_at) : ""); })) : '<p class="ad-hint">مفيش رسايل جديدة.</p>' };
    }
    return { title: "تفاصيل", html: "" };
  }

  function openKpi(key) {
    var d = kpiDetail(key);
    /* المربع بيفتح القسم بتاعه على طول. المودال للتفاصيل اللي مالهاش قسم بس. */
    if (d.tab) { switchTab(d.tab); window.scrollTo(0, 0); return; }
    if (key === "trains" && !siteDataReady("railway")) {
      msg("بيحمّل بيانات القطارات…");
      ensureSiteData("railway").then(function (ok) {
        if (ok) { msg(""); openKpi(key); } else msg("مش قادر أحمّل بيانات القطارات", "err");
      });
      return;
    }
    var wrap = document.createElement("div");
    wrap.className = "ad-modal";
    wrap.innerHTML = '<div class="ad-modal-bd" data-close></div>' +
      '<div class="ad-modal-box" role="dialog" aria-modal="true" aria-label="' + esc(d.title) + '">' +
      '<div class="ad-modal-top"><h2>' + esc(d.title) + '</h2>' +
      '<button class="ad-modal-x" type="button" data-close aria-label="إغلاق">✕</button></div>' +
      '<div class="ad-modal-body">' + d.html + '</div>' +
      '<div class="ad-modal-foot">' +
      (d.tab ? '<button class="btn btn-primary" type="button" data-gotab="' + d.tab + '">افتح القسم</button>' : "") +
      '<button class="btn" type="button" data-close>إغلاق</button></div></div>';
    document.body.appendChild(wrap);
    wrap.addEventListener("click", function (e) {
      var t = e.target.closest("[data-close],[data-gotab]");
      if (!t) return;
      var go = t.getAttribute("data-gotab");
      wrap.parentNode.removeChild(wrap);
      if (go) { ui.tab = go; ui.editing = null; viewDash(); }
    });
    var x = wrap.querySelector(".ad-modal-x");
    if (x) x.focus();
  }

  function wireKpis() {
    $$("[data-kpi]").forEach(function (b) {
      b.addEventListener("click", function () { openKpi(b.getAttribute("data-kpi")); });
    });
  }

  /* لوحة البداية: كارت لكل قسم بعدّاد حي، والضغط عليه بيفتح القسم. */
  function cardsRow() {
    var T = window.EGY_TRANSPORT || { routes: [] };
    var routesReady = siteDataReady("transport");
    var routes = (T.routes || []).length;
    var alex = (T.routes || []).filter(function (r) { return r.gov === "alexandria"; }).length;
    var cairo = (T.routes || []).filter(function (r) { return r.gov === "cairo"; }).length;
    var repLoaded = D.reports != null || D.preps != null;
    var pend = reportsTotal();
    var supLoaded = D.support != null;
    var unread = supLoaded ? D.support.filter(function (m) { return m.status === "new"; }).length : 0;
    var live = D.notices.filter(function (n) { return n.active; }).length;
    /* كل مربع زرار: بياخدك لقسمه على طول، ومساحة اللمس كل المربع */
    function card(tab, title, count, sub, key, goSec, cat) {
      return '<button type="button" class="ad-card-btn" data-go="' + tab + '"' +
        (goSec ? ' data-sec="' + goSec + '"' : "") +
        (cat ? ' data-cat="' + cat + '"' : "") + ">" +
        '<span class="ad-card-n"' + (key ? ' data-c="' + key + '"' : "") + ">" + count + "</span>" +
        '<span class="ad-card-t">' + esc(title) + "</span>" +
        '<span class="ad-card-s"' + (key ? ' data-c="' + key + '"' : "") + ">" + esc(sub) + "</span></button>";
    }
    return '<div class="ad-cards">' +
      card("prices", "الأسعار", D.prices.length, "تعديل أو إضافة سلعة", "prices") +
      card("prices", "الذهب والفضة", D.prices.filter(function (p) { return p.category === "gold"; }).length,
        "سعر جرام — سوقي", "gold", null, "gold") +
      card("reports", "اسعار المواصلات", routesReady ? fmtNum(routes) : "—",
        routesReady ? fmtNum(alex) + " إسكندرية · " + fmtNum(cairo) + " القاهرة" : "بيتحمّل…", "routes", "tr") +
      card("reports", "بلاغات الأسعار", repLoaded ? String(pend) : "—",
        "مواصلات وأسعار مستنية مراجعتك", "reports", "reps") +
      card("support", "الدعم", supLoaded ? String(unread) : "—", "رسايل جديدة", "support") +
      card("notices", "الإشعارات", live, "ظاهرة على الموقع", "notices") +
      "</div>";
  }

  /* رقم مربع الإحصائيات بيتحدّث لما بياناته توصل من غير ما نعيد رسم اللوحة */
  function setKpi(key, val) {
    var el = document.querySelector('[data-kpi="' + key + '"] b');
    if (el) el.textContent = String(val);
  }

  /* عدّاد الكارت بيتحدّث لما البيانات توصل، عشان الرقم اللي قدامه أول ما يفتح يبقى هو الحقيقي */
  function setCardCount(key, n) {
    var el = document.querySelector('.ad-card-n[data-c="' + key + '"]');
    if (el) el.textContent = String(n);
  }

  /* الأخبار بتتجاب في الخلفية بعد ما اللوحة تظهر — 76 كيلوبايت مش لازم يحجزوا الفتحة */
  var articlesLoading = false, articlesLoaded = false;
  function loadArticlesLater() {
    if (articlesLoaded || articlesLoading) return;
    if (typeof S.loadAdminArticles !== "function") { articlesLoaded = true; return; }
    articlesLoading = true;
    S.loadAdminArticles().then(function (rows) {
      articlesLoading = false; articlesLoaded = true;
      D.articles = rows || [];
      if (!stillMine()) return;
      var pub = (D.articles || []).filter(function (a) { return a.status === "published"; }).length;
      setCardCount("articles", pub);
      setKpi("articles", pub);
      if (ui.tab === "articles") renderTab();
    }, function () { articlesLoading = false; });
  }

  function viewDash() {
    var ses = S.session() || {};
    host.innerHTML =
      '<div class="ad">' +
      '<div class="ad-top">' +
      "<div><h1>لوحة التحكم</h1>" +
      '<p class="muted">مسئول الموقع · التعديلات بتتنشر على الموقع فورًا</p></div>' +
      '<div class="ad-top-actions">' +
      '<button class="btn ad-back-btn" id="ad-back-page" type="button">رجوع</button>' +
      '<button class="btn" id="ad-out" type="button">خروج</button>' +
      "</div></div>" +

      '<div id="ad-dash"' + (ui.tab === "dash" ? "" : ' style="display:none"') + ">" +
      cardsRow() +
      kpiRow() +
      "</div>" +

      '<div class="ad-tabs" role="tablist">' +
      '<button class="ad-tab ad-back" type="button" id="ad-back"' + (ui.tab === "dash" ? ' style="display:none"' : '') + '>← كل الأقسام</button>' +
      tabBtn("prices", "الأسعار", D.prices.length) +
      tabBtn("reports", "المواصلات والبلاغات", (D.reports != null || D.preps != null) ? reportsTotal() : null) +
      tabBtn("support", "الدعم", D.support ? D.support.filter(function (m) { return m.status === "new"; }).length : null) +
      tabBtn("notices", "الإشعارات", D.notices.filter(function (n) { return n.active; }).length) +
      tabBtn("articles", "اخبار ومقالات", (D.articles || []).length) +
      tabBtn("admins", "المشرفون", null) +
      tabBtn("cats", "الأقسام", D.categories.length) +
      tabBtn("control", "التحكم في الموقع", null) +
      tabBtn("settings", "الاتصال", null) +
      "</div>" +

      '<div id="ad-body"></div>' +
      '<div class="ad-savebar">' +
      '<span class="ad-save-state" id="ad-save-state">كل التعديلات محفوظة</span>' +
      '<button class="btn btn-primary" id="ad-save-any" type="button">حفظ</button>' +
      "</div>" +
      '<div id="ad-msg" class="ad-msg" role="status" aria-live="polite"></div>' +
      "</div>";

    var strip = host.querySelector(".ad-tabs");
    var selected = strip.querySelector('.ad-tab[aria-selected="true"]');
    if (selected) {
      var viewport = strip.getBoundingClientRect();
      var tab = selected.getBoundingClientRect();
      if (tab.left < viewport.left) strip.scrollLeft += Math.floor(tab.left - viewport.left) - 1;
      else if (tab.right > viewport.right) strip.scrollLeft += Math.ceil(tab.right - viewport.right) + 1;
    }

    var backBtn = $("#ad-back-page");
    if (backBtn) backBtn.addEventListener("click", function () {
      if (window.history.length > 1) { window.history.back(); return; }
      location.hash = "#/";
    });
    $("#ad-out").addEventListener("click", function () { S.signOut(); repaintHeader(); render(host); });
    $$(".ad-card-btn").forEach(function (b) {
      b.addEventListener("click", function () {
        var cat = b.getAttribute("data-cat");
        switchTab(b.getAttribute("data-go"), cat);
        var sec = b.getAttribute("data-sec");
        var target = sec === "tr" ? document.getElementById("ad-tr-sec") : null;
        if (sec === "reps") target = document.getElementById("ad-grp-prices");
        var body = document.getElementById("ad-body");
        /* بننزل قبل العنصر بمقدار الهيدر الثابت عشان العنوان ما يختفيش تحته */
        var jump = function (el) {
          var y = el.getBoundingClientRect().top + window.scrollY - 128;
          window.scrollTo(0, Math.max(0, y));
        };
        if (target) jump(target);
        else if (body) jump(body);
      });
    });
    var back = document.getElementById("ad-back");
    if (back) back.addEventListener("click", function () { switchTab("dash"); window.scrollTo(0, 0); });
    $("#ad-save-any").addEventListener("click", saveCurrent);
    $$(".ad-tab").forEach(function (b) {
      if (b.id === "ad-back") return;
      b.addEventListener("click", function () { switchTab(b.getAttribute("data-tab")); });
    });
    renderTab();
    wireKpis();
    setDirty(false);
    syncSavebar();
    /* البلاغات والدعم بيتجابوا مرة واحدة عند فتح اللوحة — مش مع كل ضغطة تبويب.
       بلاغات المنتجات كمان، وإلا مربع «بلاغات الأسعار» كان بيعدّ نص البلاغات بس. */
    if (D.reports == null) loadReports();
    if (D.preps == null) loadPriceReports();
    if (D.support == null) loadSupport();
    if (ui.tab === "reports") startReportsPolling(); else stopReportsPolling();
  }

  /* تبديل التبويب: بيعيد رسم جسم التبويب بس — مش اللوحة كلها.
     قبل كده كل ضغطة كانت بتعيد بناء الهيدر والكروت وشريط التبويبات كلهم
     وبتجيب البلاغات والدعم من السيرفر من جديد، فالضغطة تاخد مئات المللي ثانية. */
  function switchTab(id, cat) {
    if (cat != null && cat !== "") ui.cat = cat;
    ui.tab = id;
    ui.editing = null;
    ui.page = PRICE_PAGE;
    var dash = document.getElementById("ad-dash");
    if (dash) dash.style.display = (id === "dash" ? "" : "none");
    var back = document.getElementById("ad-back");
    if (back) back.style.display = (id === "dash" ? "none" : "");
    $$(".ad-tab").forEach(function (b) {
      if (b.id === "ad-back") return;
      b.setAttribute("aria-selected", b.getAttribute("data-tab") === id ? "true" : "false");
    });
    var strip = host.querySelector(".ad-tabs");
    var selected = strip && strip.querySelector('.ad-tab[aria-selected="true"]');
    if (strip && selected) {
      var viewport = strip.getBoundingClientRect();
      var tab = selected.getBoundingClientRect();
      if (tab.left < viewport.left) strip.scrollLeft += Math.floor(tab.left - viewport.left) - 1;
      else if (tab.right > viewport.right) strip.scrollLeft += Math.ceil(tab.right - viewport.right) + 1;
    }
    renderTab();
    syncSavebar();
    if (id === "reports") { if (D.reports == null) loadReports(); startReportsPolling(); }
    else stopReportsPolling();
    if (id === "support" && D.support == null) loadSupport();
    if (id === "articles") loadArticlesLater();
  }

  /* شريط الحفظ مالوش لازمة في تبويبات مش بتعدّل أسعار */
  function syncSavebar() {
    var bar = document.querySelector(".ad-savebar");
    if (!bar) return;
    var hide = (ui.tab === "dash" || ui.tab === "reports" || ui.tab === "support" || ui.tab === "admins" || ui.tab === "settings" || ui.tab === "control");
    bar.style.display = hide ? "none" : "";
  }

  function setDirty(on) {
    var s = document.getElementById("ad-save-state");
    if (!s) return;
    s.textContent = on ? "عندك تغييرات لسه متحفظتش" : "كل التعديلات محفوظة";
    s.classList.toggle("dirty", !!on);
  }

  /* زرار الحفظ في كل قسم: بيحفظ اللي مفتوح قدامه دلوقتي */
  function saveCurrent() {
    var modalForm = document.getElementById("ad-form");
    if (modalForm) {
      if (modalForm.requestSubmit) modalForm.requestSubmit();
      else modalForm.dispatchEvent(new Event("submit", { cancelable: true }));
      return;
    }
    if (ui.tab === "articles") {
      var af = document.getElementById("ad-art-form");
      if (af) { af.requestSubmit(); return; }
      msg("مفيش تغييرات محتاجة حفظ في الأخبار — اضغط «إضافة» أو «تعديل»");
      return;
    }
    if (ui.tab === "notices") {
      var ta = document.getElementById("ad-notice");
      if (ta && ta.value.trim()) { document.getElementById("ad-publish").click(); return; }
      msg("مفيش إشعار جديد محتاج حفظ — كل حاجة محفوظة");
      return;
    }
    if (ui.tab === "cats") {
      var f = document.getElementById("ad-cat-form");
      if (f && (f.name.value.trim() || f.id.value.trim())) { f.requestSubmit(); return; }
      msg("مفيش قسم جديد محتاج حفظ — كل حاجة محفوظة");
      return;
    }
    if (ui.tab === "settings") {
      var cfgForm = document.getElementById("ad-cfg-form");
      if (cfgForm) cfgForm.requestSubmit();
      return;
    }
    msg("كل التعديلات محفوظة. اضغط «تعديل» جنب أي سعر عشان تغيّره");
  }

  function tabBtn(id, label, n) {
    return '<button class="ad-tab" type="button" data-tab="' + id + '" role="tab" aria-selected="' +
      (ui.tab === id ? "true" : "false") + '">' + label +
      (n == null ? "" : '<span class="n">' + n + "</span>") + "</button>";
  }

  function renderTab() {
    var body = $("#ad-body");
    if (!body) return;
    if (ui.tab === "dash") body.innerHTML = "";
    else if (ui.tab === "prices") body.innerHTML = pricesTab();
    else if (ui.tab === "reports") body.innerHTML = reportsTab();
    else if (ui.tab === "support") body.innerHTML = supportTab();
    else if (ui.tab === "notices") body.innerHTML = noticesTab();
    else if (ui.tab === "articles") body.innerHTML = articlesTab();
    else if (ui.tab === "admins") body.innerHTML = adminsTab();
    else if (ui.tab === "cats") body.innerHTML = catsTab();
    else if (ui.tab === "control") body.innerHTML = controlTab();
    else body.innerHTML = settingsTab();

    if (ui.tab === "dash") return;
    if (ui.tab === "prices") wirePrices();
    else if (ui.tab === "reports") wireReportsTab();
    else if (ui.tab === "support") wireSupportTab();
    else if (ui.tab === "notices") wireNotices();
    else if (ui.tab === "articles") wireArticles();
    else if (ui.tab === "cats") wireCats();
    else if (ui.tab === "control") wireControl();
    else if (ui.tab === "admins") wireAdmins();
    else wireSettings();
  }


  /* ---------- تبويب الدعم ---------- */

  function supportTab() {
    if (D.support == null) {
      if (!D.supportBusy) loadSupport();
      return '<div class="ad-loading"><span class="spinner"></span> بيحمّل الرسايل…</div>';
    }
    var supList = D.support || [];
    if (D.supportError) {
      return '<div class="card ad-card ad-error"><h2>مش قادر أقرأ رسايل الدعم</h2>' +
        '<p class="muted">' + esc(D.supportError) + '</p>' +
        '<div class="ad-actions"><button class="btn btn-primary" id="ad-sup-retry" type="button">جرّب تاني</button></div></div>';
    }
    if (!supList.length) {
      return '<p class="ad-hint">مفيش رسايل دعم لسه. أي حد يكتب من صفحة «الدعم» في الموقع هتظهر هنا.</p>';
    }
    return '<p class="ad-hint">رسايل الزوار. مفيش أي بيانات شخصية إجبارية — اللي بيسيب وسيلة تواصل بنعرضها له بس.</p>' +
      '<div class="ad-sups">' + supList.map(supRow).join("") + "</div>";
  }

  /* المرفقات: مسارات في البكت، والروابط بتتولد موقّعة للمشرف بس.
     مفيش أي HTML من الملف نفسه — صور ومشغلات صوت بس. */
  function supAtts(m) {
    var list = Array.isArray(m.attachments) ? m.attachments : [];
    if (!list.length) return "";
    var out = '<div class="ad-sup-atts">';
    list.forEach(function (a) {
      var path = String((a && a.path) || "");
      var mime = String((a && a.mime) || "");
      if (!path) return;
      if (/^image\//.test(mime)) {
        out += '<a class="ad-sup-thumb" data-att="' + esc(path) + '" data-kind="img" href="#" target="_blank" rel="noopener noreferrer">' +
          '<img alt="مرفق صورة" loading="lazy"></a>';
      } else if (/^audio\//.test(mime)) {
        out += '<div class="ad-sup-audio"><audio controls preload="none" data-att="' + esc(path) + '" data-kind="audio"></audio></div>';
      } else {
        out += '<span class="ad-sup-file">مرفق: ' + esc(path.split("/").pop()) + "</span>";
      }
    });
    return out + "</div>";
  }

  function loadSupAtts() {
    var nodes = $$("[data-att]");
    if (!nodes.length) return;
    var S = window.EGY_STORE;
    if (!S || typeof S.signSupportFile !== "function") return;
    nodes.forEach(function (el) {
      var path = el.getAttribute("data-att");
      if (!path || el.getAttribute("data-ready") === "1") return;
      S.signSupportFile(path).then(function (url) {
        el.setAttribute("data-ready", "1");
        if (el.tagName === "IMG") el.src = url;
        else if (el.tagName === "A") { el.href = url; var im = el.querySelector("img"); if (im) im.src = url; }
        else if (el.tagName === "AUDIO") { el.src = url; }
      }, function () {
        el.setAttribute("data-ready", "err");
      });
    });
  }

  function supRow(m) {
    var isNew = m.status === "new";
    return '<div class="ad-sup' + (isNew ? " is-new" : "") + '" data-id="' + esc(m.id) + '">' +
      '<div class="ad-sup-top">' +
      (isNew ? '<span class="ad-sup-dot">جديدة</span>' : '<span class="ad-sup-read">مقروءة</span>') +
      '<span class="ad-sup-time">' + esc(fmtWhen(m.created_at)) + "</span></div>" +
      '<p class="ad-sup-body">' + esc(m.body) + "</p>" +
      supAtts(m) +
      (m.reply_to ? '<p class="ad-sup-reply">وسيلة الرد: <b dir="auto">' + esc(m.reply_to) + "</b></p>" : "") +
      '<div class="ad-rep-actions">' +
      (isNew ? '<button class="btn" type="button" data-act="read">علّم كمقروءة</button>' : "") +
      '<button class="btn btn-danger" type="button" data-act="del">حذف</button>' +
      "</div></div>";
  }

  function loadSupport() {
    if (D.supportBusy) return;
    D.supportBusy = true;
    withTimeout(function () { return S.adminSupport(); }, 12000, "رسايل الدعم").then(function (rows) {
      D.supportBusy = false; D.supportError = "";
      D.support = rows || [];
      paintSupport();
    }, function (e) {
      D.supportBusy = false;
      D.supportError = (e && e.message) ? e.message : "مش قادر أقرأ الرسايل";
      D.support = [];
      paintSupport();
    });
  }

  function paintSupport() {
    if (!stillMine()) return;
    if (D.support) setCardCount("support", D.support.filter(function (m) { return m.status === "new"; }).length);
    var btn = $('.ad-tab[data-tab="support"]');
    if (btn) {
      var n = $(".n", btn);
      if (!n) { n = document.createElement("span"); n.className = "n"; btn.appendChild(n); }
      n.textContent = D.support ? String(D.support.filter(function (m) { return m.status === "new"; }).length) : "";
    }
    if (ui.tab !== "support") return;
    var body = $("#ad-body");
    if (!body) return;
    body.innerHTML = supportTab();
    wireSupportTab();
  }

  function wireSupportTab() {
    loadSupAtts();
    var retry = $("#ad-sup-retry");
    if (retry) retry.addEventListener("click", function () { D.support = null; D.supportError = ""; renderTab(); });
    $$(".ad-sup").forEach(function (el) {
      var id = el.getAttribute("data-id");
      var rd = $('[data-act="read"]', el);
      var dl = $('[data-act="del"]', el);
      if (rd) rd.addEventListener("click", function () {
        rd.disabled = true;
        S.setSupportRead(id, true).then(function () {
          msg("تم تعليمها كمقروءة", "ok");
          D.support = null; loadSupport();
        }, function (e) { rd.disabled = false; msg("مش قادر: " + ((e && e.message) || "خطأ"), "err"); });
      });
      if (dl) dl.addEventListener("click", function () {
        dl.disabled = true;
        S.deleteSupport(id).then(function () {
          msg("تم حذف الرسالة", "ok");
          D.support = null; loadSupport();
        }, function (e) { dl.disabled = false; msg("مش قادر أحذف: " + ((e && e.message) || "خطأ"), "err"); });
      });
    });
  }

  /* ---------- تبويب بلاغات الأسعار ---------- */

  function transportRoute(id) {
    var T = window.EGY_TRANSPORT || {};
    var rs = T.routes || [];
    for (var i = 0; i < rs.length; i++) { if (rs[i].id === id) return rs[i]; }
    return null;
  }

  /* السعر المعروض حاليًا على الخط بنفس الوسيلة: الرسمي لو موجود، وإلا السوقي. */
  function currentFareFor(routeId, mode) {
    var r = transportRoute(routeId);
    if (!r || !r.fares) return null;
    var same = r.fares.filter(function (f) { return f.mode === mode; });
    if (!same.length) return null;
    var off = same.filter(function (f) { return f.badge === "official"; })[0];
    return off || same[0];
  }

  function fmtWhen(iso) {
    var d = new Date(iso);
    if (!d || isNaN(d.getTime())) return "—";
    var h = d.getHours(), mi = String(d.getMinutes()).padStart(2, "0");
    var ap = h < 12 ? "ص" : "م";
    var h12 = h % 12; if (h12 === 0) h12 = 12;
    return d.getDate() + " " + MONTHS[d.getMonth()] + " " + d.getFullYear() + " · " + h12 + ":" + mi + " " + ap;
  }

  function senderTxt(x) {
    var d = x && x.report_device;
    if (!d) return "زائر (من غير تعريف)";
    return "جهاز " + String(d).slice(0, 8);
  }

  function repRow(x) {
    var cur = currentFareFor(x.route_id, x.mode);
    var curTxt = cur ? money(cur.fare) + " جنيه" : "مش على الخط";
    var diff = cur ? Math.round((Number(x.fare) - Number(cur.fare)) * 100) / 100 : null;
    var diffTxt = diff == null ? "—" : (diff > 0 ? "+" : "") + money(diff) + " جنيه";
    var dir = diff == null ? "" : (diff > 0 ? " is-up" : (diff < 0 ? " is-down" : " is-same"));
    var agreed = Number(x.agreed_count) || 1;
    var pair = (x.from_place || "—") + " ← " + (x.to_place || "—");
    return '<div class="ad-rep" data-id="' + esc(x.id) + '">' +
      '<div class="ad-rep-top"><b>' + esc(pair) + '</b>' +
      '<span class="badge badge-market">سوقي</span></div>' +
      '<div class="ad-rep-grid">' +
      '<div><span>المبلّغ عنه</span><b>' + money(x.fare) + ' جنيه</b></div>' +
      '<div><span>المعروض حاليًا</span><b>' + esc(curTxt) + '</b></div>' +
      '<div><span>الفرق</span><b class="' + dir.trim() + '">' + diffTxt + '</b></div>' +
      '<div><span>الوسيلة</span><b>' + esc((window.EGY_TRANSPORT && MODENAME(x.mode)) || x.mode) + '</b></div>' +
      '<div><span>اللي بعت</span><b>' + esc(senderTxt(x)) + '</b></div>' +
      '</div>' +
      '<div class="ad-rep-note">' +
      '<span class="ad-rep-note-l">اللي الزائر كتبه</span>' +
      (String(x.comment || "").trim()
        ? '<p class="ad-rep-cmt" dir="auto">' + esc(x.comment) + '</p>'
        : '<p class="ad-rep-cmt is-empty">مفيش كلام مكتوب — الزائر سجّل الرقم بس</p>') +
      '</div>' +
      '<div class="ad-rep-meta">' + esc(fmtWhen(x.created_at)) +
      (agreed > 1 ? ' · <b>' + agreed + ' بلاغات متفقين على نفس الرقم</b>' : ' · بلاغ واحد') +
      (Number(x.route_approved) ? ' · ' + x.route_approved + ' بلاغ معتمد قبل كده على الخط' : '') +
      '</div>' +
      '<div class="ad-rep-actions">' +
      '<button class="btn btn-primary" type="button" data-act="approve">موافقة → سعر سوقي</button>' +
      '<button class="btn" type="button" data-act="reject">رفض</button>' +
      '</div></div>';
  }

  var MODES = { microbus: "ميكروباص / سرفيس", tanya: "تناية (٧ راكب)", bus: "أتوبيس", tram: "ترام", metro: "مترو" };
  function MODENAME(m) { return MODES[m] || m; }


  /* ---------- خطوط المواصلات: قائمة بتتعدل في مكانها ---------- */

  var TR_GOVS = [{ id: "alexandria", name: "الإسكندرية" }, { id: "cairo", name: "القاهرة" }];
  var TR_TYPES = [{ id: "service", name: "سرفيس داخلي" }, { id: "bus", name: "أتوبيس نقل عام" }, { id: "inter", name: "بين المحافظات" }];
  var TR_MODES = [{ id: "microbus", name: "ميكروباص / سرفيس" }, { id: "tanya", name: "تناية (٧ راكب)" }, { id: "bus", name: "أتوبيس" }, { id: "tram", name: "ترام" }];

  function trAll() { return ((window.EGY_TRANSPORT || {}).routes || []); }
  function trName(list, id) {
    var x = list.filter(function (o) { return o.id === id; })[0];
    return x ? x.name : id;
  }
  function trRouteTitle(r) {
    if (r.from || r.to) return (r.from || "—") + " ← " + (r.to || "—");
    return r.label || r.id;
  }
  function trFiltered() {
    var q = trState.q.trim().toLowerCase();
    return trAll().filter(function (r) {
      if (trState.gov !== "all" && r.gov !== trState.gov) return false;
      if (!q) return true;
      var hay = [r.from, r.to, r.label, r.id].join(" ").toLowerCase();
      return hay.indexOf(q) !== -1;
    });
  }

  function trRow(r) {
    var fares = (r.fares || []).map(function (f) {
      return '<div class="ad-tr-fare"><b>' + money(f.fare) + ' جنيه</b>' +
        '<span>' + esc(trName(TR_MODES, f.mode)) + '</span>' +
        '<span class="badge badge-' + (f.badge === "official" ? "official" : "market") + '">' +
        (f.badge === "official" ? "رسمي" : "سوقي") + '</span></div>' +
        '<div class="ad-tr-src">' + esc(f.sourceName || "مفيش مصدر") +
        ' · ' + esc(f.sourceDateNote && window.EGY_TRANSPORT_UI ? 'فترة العرض: ' + window.EGY_TRANSPORT_UI.sourcePeriod() : fmtDate(f.sourceDate)) + '</div>' +
        (f.sourceDateNote ? '<p class="ad-hint">' + esc(f.sourceDateNote) + '</p>' : '');
    }).join("");
    return '<div class="ad-tr" data-id="' + esc(r.id) + '">' +
      '<div class="ad-tr-top"><b>' + esc(trRouteTitle(r)) + '</b>' +
      '<span class="ad-tr-gov">' + esc(trName(TR_GOVS, r.gov)) + ' · ' + esc(trName(TR_TYPES, r.type)) + '</span></div>' +
      fares +
      '<div class="ad-actions ad-tr-btns">' +
      '<button class="btn" type="button" data-act="tr-edit">تعديل</button>' +
      '<button class="btn btn-danger" type="button" data-act="tr-del">حذف</button>' +
      '</div></div>';
  }

  function trField(label, name, value, type, extra) {
    return '<label class="ad-fld"><span>' + label + '</span><input name="' + name + '" type="' + (type || "text") +
      '" value="' + esc(value == null ? "" : value) + '"' + (extra || "") + '></label>';
  }
  function trSelect(label, name, opts, value) {
    return '<label class="ad-fld"><span>' + label + '</span><select name="' + name + '">' +
      opts.map(function (o) {
        return '<option value="' + esc(o.id) + '"' + (o.id === value ? " selected" : "") + '>' + esc(o.name) + '</option>';
      }).join("") + "</select></label>";
  }

  function trForm() {
    var f = trState.form;
    if (!f) return "";
    var isNew = !f.id;
    var r = f.route || { gov: trState.gov === "cairo" ? "cairo" : "alexandria", type: "service", fares: [] };
    var fare = (r.fares && r.fares[0]) || { mode: "microbus", fare: "", badge: "official", sourceName: "", sourceUrl: "", sourceDate: "", note: "" };
    return '<form id="ad-tr-form" class="card ad-form ad-tr-form">' +
      "<h3>" + (isNew ? "خط جديد" : "تعديل خط") + "</h3>" +
      '<div class="ad-grid">' +
      trSelect("المحافظة", "gov", TR_GOVS, r.gov) +
      trSelect("النوع", "type", TR_TYPES, r.type) +
      trField("من", "from", r.from) +
      trField("إلى", "to", r.to) +
      trField("الاسم / الفئة", "label", r.label) +
      "</div>" +
      '<div class="ad-grid">' +
      trSelect("الوسيلة", "f_mode", TR_MODES, fare.mode) +
      trField("الأجرة (جنيه)", "f_fare", fare.fare, "number", ' step="0.25" min="0" required') +
      '<label class="ad-fld"><span>التصنيف</span><select name="f_badge">' +
      '<option value="official"' + (fare.badge !== "market" ? " selected" : "") + '>رسمي (بقرار)</option>' +
      '<option value="market"' + (fare.badge === "market" ? " selected" : "") + '>سوقي</option></select></label>' +
      "</div>" +
      '<div class="ad-grid">' +
      trField("اسم المصدر", "f_src", fare.sourceName, "text", " required") +
      trField("رابط المصدر", "f_url", fare.sourceUrl, "url", " required") +
      trField("تاريخ المصدر", "f_date", (fare.sourceDate || "").slice(0, 10),
        /^\d{4}-\d{2}$/.test(fare.sourceDate || "") ? "month" : "date", " required") +
      "</div>" +
      (fare.sourceDateNote ? '<p class="ad-hint">' + esc(fare.sourceDateNote) + '</p>' : '') +
      trField("ملاحظة", "f_note", fare.note) +
      '<p class="ad-hint">تاريخ التحقق بيتسجل لوحده بتاريخ النهاردة، والمحافظة بتتحفظ مع الخط.</p>' +
      '<div class="ad-actions"><button class="btn btn-primary" type="submit">حفظ الخط</button>' +
      '<button class="btn" type="button" id="ad-tr-cancel">إلغاء</button></div>' +
      '<p class="ad-msg" id="ad-tr-msg" role="status" aria-live="polite"></p>' +
      "</form>";
  }

  /* الخطوط بتترسم على دفعات: 4339 خط مرة واحدة كانت بتعمل صفحة 803 ألف بكسل
     وطول رسمة ثانية كاملة على الموبايل، وكل تمرير بيعيد رسمها. */
  function trListHtml() {
    var rows = trFiltered();
    if (!rows.length) {
      if (siteDataReady("transport")) return '<p class="ad-hint">مفيش خط مطابق للبحث.</p>';
      if (siteDataFailed.transport) {
        return '<div class="card ad-card ad-error"><p class="muted">مش قادر أحمّل خطوط المواصلات.</p>' +
          '<div class="ad-actions"><button class="btn btn-primary" type="button" data-sitedata="transport">جرّب تاني</button></div></div>';
      }
      return '<div class="ad-loading"><span class="spinner"></span> بيحمّل خطوط المواصلات…</div>';
    }
    var page = trState.page || TR_PAGE;
    var shown = rows.slice(0, page);
    var more = rows.length > shown.length
      ? '<div class="ad-actions"><button class="btn" id="ad-tr-more" type="button">عرض ' +
        Math.min(TR_PAGE, rows.length - shown.length) + ' كمان <span class="muted">(' +
        shown.length + " من " + rows.length + ")</span></button></div>"
      : (rows.length > TR_PAGE ? '<p class="ad-hint">آخر ' + rows.length + " خط.</p>" : "");
    return '<div class="ad-trs">' + shown.map(trRow).join("") + "</div>" + more;
  }

  function wireTrMore() {
    var more = document.getElementById("ad-tr-more");
    if (!more) return;
    more.addEventListener("click", function () {
      trState.page = (trState.page || TR_PAGE) + TR_PAGE;
      var hostList = document.getElementById("ad-tr-list");
      if (!hostList) return;
      hostList.innerHTML = trListHtml();
      wireTransportRows();
      wireTrMore();
    });
  }

  function transportSection() {
    var list = trAll();
    var alex = list.filter(function (r) { return r.gov === "alexandria"; }).length;
    var cai = list.filter(function (r) { return r.gov === "cairo"; }).length;
    var chips = [{ id: "all", name: "الكل" }, { id: "alexandria", name: "الإسكندرية" }, { id: "cairo", name: "القاهرة" }]
      .map(function (g) {
        return '<button type="button" class="ad-chip' + (trState.gov === g.id ? " is-on" : "") +
          '" data-trgov="' + g.id + '">' + esc(g.name) + "</button>";
      }).join("");
    return '<div class="ad-sec" id="ad-tr-sec">' +
      '<h2 class="ad-h2">خطوط المواصلات<span class="n">' +
        (siteDataReady("transport") ? list.length + " خط · " + alex + " إسكندرية · " + cai + " القاهرة" : "بيتحمّل…") +
      "</span></h2>" +
      '<p class="ad-hint">كل خط هنا بتقدر تعدّل أجرته أو تحذفه، وتضيف خط جديد. التعديل بيتنشر على الموقع فورًا.</p>' +
      '<div class="ad-actions"><button class="btn btn-primary" id="ad-tr-add" type="button">+ إضافة خط</button></div>' +
      trForm() +
      '<div class="ad-toolbar"><input id="ad-tr-q" type="search" placeholder="اكتب منطقة أو اسم خط" value="' + esc(trState.q) + '">' +
      '<div class="ad-chips">' + chips + "</div></div>" +
      (D.trBusy ? '<div class="ad-loading"><span class="spinner"></span> بيحمّل التعديلات…</div>' : "") +
      (D.trError ? '<p class="ad-msg is-err">' + esc(D.trError) + "</p>" : "") +
      '<div id="ad-tr-list">' + trListHtml() + "</div>" +
      "</div>";
  }

  function loadTransport(force) {
    if (!siteDataReady("transport")) ensureSiteData("transport");
    if (D.tr != null && !force) return;
    if (D.trBusy) return;
    var S = window.EGY_STORE;
    if (!S || typeof S.transportOverrides !== "function" || !S.configured()) { D.tr = []; return; }
    D.trBusy = true;
    D.trError = "";
    withTimeout(function () { return S.transportOverrides(); }, 12000, "تعديلات الخطوط").then(function (rows) {
      D.trBusy = false;
      D.tr = rows || [];
      if (window.EGY_TRANSPORT_UI && window.EGY_TRANSPORT_UI.applyOverrides) window.EGY_TRANSPORT_UI.applyOverrides(D.tr);
      if (ui.tab === "reports") renderTab();
    }, function (e) {
      D.trBusy = false;
      D.trError = "مش قادر أقرأ تعديلات الخطوط: " + ((e && e.message) || "خطأ");
      if (ui.tab === "reports") renderTab();
    });
  }

  function trMsg(text, kind) {
    var el = document.getElementById("ad-tr-msg");
    if (!el) return;
    el.textContent = text;
    el.className = "ad-msg" + (kind ? " is-" + kind : "");
  }

  function wireTransport() {
    var add = document.getElementById("ad-tr-add");
    if (add) add.addEventListener("click", function () {
      trState.form = { id: null, route: null };
      renderTab();
      var f = document.getElementById("ad-tr-form");
      if (f && f.scrollIntoView) f.scrollIntoView({ block: "center" });
    });
    var q = document.getElementById("ad-tr-q");
    if (q) q.addEventListener("input", function () {
      trState.q = q.value;
      trState.page = TR_PAGE;
      var hostList = document.getElementById("ad-tr-list");
      if (!hostList) return;
      hostList.innerHTML = trListHtml();
      wireTransportRows();
      wireTrMore();
    });
    $$(".ad-chip[data-trgov]").forEach(function (b) {
      b.addEventListener("click", function () {
        trState.gov = b.getAttribute("data-trgov");
        trState.page = TR_PAGE;
        renderTab();
      });
    });
    wireTransportRows();
    wireTrMore();
    var form = document.getElementById("ad-tr-form");
    if (form) {
      form.addEventListener("submit", function (e) { e.preventDefault(); saveTransportForm(form); });
      var cancel = document.getElementById("ad-tr-cancel");
      if (cancel) cancel.addEventListener("click", function () { trState.form = null; renderTab(); });
    }
  }

  function wireTransportRows() {
    $$(".ad-tr").forEach(function (el) {
      var id = el.getAttribute("data-id");
      var ed = $('[data-act="tr-edit"]', el);
      var del = $('[data-act="tr-del"]', el);
      if (ed) ed.addEventListener("click", function () {
        var r = trAll().filter(function (x) { return x.id === id; })[0];
        if (!r) return;
        trState.form = { id: id, route: r };
        renderTab();
        var f = document.getElementById("ad-tr-form");
        if (f && f.scrollIntoView) f.scrollIntoView({ block: "center" });
      });
      if (del) del.addEventListener("click", function () {
        if (!window.confirm("تحذف الخط ده من الموقع؟")) return;
        del.disabled = true;
        S.deleteTransport(id).then(function () {
          trState.form = null;
          loadTransport(true);
          msg("تم حذف الخط", "ok");
        }, function (e) {
          del.disabled = false;
          msg("مش قادر أحذف: " + ((e && e.message) || "خطأ"), "err");
        });
      });
    });
  }

  function saveTransportForm(form) {
    var g = function (n) { var el = form.elements[n]; return el ? String(el.value || "").trim() : ""; };
    var fare = Number(g("f_fare"));
    if (!fare || fare <= 0) { trMsg("اكتب أجرة صحيحة أكبر من صفر", "err"); return; }
    if (!g("f_src")) { trMsg("اسم المصدر مطلوب", "err"); return; }
    if (!g("f_url")) { trMsg("رابط المصدر مطلوب", "err"); return; }
    if (!g("f_date")) { trMsg("تاريخ المصدر مطلوب", "err"); return; }
    var old = trState.form && trState.form.route;
    var id = (trState.form && trState.form.id) || ("adm-" + Date.now());
    var body = {
      id: id,
      gov: g("gov"),
      type: g("type"),
      from: g("from"),
      to: g("to"),
      label: g("label") || (g("from") + " ← " + g("to")),
      fares: [{
        mode: g("f_mode"),
        modeName: trName(TR_MODES, g("f_mode")),
        fare: fare,
        unit: "جنيه",
        badge: g("f_badge") === "market" ? "market" : "official",
        sourceName: g("f_src"),
        sourceUrl: g("f_url"),
        sourceDate: g("f_date"),
        checkedAt: new Date().toISOString().slice(0, 10),
        note: g("f_note")
      }]
    };
    var prior = old && old.fares && old.fares[0];
    if (prior && prior.sourceDateNote && prior.sourceDate === body.fares[0].sourceDate) {
      body.fares[0].sourceDateNote = prior.sourceDateNote;
      body.fares[0].sourceDecisionUrl = prior.sourceDecisionUrl;
    }
    if (prior && prior.extraSources && prior.sourceUrl === body.fares[0].sourceUrl && prior.sourceDate === body.fares[0].sourceDate) {
      body.fares[0].extraSources = prior.extraSources;
    }
    if (old && old.fares && old.fares.length > 1) {
      body.fares = old.fares.map(function (f, i) { return i === 0 ? body.fares[0] : f; });
    }
    var btn = form.querySelector('button[type="submit"]');
    if (btn) btn.disabled = true;
    trMsg("بيحفظ…");
    S.saveTransport(id, body.gov, body).then(function () {
      trState.form = null;
      D.tr = null;
      loadTransport(true);
      msg("تم حفظ الخط — ظاهر على الموقع دلوقتي", "ok");
    }, function (e) {
      if (btn) btn.disabled = false;
      trMsg("مش قادر أحفظ: " + ((e && e.message) || "خطأ"), "err");
    });
  }

  /* ---------- بلاغات أسعار المنتجات («دفعت كام؟») ---------- */

  function priceById(id) {
    var l = D.prices || [];
    for (var i = 0; i < l.length; i++) if (l[i].id === id) return l[i];
    return null;
  }

  function govLabel(id) {
    if (!id) return "مش محددة";
    var gs = (window.EGY_TRANSPORT && window.EGY_TRANSPORT.governorates) || [];
    for (var i = 0; i < gs.length; i++) if (gs[i].id === id) return gs[i].name;
    return id;
  }

  function pBadgeChip(p) {
    if (!p) return "";
    var b = p.badge;
    var t = b === "official" ? "رسمي" : b === "tamween" ? "تموين" : b === "editorial" ? "تحريري" : "سوقي";
    var cls = b === "official" ? "official" : b === "tamween" ? "tamween" : "market";
    return '<span class="badge badge-' + cls + '">' + t + "</span>";
  }

  function curPriceTxt(p) {
    if (!p) return "مش في القائمة";
    if (p.valueMin != null && p.valueMin > 0) return money(p.valueMin) + "–" + money(p.valueMax) + " " + (p.unit || "");
    if (p.value != null && p.value > 0) return money(p.value) + " " + (p.unit || "");
    return "بانتظار السعر";
  }

  function priceRepRow(x) {
    var p = priceById(x.price_id);
    var cur = p ? (p.valueMin > 0 ? p.valueMin : p.value) : null;
    var diff = cur ? Math.round((Number(x.paid) - Number(cur)) * 100) / 100 : null;
    var diffTxt = diff == null ? "—" : (diff > 0 ? "+" : "") + money(diff);
    var dir = diff == null ? "" : (diff > 0 ? "is-up" : (diff < 0 ? "is-down" : "is-same"));
    return '<div class="ad-rep" data-prid="' + esc(x.id) + '">' +
      '<div class="ad-rep-top"><b>' + esc(p ? p.name : x.price_id) + '</b>' + pBadgeChip(p) + '</div>' +
      '<div class="ad-rep-grid">' +
      '<div><span>المبلّغ عنه</span><b>' + money(x.paid) + ' جنيه</b></div>' +
      '<div><span>المعروض حاليًا</span><b>' + esc(curPriceTxt(p)) + '</b></div>' +
      '<div><span>الفرق</span><b class="' + dir + '">' + diffTxt + '</b></div>' +
      '<div><span>المحافظة</span><b>' + esc(govLabel(x.gov)) + '</b></div>' +
      '<div><span>اللي بعت</span><b>' + esc(senderTxt(x)) + '</b></div>' +
      '</div>' +
      '<div class="ad-rep-note">' +
      '<span class="ad-rep-note-l">اللي الزائر كتبه</span>' +
      (String(x.comment || "").trim()
        ? '<p class="ad-rep-cmt" dir="auto">' + esc(x.comment) + '</p>'
        : '<p class="ad-rep-cmt is-empty">مفيش كلام مكتوب — الزائر سجّل الرقم بس</p>') +
      '</div>' +
      '<div class="ad-rep-meta">' + esc(fmtWhen(x.created_at)) + '</div>' +
      '<div class="ad-rep-actions">' +
      '<button class="btn btn-primary" type="button" data-pract="approve">موافقة → سعر بلغ عنه المستخدم</button>' +
      '<button class="btn" type="button" data-pract="reject">رفض</button>' +
      '</div></div>';
  }

  function loadPriceReports() {
    if (D.prepsBusy) return;
    var St = window.EGY_STORE;
    if (!St || typeof St.adminPriceRowReports !== "function") {
      D.preps = []; D.prepsError = "بيانات بلاغات المنتجات مش متاحة في النسخة المحمّلة";
      paintReports(); return;
    }
    D.prepsBusy = true;
    D.prepsError = "";
    withTimeout(function () { return St.adminPriceRowReports(); }, 12000, "بلاغات المنتجات").then(function (rows) {
      D.prepsBusy = false;
      D.prepsError = "";
      D.preps = rows || [];
      paintReports();
    }, function (e) {
      D.prepsBusy = false;
      D.prepsError = (e && e.message) ? e.message : "مش قادر أقرأ بلاغات المنتجات";
      if (D.preps == null) D.preps = [];
      paintReports();
    });
  }

  function wirePriceReportRows() {
    $$(".ad-rep[data-prid]").forEach(function (el) {
      var id = el.getAttribute("data-prid");
      var ap = $('[data-pract="approve"]', el);
      var rj = $('[data-pract="reject"]', el);
      function busy(on) {
        if (ap) ap.disabled = on;
        if (rj) rj.disabled = on;
      }
      if (ap) ap.addEventListener("click", function () {
        busy(true);
        window.EGY_STORE.approvePriceRowReport(id).then(function (res) {
          msg(res && res.reports > 1 ? "تمت الموافقة — الرقم معتمد من " + res.reports + " بلاغ" : "تمت الموافقة — ظهر كسعر بلغ عنه المستخدم", "ok");
          D.preps = null;
          loadPriceReports();
        }, function (e) {
          busy(false);
          msg("مش قادر أوافق: " + ((e && e.message) || "خطأ"), "err");
        });
      });
      if (rj) rj.addEventListener("click", function () {
        busy(true);
        window.EGY_STORE.rejectPriceRowReport(id).then(function () {
          msg("تم رفض البلاغ", "ok");
          D.preps = null;
          loadPriceReports();
        }, function (e) {
          busy(false);
          msg("مش قادر أرفض: " + ((e && e.message) || "خطأ"), "err");
        });
      });
    });
  }

  /* البلاغات متقسّمة زي ما المستخدم طلب: الأسعار / السلع / القطارات / المواصلات */
  var PRICE_CATS = { energy: 1, gold: 1, building: 1 };

  function reportGroups() {
    var reps = D.reports || [];
    var preps = D.preps || [];
    var prices = [], goods = [];
    preps.forEach(function (x) {
      var p = priceById(x.price_id);
      var cat = p && p.category;
      if (PRICE_CATS[cat]) prices.push(x); else goods.push(x);
    });
    return {
      prices: prices, goods: goods,
      trains: reps.filter(function (x) { return x.mode === "train"; }),
      transport: reps.filter(function (x) { return x.mode !== "train"; })
    };
  }

  function repGroupHead(title, n, note) {
    return '<h2 class="ad-h2">' + esc(title) + '<span class="n">' + n + ' بلاغ</span></h2>' +
      (note ? '<p class="ad-hint">' + note + "</p>" : "");
  }

  /* جسم مجموعة بلاغات: الصفوف الأول، وبعدين الخطأ، وبعدين التحميل.
     الترتيب مقصود: لو فيه صفوف معروضة، التحديث الشغال مش بيمسحها. */
  function repsBody(list, kind, emptyNote, busy, error, loaded) {
    var rows = list || [];
    var updating = busy ? '<p class="ad-hint">بيحدّث…</p>' : "";
    var body = rows.length
      ? '<div class="ad-reps">' + rows.map(kind === "price" ? priceRepRow : repRow).join("") + "</div>"
      : "";
    if (error) {
      return '<div class="card ad-card ad-error"><p class="muted">' + esc(error) + "</p>" +
        '<div class="ad-actions"><button class="btn" type="button" data-reps-retry="1">جرّب تاني</button></div></div>' + body;
    }
    if (body) return body + updating;
    /* اتقرأ قبل كده وفاضي: بنقولها بصراحة. التحديث الدوري مش بيرجّع السبينر. */
    if (loaded) return '<p class="ad-hint">' + esc(emptyNote) + "</p>" + updating;
    if (busy) return '<div class="ad-loading"><span class="spinner"></span> بيحمّل البلاغات…</div>';
    return '<p class="ad-hint">' + esc(emptyNote) + "</p>";
  }

  function reportsTab() {
    if (D.reports == null && !D.reportsBusy) loadReports();
    if (D.preps == null && !D.prepsBusy) loadPriceReports();
    /* تبويب البلاغات فيه محرر خطوط المواصلات وتعديلات القطارات — البيانات
       بتتجاب بعد أول رسمة، والقسم بيقول «بيتحمّل» لحد ما توصل */
    if (!siteDataReady("transport")) ensureSiteData("transport");
    if (!siteDataReady("railway")) ensureSiteData("railway");
    var g = reportGroups();
    var trSec;
    try {
      trSec = transportSection();
    } catch (err) {
      trSec = '<div class="card ad-card ad-error"><h2>مش قادر أعرض خطوط المواصلات</h2>' +
        '<p class="muted">' + esc((err && err.message) || "خطأ") + '</p>' +
        '<div class="ad-actions"><button class="btn btn-primary" id="ad-tr-retry" type="button">جرّب تاني</button></div></div>';
    }
    if (D.tr == null) loadTransport();
    var railSec;
    try { railSec = railwaySection(); } catch (e2) { railSec = ""; }

    return '<div class="ad-sec" id="ad-grp-prices">' +
        repGroupHead("بلاغات الأسعار", g.prices.length, "وقود وذهب ومواد بناء — «دفعت كام؟» من صفحة الأسعار.") +
        repsBody(g.prices, "price", "مفيش بلاغات على الأسعار.", D.prepsBusy, D.prepsError, D.preps != null) + "</div>" +
      '<div class="ad-sec" id="ad-grp-goods">' +
        repGroupHead("بلاغات السلع", g.goods.length, "أكل وعيش وتموين.") +
        repsBody(g.goods, "price", "مفيش بلاغات على السلع.", D.prepsBusy, D.prepsError, D.preps != null) + "</div>" +
      '<div class="ad-sec" id="ad-grp-trains">' +
        repGroupHead("بلاغات القطارات", g.trains.length, "بلاغات أسعار تذاكر القطارات.") +
        repsBody(g.trains, "route", "مفيش بلاغات على القطارات.", D.reportsBusy, D.reportsError, D.reports != null) + "</div>" +
      '<div class="ad-sec" id="ad-grp-transport">' +
        repGroupHead("بلاغات المواصلات", g.transport.length, "بلاغات أجرة الخطوط (ميكروباص/سرفيس/أتوبيس).") +
        repsBody(g.transport, "route", "مفيش بلاغات على المواصلات.", D.reportsBusy, D.reportsError, D.reports != null) + "</div>" +
      trSec + railSec;
  }

  /* ---------- تعديل أرقام القطارات ---------- */

  var raState = { q: "", limit: 30 };

  function railAll() { return ((window.EGY_RAILWAY || {}).routes || []); }

  function railOvMap() {
    var m = {};
    (D.railOv || []).forEach(function (r) { if (r && r.id) m[r.id] = r; });
    return m;
  }

  function railFiltered() {
    var q = raState.q.trim().toLowerCase();
    var list = railAll();
    if (!q) return list;
    return list.filter(function (r) {
      var hay = [r.from, r.to, r.fromGovName, r.toGovName, r.id].join(" ").toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }

  function railRow(r) {
    var ov = railOvMap()[r.id];
    var body = (ov && ov.body) ? ov.body : r;
    var lo = body.minPrice != null ? body.minPrice : "";
    var hi = body.maxPrice != null ? body.maxPrice : "";
    return '<div class="ad-rail" data-rid="' + esc(r.id) + '">' +
      '<div class="ad-rail-top"><b>' + esc((r.from || r.fromGovName) + " ← " + (r.to || r.toGovName)) + '</b>' +
      (ov && !ov.deleted ? '<span class="badge badge-market">معدّل يدويًا</span>' : "") +
      '<span class="ad-rail-n">' + (r.trains || []).length + " صف قطار</span></div>" +
      '<div class="ad-rail-fields">' +
      '<label>أقل سعر<input type="number" inputmode="decimal" min="0" step="0.5" name="min" value="' + esc(lo) + '"></label>' +
      '<label>أعلى سعر<input type="number" inputmode="decimal" min="0" step="0.5" name="max" value="' + esc(hi) + '"></label>' +
      '<button class="btn btn-primary" type="button" data-railsave>حفظ</button>' +
      '<span class="ad-rail-msg" role="status" aria-live="polite"></span>' +
      '</div></div>';
  }

  function railwaySection() {
    var list = railAll();
    var rows = railFiltered();
    var shown = rows.slice(0, raState.limit);
    var ovCount = (D.railOv || []).filter(function (r) { return r && !r.deleted; }).length;
    if (D.railOv == null && !D.railOvBusy && !D.railOvError) loadRailwayOverrides();
    return '<div class="ad-sec" id="ad-rail-sec">' +
      '<h2 class="ad-h2">تعديل أرقام القطارات<span class="n">' +
        (siteDataReady("railway") ? list.length + " مسار · " + ovCount + " معدّل" : "بيتحمّل…") +
      "</span></h2>" +
      '<p class="ad-hint">تعديل أقل وأعلى سعر للمسار بيظهر على الموقع فورًا. الأرقام اللي مش معدّلة هي اللي في العينة المنشورة.</p>' +
      (D.railOvBusy ? '<div class="ad-loading"><span class="spinner"></span> بيحمّل تعديلات القطارات…</div>' : "") +
      (D.railOvError ? '<div class="card ad-card ad-error"><p class="muted">' + esc(D.railOvError) + '</p>' +
        '<div class="ad-actions"><button class="btn btn-primary" id="ad-rail-retry" type="button">جرّب تاني</button></div></div>' : "") +
      '<div class="ad-toolbar"><input id="ad-rail-q" type="search" placeholder="ابحث بمحطة أو محافظة" value="' + esc(raState.q) + '"></div>' +
      (shown.length ? '<div class="ad-rails">' + shown.map(railRow).join("") + "</div>"
        : (siteDataReady("railway") ? '<p class="ad-hint">مفيش مسار مطابق للبحث.</p>'
          : (siteDataFailed.railway
            ? '<div class="card ad-card ad-error"><p class="muted">مش قادر أحمّل بيانات القطارات.</p>' +
              '<div class="ad-actions"><button class="btn btn-primary" type="button" data-sitedata="railway">جرّب تاني</button></div></div>'
            : '<div class="ad-loading"><span class="spinner"></span> بيحمّل بيانات القطارات…</div>'))) +
      (rows.length > shown.length ? '<div class="ad-actions"><button class="btn" id="ad-rail-more" type="button">عرض ' +
        Math.min(30, rows.length - shown.length) + " مسار كمان</button></div>" : "") +
      "</div>";
  }

  function loadRailwayOverrides(force) {
    if (D.railOv != null && !force) return;
    if (D.railOvBusy) return;
    var St = window.EGY_STORE;
    if (!St || typeof St.railwayOverrides !== "function" || !St.configured()) { D.railOv = []; return; }
    D.railOvBusy = true;
    D.railOvError = "";
    withTimeout(function () { return St.railwayOverrides(); }, 12000, "تعديلات القطارات").then(function (rows) {
      D.railOvBusy = false;
      D.railOv = rows || [];
      if (window.EGY_RAILWAY_UI && window.EGY_RAILWAY_UI.applyOverrides) window.EGY_RAILWAY_UI.applyOverrides(D.railOv);
      if (ui.tab === "reports") renderTab();
    }, function (e) {
      D.railOvBusy = false;
      D.railOvError = "مش قادر أقرأ تعديلات القطارات: " + ((e && e.message) || "خطأ");
      if (ui.tab === "reports") renderTab();
    });
  }

  function wireRailway() {
    var q = $("#ad-rail-q");
    if (q) {
      var timer = null;
      q.addEventListener("input", function () {
        clearTimeout(timer);
        timer = setTimeout(function () { raState.q = q.value; raState.limit = 30; renderTab(); }, 200);
      });
    }
    var more = $("#ad-rail-more");
    if (more) more.addEventListener("click", function () { raState.limit += 30; renderTab(); });
    var retry = $("#ad-rail-retry");
    if (retry) retry.addEventListener("click", function () { D.railOvError = ""; D.railOv = null; renderTab(); });
    $$(".ad-rail[data-rid]").forEach(function (el) {
      var id = el.getAttribute("data-rid");
      var btn = $("[data-railsave]", el);
      if (!btn) return;
      btn.addEventListener("click", function () {
        var base = null;
        railAll().forEach(function (r) { if (r.id === id) base = r; });
        if (!base) return;
        var msgEl = $(".ad-rail-msg", el);
        var loRaw = String(($('input[name="min"]', el) || {}).value || "").trim();
        var hiRaw = String(($('input[name="max"]', el) || {}).value || "").trim();
        var lo = loRaw === "" ? null : Number(loRaw);
        var hi = hiRaw === "" ? null : Number(hiRaw);
        if ((lo != null && !(lo >= 0 && lo <= 5000)) || (hi != null && !(hi >= 0 && hi <= 5000))) {
          if (msgEl) msgEl.textContent = "السعر لازم يكون بين 0 و 5000.";
          return;
        }
        if (lo != null && hi != null && hi < lo) {
          if (msgEl) msgEl.textContent = "أعلى سعر أقل من أقل سعر.";
          return;
        }
        var body = {};
        Object.keys(base).forEach(function (k) { body[k] = base[k]; });
        body.minPrice = lo;
        body.maxPrice = hi;
        btn.disabled = true;
        if (msgEl) msgEl.textContent = "بيحفظ…";
        window.EGY_STORE.saveRailwayOverride(id, base.fromGov, body).then(function () {
          btn.disabled = false;
          if (msgEl) msgEl.textContent = "اتحفظ ✓";
          D.railOv = null;
          loadRailwayOverrides(true);
          msg("تم تحديث سعر المسار على الموقع", "ok");
        }, function (e) {
          btn.disabled = false;
          if (msgEl) msgEl.textContent = "مش قادر أحفظ: " + ((e && e.message) || "خطأ");
        });
      });
    });
  }

  /* ---------- التحكم في أزرار الموقع وأقسامه ---------- */

  var CONTROL_KEYS = [
    { key: "hide.prices", label: "قسم الأسعار", note: "الرابط في القايمة وصفحة الأسعار" },
    { key: "hide.transport", label: "قسم المواصلات", note: "الرابط وصفحة خطوط المواصلات" },
    { key: "hide.trains", label: "قسم القطارات", note: "الرابط وصفحة تذاكر القطارات" },
    { key: "hide.news", label: "قسم الأخبار والمقالات", note: "الرابط وصفحة المقالات" },
    { key: "hide.support", label: "قسم الدعم", note: "الرابط وصفحة الدعم" },
    { key: "hide.install", label: "زرار التثبيت", note: "زرار «تثبيت» في الهيدر" }
  ];

  function loadSettings() {
    if (D.settingsBusy) return;
    var St = window.EGY_STORE;
    if (!St || typeof St.loadSiteSettings !== "function") {
      D.settings = {}; D.settingsError = ""; return;
    }
    D.settingsBusy = true;
    St.loadSiteSettings().then(function (st) {
      D.settingsBusy = false; D.settingsError = ""; D.settings = st || {};
      if (ui.tab === "control") renderTab();
    }, function (e) {
      D.settingsBusy = false;
      D.settings = null;
      D.settingsError = (e && e.message) ? e.message : "مش قادر أقرأ إعدادات الموقع";
      if (ui.tab === "control") renderTab();
    });
  }

  function controlTab() {
    if (D.settings == null) {
      if (!D.settingsBusy && !D.settingsError) loadSettings();
      if (D.settingsError) {
        return '<div class="card ad-card ad-error"><h2>التحكم في الموقع مش متاح لسه</h2>' +
          '<p class="muted">' + esc(D.settingsError) + '</p>' +
          '<p class="ad-hint">الواجهة جاهزة ومستنية دالتين في قاعدة البيانات: ' +
          '<code>public_site_settings()</code> للقراءة و<code>admin_site_setting_upsert(p_key, p_value)</code> للكتابة.</p>' +
          '<div class="ad-actions"><button class="btn btn-primary" id="ad-set-retry" type="button">جرّب تاني</button></div></div>';
      }
      return '<div class="ad-loading"><span class="spinner"></span> بيحمّل إعدادات الموقع…</div>';
    }
    var on = D.settings || {};
    var rows = CONTROL_KEYS.map(function (c) {
      var checked = String(on[c.key] || "") === "1";
      return '<label class="ad-switch"><input type="checkbox" data-setkey="' + esc(c.key) + '"' +
        (checked ? " checked" : "") + '><span class="ad-switch-t">' + esc(c.label) + '</span>' +
        '<span class="ad-switch-n">' + esc(c.note) + '</span></label>';
    }).join("");
    return '<div class="ad-sec"><h2 class="ad-h2">أزرار الموقع وأقسامه</h2>' +
      '<p class="ad-hint">الشيك معناه «مخفي من الموقع». التغيير بيتحفظ فورًا وبيبان لكل الزوار.</p>' +
      '<div class="ad-switches">' + rows + '</div></div>' +
      publishCard();
  }

  /* ---------- نشر الأسعار والأخبار ----------
     الزوار بيقروا من ملفات ثابتة على التخزين، مش من قاعدة البيانات.
     الزر ده بيبني الملفات من اللي في القاعدة دلوقتي ويرفعها، فالتعديل
     مش بيبان للزوار غير بعد النشر. */
  function snapLine(info) {
    if (info && info.builtAt) {
      var d = new Date(info.builtAt);
      return "آخر نشر: " + (isNaN(d) ? info.builtAt : d.toLocaleString("ar-EG")) +
        (info.counts ? " · " + info.counts.prices + " سعر · " + info.counts.articles + " مقال" : "");
    }
    return "لسه ما اتنشرش من هنا.";
  }

  function publishCard() {
    var line = snapLine(D.snapInfo);
    var CFG = (window.EGY_CONFIG && window.EGY_CONFIG.staticData) || {};
    if (CFG.publish === false) {
      /* نسخة البريفير: الزوار بيقروا ملفات على نفس الاستضافة، والنشر بيحصل بالـdeploy
         مش من المتصفح — فالكارت هنا للعرض بس ومفيش زر نشر بيكدب. */
      return '<div class="ad-sec"><h2 class="ad-h2">ملفات الأسعار والأخبار (قراءة)</h2>' +
        '<p class="ad-hint">الزوار بيقروا الأسعار والأخبار من ملفات ثابتة على نفس الاستضافة ' +
        '(مجلد data) بدل قاعدة البيانات، عشان الموقع يفضل سريع ومايستهلكش من القاعدة مع كل فتحة. ' +
        'في النسخة دي الملفات بتتبني وقت النشر، مفيش زر نشر من المتصفح.</p>' +
        '<p class="ad-hint" id="ad-snap-info">' + esc(line) + '</p>' +
        '<div class="ad-actions"><button class="btn" id="ad-snap-refresh" type="button">تحديث الحالة</button></div>' +
        '<p class="ad-msg" id="ad-snap-msg" hidden role="status" aria-live="polite"></p></div>';
    }
    return '<div class="ad-sec"><h2 class="ad-h2">نشر الأسعار والأخبار</h2>' +
      '<p class="ad-hint">الزوار بيقروا الأسعار والأخبار من ملفات ثابتة، عشان الموقع يفضل سريع ' +
      'ومايستهلكش من قاعدة البيانات مع كل فتحة. أي تعديل بتحفظه هنا بيفضل في قاعدة البيانات ' +
      'ومايظهرش للناس غير لما تدوس «نشر الآن».</p>' +
      '<p class="ad-hint" id="ad-snap-info">' + esc(line) + '</p>' +
      '<div class="ad-actions"><button class="btn btn-primary" id="ad-snap-publish" type="button">نشر الآن</button>' +
      '<button class="btn" id="ad-snap-refresh" type="button">تحديث الحالة</button></div>' +
      '<p class="ad-msg" id="ad-snap-msg" hidden role="status" aria-live="polite"></p></div>';
  }

  function loadSnapInfo() {
    var St = window.EGY_STORE;
    if (!St || typeof St.snapshotInfo !== "function") return;
    St.snapshotInfo().then(function (o) {
      D.snapInfo = o;
      /* بنحدّث سطر الحالة بس، مش الكارت كله: إعادة رسم الكارت بتمسح رسالة النشر */
      var el = document.getElementById("ad-snap-info");
      if (el) el.textContent = snapLine(o);
    }, function () {});
  }

  function wirePublish() {
    var btn = document.getElementById("ad-snap-publish");
    var msgEl = document.getElementById("ad-snap-msg");
    var refresh = document.getElementById("ad-snap-refresh");
    function say(t, kind) {
      if (!msgEl) return;
      msgEl.hidden = false;
      msgEl.textContent = t;
      msgEl.className = "ad-msg" + (kind ? " ad-msg-" + kind : "");
    }
    if (refresh) refresh.addEventListener("click", function () { loadSnapInfo(); say("بيحدّث الحالة…"); });
    if (!btn) return;
    btn.addEventListener("click", function () {
      var St = window.EGY_STORE;
      if (!St || typeof St.buildSnapshot !== "function") { say("النشر مش متاح في النسخة دي", "err"); return; }
      btn.disabled = true;
      say("بيبني الملفات من قاعدة البيانات…");
      St.buildSnapshot().then(function (built) {
        say("بيرفع " + built.files.length + " ملف…");
        return St.publishSnapshot(built).then(function (res) {
          D.snapInfo = res.latest;
          var el = document.getElementById("ad-snap-info");
          if (el) el.textContent = snapLine(res.latest);
          say("اتنشر ✓ — " + res.files + " ملف. الزوار هيشوفوا التحديث خلال دقيقة.", "ok");
          msg("تم نشر الأسعار والأخبار", "ok");
          btn.disabled = false;
        });
      }).catch(function (e) {
        say("النشر فشل: " + ((e && e.message) || "خطأ"), "err");
        btn.disabled = false;
      });
    });
  }

  function wireControl() {
    wirePublish();
    if (!D.snapInfo) loadSnapInfo();
    var retry = $("#ad-set-retry");
    if (retry) retry.addEventListener("click", function () { D.settingsError = ""; D.settings = null; renderTab(); });
    $$("[data-setkey]").forEach(function (el) {
      el.addEventListener("change", function () {
        var key = el.getAttribute("data-setkey");
        var val = el.checked ? "1" : "0";
        el.disabled = true;
        window.EGY_STORE.saveSiteSetting(key, val).then(function () {
          el.disabled = false;
          if (!D.settings) D.settings = {};
          D.settings[key] = val;
          msg("تم تحديث «" + key.replace("hide.", "") + "» على الموقع", "ok");
        }, function (e) {
          el.disabled = false;
          el.checked = !el.checked;
          msg("مش قادر أحفظ: " + ((e && e.message) || "خطأ"), "err");
        });
      });
    });
  }

  function loadReports() {
    if (D.reportsBusy) return;
    var St = window.EGY_STORE;
    if (!St || typeof St.adminPriceReports !== "function") {
      D.reports = []; D.reportsError = "بيانات البلاغات مش متاحة في النسخة المحمّلة";
      paintReports(); return;
    }
    D.reportsBusy = true;
    D.reportsError = "";
    withTimeout(function () { return St.adminPriceReports(); }, 12000, "بلاغات المواصلات").then(function (rows) {
      D.reportsBusy = false;
      D.reportsError = "";
      D.reports = rows || [];
      paintReports();
    }, function (e) {
      D.reportsBusy = false;
      D.reportsError = (e && e.message) ? e.message : "مش قادر أقرأ البلاغات";
      if (D.reports == null) D.reports = [];
      paintReports();
    });
  }

  /* رسمة واحدة لكل حالات البلاغات: أي قراءة تخلص (نجحت أو فشلت) بتعيد رسم
     التبويب من الحالة الحالية. قبل كده كان لكل مجموعة مسار رسم لوحده،
     ومسار بلاغات المنتجات كان بيدوّر على عنصر مش موجود بعد تجميع الأقسام —
     فالسبينر كان بيفضل مكانه للأبد من غير أي رسالة خطأ. */
  function paintReports() {
    if (!stillMine()) return;
    var loaded = D.reports != null || D.preps != null;
    var total = reportsTotal();
    if (loaded) {
      setCardCount("reports", total);
      setKpi("reports", total);
    }
    var btn = $('.ad-tab[data-tab="reports"]');
    if (btn) {
      var n = $(".n", btn);
      if (!n) { n = document.createElement("span"); n.className = "n"; btn.appendChild(n); }
      n.textContent = loaded ? String(total) : "";
    }
    if (ui.tab !== "reports") return;
    var body = $("#ad-body");
    if (!body) return;
    body.innerHTML = reportsTab();
    wireReportsTab();
  }

  /* ---------- تحديث تلقائي للبلاغات: كل 30 ثانية + لما الصفحة ترجع للتركيز ---------- */
  var repTimer = null;
  function stopReportsPolling() {
    if (repTimer) { clearInterval(repTimer); repTimer = null; }
  }
  function startReportsPolling() {
    /* شغال خلاص: إعادة الضبط مع كل رسمة كانت بتأجّل التحديث كل مرة */
    if (repTimer) return;
    repTimer = setInterval(function () {
      if (ui.tab !== "reports" || document.hidden) { stopReportsPolling(); return; }
      loadReports();
      loadPriceReports();
    }, 30000);
  }
  function reportsRefreshNow() {
    if (ui.tab !== "reports" || document.hidden) return;
    loadReports();
  }

  function wireReportsTab() {
    $$("[data-sitedata]").forEach(function (b) {
      b.addEventListener("click", function () {
        var name = b.getAttribute("data-sitedata");
        siteDataFailed[name] = false;
        siteData[name] = false;
        ensureSiteData(name);
        renderTab();
      });
    });
    wireTransport();
    wireRailway();
    wirePriceReportRows();
    var trRetry = $("#ad-tr-retry");
    if (trRetry) trRetry.addEventListener("click", function () { D.tr = null; renderTab(); });
    var retry = $("#ad-rep-retry");
    if (retry) retry.addEventListener("click", function () { D.reports = null; D.reportsError = ""; renderTab(); });
    $$("[data-reps-retry]").forEach(function (b) {
      b.addEventListener("click", function () {
        D.reports = null; D.reportsError = ""; D.preps = null; D.prepsError = "";
        renderTab();
      });
    });
    wireReportRows();
    startReportsPolling();
  }

  function wireReportRows() {
    $$(".ad-rep").forEach(function (el) {
      var id = el.getAttribute("data-id");
      var ap = $('[data-act="approve"]', el);
      var rj = $('[data-act="reject"]', el);
      function busy(on) {
        if (ap) ap.disabled = on;
        if (rj) rj.disabled = on;
      }
      if (ap) ap.addEventListener("click", function () {
        busy(true);
        S.approveReport(id).then(function (res) {
          msg(res && res.reports > 1 ? "تمت الموافقة — الرقم معتمد من " + res.reports + " بلاغ" : "تمت الموافقة وحوّلناه لسعر سوقي", "ok");
          D.reports = null;
          loadReports();
        }, function (e) {
          busy(false);
          msg("مش قادر أوافق: " + ((e && e.message) || "خطأ"), "err");
        });
      });
      if (rj) rj.addEventListener("click", function () {
        busy(true);
        S.rejectReport(id).then(function () {
          msg("تم رفض البلاغ", "ok");
          D.reports = null;
          loadReports();
        }, function (e) {
          busy(false);
          msg("مش قادر أرفض: " + ((e && e.message) || "خطأ"), "err");
        });
      });
    });
  }

  /* ---------- تبويب الأسعار ---------- */

  function filteredPrices() {
    var q = ui.q.trim().toLowerCase();
    return D.prices.filter(function (p) {
      if (ui.cat !== "all" && p.category !== ui.cat) return false;
      if (ui.basis !== "all" && p.badge !== ui.basis) return false;
      if (!q) return true;
      var hay = (p.name + " " + p.group + " " + p.sourceName + " " + (p.reference || "") + " " + catName(p.category)).toLowerCase();
      return hay.indexOf(q) !== -1;
    });
  }

  /* إيقاع التحديث لكل قسم — بنقوله صريح في اللوحة بدل ما نوعد بتحديث يومي مش موجود */
  var CADENCE = {
    gold: "عيار 18 و21 و24 وجنيه الذهب بيقرأهم محدّث آلي من البوابة الحكومية، والفضة عيار 999 آلي من edahabapp، وكل قراءة بتتسجل في سجل التحديث. عيار 22 و14 والفضة 925 مصادرها خاصة (آي صاغة / edahabapp) وبتتحدث يدوي.",
    energy: "القسم ده بيتفحص كل يوم، لكن بيتغير بقرار رسمي بس (لجنة التسعير/الوزير) — مش يوميًا.",
    tamween: "القسم ده بيتفحص كل يوم، وبيتغير بقرار من وزارة التموين بس — مش يوميًا.",
    bread: "القسم ده بيتفحص كل يوم، وبيتغير بقرار رسمي بس — مش يوميًا.",
    building: "القسم ده أسعار سوق. بيتفحص كل يوم، وبيتحدث يدوي من نشرة/جريدة — مفيش مصدر رسمي يومي.",
    food: "القسم ده بيتقرأ آليًا كل يوم من البوابة الحكومية (app.prices.idsc.gov.eg) — متوسط تجزئة وطني بتاريخ المصدر. الصفوف اللي المصدر بيرجّعها بشكل مش سليم (رقم مكرر بقيمتين، أو جملة أقل من ربع التجزئة، أو قفزة أكبر من 3 أضعاف) بتترفض وبتفضل على رقمها وتاريخها القديم، وبتتسجل في سجل التحديث بسبب الرفض. خضار سوق العبور مصدرها نشرة آفاق نيوز وبتتحدث يدوي."
  };

  function pricesTab() {
    var cats = '<option value="all">كل الأقسام</option>';
    D.categories.forEach(function (c) {
      cats += '<option value="' + esc(c.id) + '"' + (ui.cat === c.id ? " selected" : "") + ">" + esc(c.name) + "</option>";
    });
    var cadence = (ui.cat !== "all" && CADENCE[ui.cat])
      ? '<p class="ad-hint ad-cadence">إيقاع التحديث: ' + esc(CADENCE[ui.cat]) + "</p>"
      : "";
    return cadence + '<div class="ad-bar">' +
      '<input id="ad-q" type="search" placeholder="ابحث بالاسم أو المصدر…" value="' + esc(ui.q) + '" aria-label="بحث في الأسعار">' +
      '<select id="ad-cat" aria-label="القسم">' + cats + "</select>" +
      '<select id="ad-basis" aria-label="النوع">' +
      '<option value="all">الكل</option>' +
      '<option value="official"' + (ui.basis === "official" ? " selected" : "") + ">رسمي</option>" +
      '<option value="tamween"' + (ui.basis === "tamween" ? " selected" : "") + ">تموين</option>" +
      '<option value="market"' + (ui.basis === "market" ? " selected" : "") + ">سوقي</option>" +
      "</select>" +
      '<button class="btn btn-primary" id="ad-new" type="button">+ إضافة سلعة</button>' +
      "</div>" +
      '<div id="ad-prices-box">' + pricesRowsHtml() + "</div>";
  }

  /* صفوف الأسعار: بتترسم على دفعات (50 صف في المرة) — الجدول كله مرة واحدة
     كان بيدخل 4000 عنصر في الصفحة وياخد ~150 مللي في الـlayout لوحده. */
  function pricesRowsHtml() {
    var items = filteredPrices();
    var total = items.length;
    var page = ui.page || PRICE_PAGE;
    var shown = items.slice(0, page);
    var rows = shown.map(function (p) {
      return '<tr data-id="' + esc(p.id) + '">' +
        '<td class="ad-nm"><b>' + esc(p.name) + '</b><span class="muted">' + esc(p.group || "") + "</span></td>" +
        "<td>" + esc(catName(p.category)) + "</td>" +
        '<td class="ad-val">' + ((p.valueMin != null && p.valueMax != null)
          ? '<b>من ' + fmtNum(p.valueMin) + " لـ " + fmtNum(p.valueMax) + '</b> <span class="muted">' + esc(p.unit) + "</span>"
          : (p.value == null
            ? '<b class="muted">بانتظار السعر</b>'
            : '<b>' + fmtNum(p.value) + '</b> <span class="muted">' + esc(p.unit) + "</span>")) + "</td>" +
        "<td>" + ((p.valueMin != null && p.valueMax != null)
          ? '<span class="badge badge-market">سوقي</span>'
          : (p.value == null
          ? '<span class="badge badge-pending">بانتظار السعر</span>'
          : p.badge === "official"
            ? '<span class="badge badge-official">رسمي</span>'
            : p.badge === "editorial"
              ? '<span class="badge badge-range">نطاق سوقي</span>'
              : p.badge === "tamween"
                ? '<span class="badge badge-tamween">تموين</span>'
                : '<span class="badge badge-market">سوقي</span>')) + "</td>" +
        '<td class="ad-src"><span>' + esc(p.sourceName) + "</span>" +
        (p.reference ? '<span class="muted">' + esc(p.reference) + "</span>" : '<span class="ad-warn">بدون مرجع</span>') + "</td>" +
        "<td>" + esc(fmtDate(p.sourceDate)) + "</td>" +
        '<td class="ad-acts"><button class="btn btn-sm" type="button" data-act="edit">تعديل</button>' +
        '<button class="btn btn-sm btn-danger" type="button" data-act="del">حذف</button></td>' +
        "</tr>";
    }).join("");

    return '<div class="table-card"><table class="ad-table"><thead><tr>' +
      "<th>السلعة</th><th>القسم</th><th>السعر</th><th>النوع</th><th>المصدر والمرجع</th><th>تاريخ المصدر</th><th></th>" +
      "</tr></thead><tbody>" + (rows || '<tr><td colspan="7"><div class="empty"><strong>مفيش نتائج</strong>جرّب بحث تاني أو شيل الفلتر.</div></td></tr>') + "</tbody></table></div>" +
      (total > shown.length
        ? '<div class="ad-bar ad-bar-end"><button class="btn" id="ad-more" type="button">عرض ' +
          Math.min(PRICE_PAGE, total - shown.length) + ' كمان <span class="muted">(' + shown.length + " من " + total + ")</span></button></div>"
        : "") +
      '<p class="ad-hint">بيظهر ' + shown.length + " من " + total + " سعر" +
        (total !== D.prices.length ? " (من أصل " + D.prices.length + " في الموقع)" : "") +
        ". أي تعديل بيتحفظ وينشر على طول.</p>";
  }

  /* تحديث الجدول لوحده بعد البحث أو «عرض المزيد» — من غير إعادة رسم الشريط
     كله ولا فقدان التركيز في خانة البحث */
  function paintPriceRows() {
    var box = document.getElementById("ad-prices-box");
    if (!box) return;
    box.innerHTML = pricesRowsHtml();
  }

  function wirePrices() {
    var q = $("#ad-q");
    var qTimer = null;
    q.addEventListener("input", function () {
      ui.q = q.value;
      ui.page = PRICE_PAGE;
      /* بحث بسرعة: بنستنى المستخدم يخلص كلمة قبل ما نعيد رسم الجدول */
      clearTimeout(qTimer);
      qTimer = setTimeout(paintPriceRows, 100);
    });
    $("#ad-cat").addEventListener("change", function () { ui.cat = this.value; ui.page = PRICE_PAGE; renderTab(); });
    $("#ad-basis").addEventListener("change", function () { ui.basis = this.value; ui.page = PRICE_PAGE; renderTab(); });
    $("#ad-new").addEventListener("click", function () { openEditor(null); });

    /* جسم التبويب بيفضل موجود بين التبويبات، فالاستماع بيتحط مرة واحدة بس */
    var body = $("#ad-body");
    if (!body || body.getAttribute("data-wired") === "1") return;
    body.setAttribute("data-wired", "1");
    body.addEventListener("click", function (e) {
      if (ui.tab !== "prices") return;
      if (e.target.closest("#ad-more")) {
        ui.page = (ui.page || PRICE_PAGE) + PRICE_PAGE;
        paintPriceRows();
        return;
      }
      var btn = e.target.closest("button[data-act]");
      if (!btn) return;
      var tr = btn.closest("tr");
      if (!tr) return;
      var id = tr.getAttribute("data-id");
      var p = D.prices.filter(function (x) { return x.id === id; })[0];
      if (!p) return;
      if (btn.getAttribute("data-act") === "edit") openEditor(p);
      else removePrice(p);
    });
  }

  function removePrice(p) {
    if (!window.confirm("تحذف «" + p.name + "» من الموقع؟ الخطوة دي مش بترجع.")) return;
    S.deletePrice(p.id).then(function () {
      D.prices = D.prices.filter(function (x) { return x.id !== p.id; });
      viewDash();
      msg("اتحذف «" + p.name + "» من الموقع");
    }, function (e) { msg(e.message || "مش قادر أحذف", "err"); });
  }

  /* ---------- محرر السعر ---------- */

  function field(label, name, value, opts) {
    opts = opts || {};
    var input;
    if (opts.type === "select") {
      input = '<select name="' + name + '" id="f-' + name + '">' + opts.options + "</select>";
    } else if (opts.type === "textarea") {
      input = '<textarea name="' + name + '" id="f-' + name + '" rows="2">' + esc(value) + "</textarea>";
    } else {
      input = '<input name="' + name + '" id="f-' + name + '" type="' + (opts.type || "text") + '"' +
        (opts.dir ? ' dir="' + opts.dir + '"' : "") +
        (opts.step ? ' step="' + opts.step + '"' : "") +
        (opts.placeholder ? ' placeholder="' + esc(opts.placeholder) + '"' : "") +
        ' value="' + esc(value == null ? "" : value) + '"' + (opts.required ? " required" : "") + ">";
    }
    return '<label class="' + (opts.wide ? "wide" : "") + '">' + label + input +
      (opts.hint ? '<span class="ad-fhint">' + opts.hint + "</span>" : "") + "</label>";
  }

  function openEditor(p) {
    var isNew = !p;
    var v = p ? JSON.parse(JSON.stringify(p)) : {
      id: "", name: "", category: (D.categories[0] || {}).id || "", group: "", value: "",
      valueMin: "", valueMax: "",
      unit: "", badge: "market", badgeDetail: "", basis: "", sourceName: "", sourceUrl: "",
      sourceDate: today().slice(0, 7), effectiveDate: "", checkedAt: today(),
      geography: "", reference: "", note: "", sort: D.prices.length
    };
    /* سلعة جديدة بتفتح على «رقم واحد ثابت» — لأن اللي بيضيف سعر عادةً معاه الرقم،
       و«بانتظار السعر» بقت اختيار صريح. ده كمان بيخلي خانة نوع السعر (رسمي/تموين/سوقي)
       ظاهرة من أول لحظة بدل ما تكون مخفية. */
    v.valueType = (v.valueMin != null && v.valueMin !== "" && v.valueMax != null && v.valueMax !== "")
      ? "range"
      : (v.value == null || v.value === "" ? (isNew ? "single" : "pending") : "single");

    var catOpts = D.categories.map(function (c) {
      return '<option value="' + esc(c.id) + '"' + (v.category === c.id ? " selected" : "") + ">" + esc(c.name) + "</option>";
    }).join("");

    var box = document.createElement("div");
    box.className = "ad-modal";
    box.id = "ad-modal";
    box.innerHTML =
      '<div class="ad-modal-in" role="dialog" aria-modal="true" aria-labelledby="ad-modal-title">' +
      '<div class="ad-modal-head"><h2 id="ad-modal-title">' + (isNew ? "إضافة سلعة جديدة" : "تعديل «" + esc(v.name) + "»") + "</h2>" +
      '<button class="ad-x" type="button" id="ad-close" aria-label="إغلاق">✕</button></div>' +

      '<form id="ad-form" class="ad-form ad-form-grid" novalidate>' +
      field("اسم السلعة", "name", v.name, { required: true, placeholder: "مثال: أسمنت بورتلاندي" }) +
      field("القسم", "category", v.category, { type: "select", options: catOpts }) +
      field("الوصف القصير", "group", v.group, { placeholder: "مثال: الوقود / أسمنت / دواجن" }) +
      field("الوحدة", "unit", v.unit, { required: true, placeholder: "جنيه/لتر، جنيه/طن، جنيه/كجم" }) +
      field("شكل السعر", "valueType", v.valueType, {
        type: "select",
        options: '<option value="single"' + (v.valueType === "single" ? " selected" : "") + ">رقم واحد ثابت</option>" +
          '<option value="range"' + (v.valueType === "range" ? " selected" : "") + ">نطاق من – إلى</option>" +
          '<option value="pending"' + (v.valueType === "pending" ? " selected" : "") + ">بدون سعر لسه (بانتظار السعر)</option>"
      }) +
      field("القيمة", "value", v.value, { type: "number", step: "0.01", dir: "ltr" }) +
      field("الحد الأدنى", "valueMin", v.valueMin, { type: "number", step: "0.01", dir: "ltr" }) +
      field("الحد الأعلى", "valueMax", v.valueMax, { type: "number", step: "0.01", dir: "ltr" }) +
      field("نوع السعر", "badge", v.badge, {
        type: "select",
        options: '<option value="market"' + (v.badge === "market" ? " selected" : "") + ">متوسط سوقي (بمصدر)</option>" +
          '<option value="official"' + (v.badge === "official" ? " selected" : "") + ">رسمي (بقرار أو نشرة)</option>" +
          '<option value="tamween"' + (v.badge === "tamween" ? " selected" : "") + ">تموين (سعر مدعّم على البطاقة)</option>" +
          '<option value="editorial"' + (v.badge === "editorial" ? " selected" : "") + ">نطاق سوقي تحريري (بدون مصدر خارجي)</option>"
      }) +
      field("أساس السعر", "basis", v.basis || "", {
        type: "select",
        options: '<option value=""' + (!v.basis ? " selected" : "") + ">مش محدد</option>" +
          '<option value="أرض المصنع"' + (v.basis === "أرض المصنع" ? " selected" : "") + ">أرض المصنع (سعر المنتج، غالبًا من غير نقل)</option>" +
          '<option value="جملة شامل النقل"' + (v.basis === "جملة شامل النقل" ? " selected" : "") + ">جملة شامل النقل (كميات كبيرة، النقل داخل السعر)</option>" +
          '<option value="سعر متداول"' + (v.basis === "سعر متداول" ? " selected" : "") + ">سعر متداول في السوق</option>" +
          '<option value="للمستهلك"' + (v.basis === "للمستهلك" ? " selected" : "") + ">للمستهلك (سعر الرف)</option>",
        hint: "اختارها من كلام المصدر نفسه — دي اللي بتظهر جنب شارة رسمي/سوقي"
      }) +
      field("اسم المصدر", "sourceName", v.sourceName, { required: true, placeholder: "مثال: وزارة الإسكان — نشرة مواد البناء" }) +
      field("رابط المصدر", "sourceUrl", v.sourceUrl, { dir: "ltr", placeholder: "https://…" }) +
      field("تاريخ المصدر", "sourceDate", v.sourceDate, { placeholder: "2026-10", dir: "ltr" }) +
      field("تاريخ سريان السعر", "effectiveDate", v.effectiveDate, { placeholder: "اختياري: 2026-12-09", dir: "ltr" }) +
      field("تاريخ التحقق", "checkedAt", v.checkedAt, { placeholder: "2026-12-12", dir: "ltr" }) +
      field("النطاق الجغرافي", "geography", v.geography, { placeholder: "مصر / القاهرة الكبرى / وطني" }) +
      field("مرجع القرار أو النشرة", "reference", v.reference, {
        wide: true,
        placeholder: "قرار وزاري 3945 لسنة 2026 / النشرة الدورية عدد 16",
        hint: "إجباري لأي سعر رسمي — من غيره مش هيتحفظ"
      }) +
      field("تفصيل النوع", "badgeDetail", v.badgeDetail, { wide: true, placeholder: "مثال: صادر بقرار منشور في الوقائع المصرية" }) +
      field("ملاحظة", "note", v.note, { type: "textarea", wide: true, placeholder: "أي تفصيل يهم القارئ (استرشادي، غير شامل النقل…)" }) +

      '<div class="ad-errs" id="ad-errs" hidden></div>' +
      '<div class="ad-actions wide">' +
      '<button class="btn btn-primary" type="submit" id="ad-save">حفظ ونشر</button>' +
      '<button class="btn" type="button" id="ad-cancel">إلغاء</button>' +
      '<span class="ad-fhint" id="ad-livehint"></span>' +
      "</div></form></div>";

    document.body.appendChild(box);
    document.body.classList.add("ad-noscroll");

    var form = $("#ad-form", box);
    var errs = $("#ad-errs", box);

    function syncOfficialHint() {
      if (form.valueType.value === "pending") {
        $("#f-reference", box).closest("label").classList.remove("ad-req");
        $("#f-sourceUrl", box).closest("label").classList.remove("ad-req");
        $("#f-sourceName", box).closest("label").classList.remove("ad-req");
        $("#f-sourceDate", box).closest("label").classList.remove("ad-req");
        $("#ad-livehint", box).textContent = "من غير سعر: هيتسجل «بانتظار السعر» على الموقع، ومش هيتحسب ضمن الأسعار لحد ما تحط الرقم";
        return;
      }
      var isTam = form.badge.value === "tamween";
      var isOff = form.badge.value === "official" || isTam;
      var isEd = form.badge.value === "editorial";
      $("#f-reference", box).closest("label").classList.toggle("ad-req", isOff);
      $("#f-sourceUrl", box).closest("label").classList.toggle("ad-req", isOff);
      $("#f-sourceName", box).closest("label").classList.toggle("ad-req", isOff && !isEd);
      $("#f-sourceDate", box).closest("label").classList.toggle("ad-req", isOff);
      $("#ad-livehint", box).textContent = isOff
        ? (isTam
          ? "سعر تموين مدعّم على البطاقة: لازم مرجع القرار أو النشرة ورابط المصدر قبل الحفظ"
          : "سعر رسمي: لازم مرجع القرار أو النشرة ورابط المصدر قبل الحفظ")
        : isEd
          ? "نطاق تحريري: بدون مصدر خارجي، وبيتسجل بتاريخ الإدخال — مش بيتقدم على إنه رقم موثق"
          : "متوسط سوقي: بيتحفظ عادي، بس لازم مصدره وتاريخه";
    }

    function syncValueType() {
      var rng = form.valueType.value === "range";
      var pend = form.valueType.value === "pending";
      $("#f-value", box).closest("label").hidden = rng || pend;
      $("#f-valueMin", box).closest("label").hidden = !rng;
      $("#f-valueMax", box).closest("label").hidden = !rng;
      $("#f-badge", box).closest("label").hidden = pend;
      syncOfficialHint();
    }
    syncValueType();
    form.badge.addEventListener("change", syncOfficialHint);
    form.valueType.addEventListener("change", syncValueType);

    function close() {
      box.remove();
      document.body.classList.remove("ad-noscroll");
      ui.editing = null;
    }
    $("#ad-close", box).addEventListener("click", close);
    $("#ad-cancel", box).addEventListener("click", close);
    box.addEventListener("click", function (e) { if (e.target === box) close(); });
    document.addEventListener("keydown", function escClose(e) {
      if (e.key === "Escape") { close(); document.removeEventListener("keydown", escClose); }
    });

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var isRangeVal = form.valueType.value === "range";
      var isPendingVal = form.valueType.value === "pending";
      var f = {
        id: v.id || ("x-" + Date.now().toString(36)),
        name: form.name.value.trim(),
        category: form.category.value,
        group: form.group.value.trim(),
        value: (isPendingVal || isRangeVal) ? null : form.value.value,
        valueMin: isRangeVal ? form.valueMin.value : null,
        valueMax: isRangeVal ? form.valueMax.value : null,
        unit: form.unit.value.trim(),
        badge: form.badge.value,
        badgeDetail: form.badgeDetail.value.trim(),
        basis: form.basis ? form.basis.value : (p && p.basis) || "",
        sourceName: form.sourceName.value.trim(),
        sourceUrl: form.sourceUrl.value.trim(),
        sourceDate: form.sourceDate.value.trim(),
        effectiveDate: form.effectiveDate.value.trim(),
        checkedAt: form.checkedAt.value.trim(),
        geography: form.geography.value.trim(),
        reference: form.reference.value.trim(),
        note: form.note.value.trim(),
        sort: v.sort == null ? D.prices.length : v.sort,
        isNew: isNew
      };
      if (isPendingVal) {
        f.badge = "pending";
        f.reference = "";
      }
      if (f.badge === "editorial") {
        f.sourceName = "بدون مصدر خارجي";
        f.sourceUrl = "";
        f.sourceDate = "";
        f.reference = "";
      }
      var bad = validate(f);
      if (bad.length) {
        errs.hidden = false;
        errs.innerHTML = bad.map(function (m) { return "<span>• " + esc(m) + "</span>"; }).join("");
        errs.scrollIntoView({ block: "nearest" });
        return;
      }
      var btn = $("#ad-save", box);
      btn.disabled = true;
      btn.textContent = "بيحفظ…";
      S.savePrice(f).then(function (saved) {
        if (isNew) D.prices.push(saved);
        else D.prices = D.prices.map(function (x) { return x.id === saved.id ? saved : x; });
        close();
        viewDash();
        msg(isNew ? "السلعة اتضافت وظهرت على الموقع" : "التعديل اتحفظ وانتشر على الموقع");
      }, function (err) {
        btn.disabled = false;
        btn.textContent = "حفظ ونشر";
        errs.hidden = false;
        errs.innerHTML = "<span>• " + esc(err.message || "مش قادر أحفظ") + "</span>";
      });
    });
  }

  function validate(f) {
    var bad = [];
    if (!f.name) bad.push("اكتب اسم السلعة");
    if (!f.category) bad.push("اختار القسم");
    var isPending = f.badge === "pending";
    var rng = f.valueMin != null && f.valueMax != null;
    if (isPending) {
      if (f.value != null && f.value !== "") bad.push("سيب خانة السعر فاضية لو هيتسجل بانتظار السعر");
    } else if (rng) {
      if (!(Number(f.valueMin) > 0)) bad.push("الحد الأدنى لازم يكون رقم أكبر من صفر");
      if (!(Number(f.valueMax) > 0)) bad.push("الحد الأعلى لازم يكون رقم أكبر من صفر");
      if (Number(f.valueMax) < Number(f.valueMin)) bad.push("الحد الأعلى لازم يكون أكبر من أو يساوي الحد الأدنى");
    } else if (!(Number(f.value) > 0)) {
      bad.push("القيمة لازم تكون رقم أكبر من صفر");
    }
    if (!f.unit) bad.push("اكتب الوحدة (جنيه/لتر، جنيه/طن…)");
    if (f.badge !== "editorial" && !isPending) {
      if (!f.sourceName) bad.push("اكتب اسم المصدر");
      if (!/^\d{4}-\d{2}(-\d{2})?$/.test(f.sourceDate)) bad.push("تاريخ المصدر لازم يكون 2026-10 أو 2026-10-12");
    }
    if (!/^\d{4}-\d{2}(-\d{2})?$/.test(f.checkedAt)) bad.push("تاريخ التحقق أو الإدخال لازم يكون 2026-12-12");
    if (!f.geography) bad.push("اكتب النطاق الجغرافي");
    if (f.badge === "official" || f.badge === "tamween") {
      var lbl = f.badge === "tamween" ? "سعر التموين" : "السعر الرسمي";
      if (f.reference.length < 4) bad.push(lbl + " مينفعش يتحفظ من غير مرجع القرار أو النشرة");
      if (!/^https?:\/\/.+/.test(f.sourceUrl)) bad.push(lbl + " لازم يكون معاه رابط المصدر الرسمي");
    }
    return bad;
  }

  /* ---------- تبويب المشرفين ----------
     الإضافة والإزالة بيتموا في قاعدة البيانات عن طريق دوال محمية (admin_list/admin_add/admin_remove)،
     والدوال نفسها بترفض أي حد مش مشرف. الإيميلات بتترسم من نتيجة الدالة بس — مش من أي ملف. */

  function adminErrText(e) {
    var c = (e && e.code) || "";
    if (c === "no_account") return "مفيش حساب على الموقع بالإيميل ده. لازم صاحبه يعمل حساب الأول من صفحة تسجيل الدخول، وبعدها ضيفه هنا.";
    if (c === "already_admin") return "الإيميل ده مشرف أصلًا.";
    if (c === "last_admin") return "مينفعش تشيل آخر مشرف — لازم يفضل مشرف واحد على الأقل.";
    if (c === "not_found") return "المشرف ده مش موجود في القائمة، حدّثها وجرب تاني.";
    if (e && e.status === 401) return "انتهت الجلسة، سجل الدخول تاني.";
    if (e && e.offline) return "مش قادر أوصل لقاعدة البيانات. جرب تاني بعد شوية.";
    return (e && e.message) || "مش قادر أكمّل الطلب دلوقتي.";
  }

  function adminsTab() {
    return '<div class="ad-card">' +
      "<h2>إضافة مشرف</h2>" +
      '<p class="muted">اكتب إيميل حساب موجود على الموقع. المشرف بيشوف لوحة التحكم كلها، وبيقدر يضيف ويشيل مشرفين.</p>' +
      '<form id="ad-admin-form" class="ad-inline">' +
      '<input id="ad-admin-email" type="email" dir="ltr" autocomplete="off" placeholder="name@example.com" aria-label="إيميل المشرف الجديد" required>' +
      '<button class="btn btn-primary" type="submit" id="ad-admin-add">إضافة</button>' +
      "</form>" +
      '<p class="ad-imsg" id="ad-admin-msg" role="status" aria-live="polite" hidden></p>' +
      "</div>" +
      '<div class="ad-card">' +
      "<h2>المشرفون</h2>" +
      '<p class="muted">الإيميلات وتاريخ الإضافة جايين من قاعدة البيانات عن طريق دالة المشرفين.</p>' +
      '<div class="table-card" id="ad-admins"><p class="muted" style="padding:14px">بتحميل القائمة…</p></div>' +
      "</div>";
  }

  function adminRowHtml(a) {
    var uid = a.uid || a.id || "";
    var email = a.email || "";
    return "<tr data-uid=\"" + esc(uid) + "\">" +
      '<td class="ad-admin-mail" dir="ltr">' + esc(email) + "</td>" +
      "<td>" + esc(fmtDate(String(a.added_at || a.created_at || "").slice(0, 10))) + "</td>" +
      '<td class="ad-acts"><button class="btn btn-sm" type="button" data-act="rm">إزالة</button></td>' +
      "</tr>";
  }

  function wireAdmins() {
    var host = document.getElementById("ad-admins");
    var msgEl = document.getElementById("ad-admin-msg");
    var form = document.getElementById("ad-admin-form");
    if (!host || !form) return;

    function say(t, kind) {
      if (!msgEl) return;
      msgEl.hidden = false;
      msgEl.className = "ad-imsg" + (kind === "err" ? " err" : "");
      msgEl.textContent = t;
    }

    function load() {
      S.adminList().then(function (rows) {
        if (!rows.length) {
          host.innerHTML = '<p class="muted" style="padding:14px">مفيش مشرفين مسجلين.</p>';
          return;
        }
        host.innerHTML = '<table class="ad-table"><thead><tr><th>الإيميل</th><th>تاريخ الإضافة</th><th></th></tr></thead><tbody>' +
          rows.map(adminRowHtml).join("") + "</tbody></table>";
        bindRows();
      }, function (e) {
        host.innerHTML = '<p class="ad-err" style="padding:14px">' + esc(adminErrText(e)) + "</p>";
      });
    }

    function bindRows() {
      $$("#ad-admins [data-act=\"rm\"]").forEach(function (b) {
        b.addEventListener("click", function () {
          var tr = b.closest("tr");
          var uid = tr.getAttribute("data-uid");
          var mail = (tr.querySelector(".ad-admin-mail") || {}).textContent || "";
          if (b.getAttribute("data-confirm") !== "1") {
            b.setAttribute("data-confirm", "1");
            b.textContent = "تأكيد الإزالة";
            say("هتشيل «" + mail + "» من المشرفين. اضغط «تأكيد الإزالة» تاني.");
            return;
          }
          b.disabled = true;
          b.textContent = "بيشيل…";
          S.adminRemove(uid).then(function () {
            var mine = (S.session() || {}).uid;
            if (uid && mine && uid === mine) {
              /* شال نفسه: الصلاحية اتسحبت فورًا، فمش معقول يفضل واقف في اللوحة */
              say("شلت نفسك من المشرفين — الصلاحية اتسحبت، وهتخرج من اللوحة دلوقتي.");
              S.refreshAdmin().then(function () {
                setTimeout(function () {
                  if (location.hash === "#/admin") location.hash = "#/account";
                }, 900);
              }, function () {});
              return;
            }
            say("اتشال «" + mail + "» من المشرفين.");
            load();
          }, function (e) {
            b.disabled = false;
            b.textContent = "إزالة";
            b.removeAttribute("data-confirm");
            say(adminErrText(e), "err");
          });
        });
      });
    }

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var input = document.getElementById("ad-admin-email");
      var btn = document.getElementById("ad-admin-add");
      var email = (input.value || "").trim();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { say("اكتب إيميل صحيح.", "err"); return; }
      btn.disabled = true;
      btn.textContent = "بيضيف…";
      S.adminAdd(email).then(function (row) {
        input.value = "";
        say("اتضاف «" + ((row && row.email) || email) + "» كمشرف. هيلاقي «الإدارة» في القائمة أول ما يدخل.");
        btn.disabled = false;
        btn.textContent = "إضافة";
        load();
      }, function (err) {
        say(adminErrText(err), "err");
        btn.disabled = false;
        btn.textContent = "إضافة";
      });
    });

    load();
  }

  /* ---------- تبويب اخبار ومقالات ---------- */

  function artKindLabel(k) { return k === "article" ? "مقال" : "خبر"; }

  function artDate(iso) {
    if (!iso) return "";
    var d = new Date(iso);
    if (!d.getTime()) return "";
    return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2);
  }

  function newSlug(title) {
    var base = String(title || "").trim().toLowerCase()
      .replace(/[^a-z0-9\s-]/g, "").replace(/\s+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
    return (base || "item") + "-" + Date.now().toString(36);
  }

  function articlesTab() {
    var list = D.articles || [];
    var rows = list.map(function (a) {
      return '<tr data-id="' + esc(a.id || "") + '">' +
        '<td class="ad-nm"><b>' + esc(a.title) + '</b><span class="muted" dir="ltr">/news/' + esc(a.slug) + "</span></td>" +
        "<td>" + artKindLabel(a.kind) + "</td>" +
        "<td>" + (a.status === "published"
          ? '<span class="badge badge-official">منشور</span>'
          : '<span class="badge badge-pending">مسودة</span>') + "</td>" +
        "<td>" + esc(artDate(a.published_at)) + "</td>" +
        '<td class="ad-acts">' +
        '<button class="btn btn-sm" type="button" data-act="edit">تعديل</button>' +
        '<button class="btn btn-sm" type="button" data-act="toggle">' + (a.status === "published" ? "إلغاء النشر" : "نشر") + "</button>" +
        '<button class="btn btn-sm btn-danger" type="button" data-act="del">حذف</button>' +
        "</td></tr>";
    }).join("");

    return '<div class="ad-bar">' +
      '<button class="btn btn-primary" id="ad-art-new" type="button">+ إضافة خبر أو مقال</button>' +
      '<a class="btn" href="/news" target="_blank" rel="noopener">القسم على الموقع ↗</a>' +
      "</div>" +
      '<div class="table-card"><table class="ad-table"><thead><tr>' +
      "<th>العنوان</th><th>النوع</th><th>الحالة</th><th>التاريخ</th><th></th>" +
      "</tr></thead><tbody>" +
      (rows || '<tr><td colspan="5"><div class="empty"><strong>مفيش أخبار ولا مقالات</strong>اضغط «إضافة خبر أو مقال» واكتب أول واحد.</div></td></tr>') +
      "</tbody></table></div>" +
      '<p class="ad-hint">' + list.length + " عنصر. اللي تنشره بيظهر على الموقع فورًا في قسم «اخبار ومقالات».";
  }

  function artForm(a) {
    var v = a || { kind: "news", status: "draft", tags: [] };
    return '<div class="card ad-card ad-art-editor" id="ad-art-editor">' +
      '<div class="ad-modal-head"><h2>' + (a && a.id ? "تعديل: " + esc(a.title) : "خبر أو مقال جديد") + "</h2>" +
      '<button class="btn btn-sm" type="button" id="ad-art-cancel">إلغاء</button></div>' +
      '<form id="ad-art-form" class="ad-form" novalidate>' +
      '<input type="hidden" name="id" value="' + esc(v.id || "") + '">' +
      '<label class="wide">العنوان<input name="title" required value="' + esc(v.title || "") + '" placeholder="مثال: سعر البنزين 92 من 10 ديسمبر"></label>' +
      '<label class="wide">الرابط (slug)<input name="slug" dir="ltr" value="' + esc(v.slug || "") + '" placeholder="petrol-92-december"></label>' +
      '<label class="wide">الملخص<textarea name="summary" rows="2" maxlength="220">' + esc(v.summary || "") + "</textarea></label>" +
      '<label class="wide">النص<textarea name="body" rows="10" placeholder="اكتب الخبر أو المقال… سطرين فاضيين بين كل فقرة.">' + esc(v.body || "") + "</textarea></label>" +
      '<label>النوع<select name="kind"><option value="news"' + (v.kind === "news" ? " selected" : "") + '>خبر</option>' +
      '<option value="article"' + (v.kind === "article" ? " selected" : "") + '>مقال</option></select></label>' +
      '<label>الحالة<select name="status"><option value="draft"' + (v.status !== "published" ? " selected" : "") + '>مسودة</option>' +
      '<option value="published"' + (v.status === "published" ? " selected" : "") + '>منشور</option></select></label>' +
      '<label>الوسوم (بفاصلة)<input name="tags" value="' + esc((v.tags || []).join(", ")) + '" placeholder="وقود, غذاء"></label>' +
      '<label>اسم المصدر<input name="source_name" value="' + esc(v.source_name || "") + '" placeholder="مثال: وزارة التموين"></label>' +
      '<label class="wide">رابط المصدر<input name="source_url" dir="ltr" value="' + esc(v.source_url || "") + '" placeholder="https://…"></label>' +
      '<label class="wide">صورة (اختياري)<input name="image_url" dir="ltr" value="' + esc(v.image_url || "") + '" placeholder="https://… — لو فاضي بنولّد صورة من العنوان"></label>' +
      '<p class="ad-errs" id="ad-art-err" hidden></p>' +
      '<div class="ad-actions wide"><button class="btn btn-primary" type="submit" id="ad-art-save">حفظ</button>' +
      '<button class="btn" type="button" id="ad-art-cancel2">إلغاء</button></div>' +
      "</form></div>";
  }

  function wireArticles() {
    var newBtn = $("#ad-art-new");
    if (newBtn) newBtn.addEventListener("click", function () {
      var host2 = document.getElementById("ad-body");
      var box = document.createElement("div");
      box.innerHTML = artForm(null);
      host2.insertBefore(box.firstChild, host2.firstChild);
      wireArtForm();
      var t = document.querySelector('#ad-art-form input[name="title"]');
      if (t) t.focus();
    });

    $$(".ad-table tbody tr").forEach(function (tr) {
      var id = tr.getAttribute("data-id");
      var item = (D.articles || []).filter(function (x) { return x.id === id; })[0];
      tr.addEventListener("click", function (e) {
        var b = e.target.closest("button");
        if (!b) return;
        var act = b.getAttribute("data-act");
        if (act === "edit") {
          var host2 = document.getElementById("ad-body");
          var box = document.createElement("div");
          box.innerHTML = artForm(item);
          host2.insertBefore(box.firstChild, host2.firstChild);
          wireArtForm();
        } else if (act === "toggle") {
          b.disabled = true;
          var next = item.status === "published" ? "draft" : "published";
          S.saveArticle(Object.assign({}, item, {
            status: next,
            published_at: next === "published" ? new Date().toISOString() : item.published_at
          })).then(reloadArticles, function (er) { b.disabled = false; msg(er.message || "مش قادر أحفظ", "err"); });
        } else if (act === "del") {
          if (!window.confirm("تحذف «" + item.title + "» نهائي؟")) return;
          b.disabled = true;
          S.deleteArticle(id).then(reloadArticles, function (er) { b.disabled = false; msg(er.message || "مش قادر أحذف", "err"); });
        }
      });
    });
  }

  function reloadArticles() {
    return S.loadAdminArticles().then(function (rows) {
      D.articles = rows;
      viewDash();
      msg("اتحفظ");
    }, function (er) { msg(er.message || "مش قادر أحدّث القائمة", "err"); });
  }

  function wireArtForm() {
    var form = document.getElementById("ad-art-form");
    if (!form) return;
    var cancel = function () {
      var ed = document.getElementById("ad-art-editor");
      if (ed) ed.remove();
    };
    var c1 = document.getElementById("ad-art-cancel"), c2 = document.getElementById("ad-art-cancel2");
    if (c1) c1.addEventListener("click", cancel);
    if (c2) c2.addEventListener("click", cancel);

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var err = document.getElementById("ad-art-err");
      var btn = document.getElementById("ad-art-save");
      var title = form.title.value.trim();
      if (title.length < 5) { err.hidden = false; err.textContent = "العنوان لازم ٥ حروف على الأقل"; return; }
      var slug = form.slug.value.trim() || newSlug(title);
      var tags = form.tags.value.split(",").map(function (t) { return t.trim(); }).filter(Boolean);
      var row = {
        id: form.id.value || null,
        title: title,
        slug: slug,
        summary: form.summary.value.trim(),
        body: form.body.value.trim(),
        kind: form.kind.value,
        status: form.status.value,
        tags: tags,
        source_name: form.source_name.value.trim(),
        source_url: form.source_url.value.trim(),
        image_url: form.image_url.value.trim() || null
      };
      if (row.status === "published") row.published_at = new Date().toISOString();
      err.hidden = true;
      btn.disabled = true;
      btn.textContent = "بيحفظ…";
      S.saveArticle(row).then(reloadArticles, function (er) {
        btn.disabled = false;
        btn.textContent = "حفظ";
        err.hidden = false;
        err.textContent = er.message || "مش قادر أحفظ";
      });
    });
  }

  /* ---------- تبويب الإشعارات ---------- */

  function noticesTab() {
    var list = D.notices.map(function (n) {
      return '<li class="ad-notice' + (n.active ? "" : " off") + '" data-id="' + esc(n.id) + '">' +
        '<div class="ad-notice-main"><p>' + esc(n.body) + "</p>" +
        '<span class="muted">' + esc(fmtDate(String(n.createdAt || "").slice(0, 10))) +
        " · " + (n.active ? "ظاهر على الموقع" : "موقوف") + "</span></div>" +
        '<div class="ad-acts">' +
        '<button class="btn btn-sm" type="button" data-act="toggle">' + (n.active ? "إيقاف" : "تشغيل") + "</button>" +
        '<button class="btn btn-sm btn-danger" type="button" data-act="del">حذف</button>' +
        "</div></li>";
    }).join("");

    return '<div class="card ad-card">' +
      "<h2>إشعار جديد</h2>" +
      '<p class="muted">اللي تكتبه هنا بيظهر كشريط متحرك فوق كل صفحات الموقع، ومكتوب معاه تاريخ كتابته، والقارئ يقدر يقفله.</p>' +
      '<textarea id="ad-notice" rows="3" maxlength="280" placeholder="مثال: أسعار البنزين اتغيرت النهاردة — راجع صفحة الوقود قبل أي تعامل."></textarea>' +
      '<div class="ad-bar ad-bar-end"><span class="muted" id="ad-ncount">0 / 280</span>' +
      '<button class="btn btn-primary" id="ad-publish" type="button">نشر الإشعار</button></div>' +
      "</div>" +

      '<div class="card ad-card"><h2>الإشعارات (' + D.notices.length + ")</h2>" +
      (D.notices.length ? '<ul class="ad-notices">' + list + "</ul>"
        : '<p class="muted">مفيش إشعارات منشورة لحد الآن.</p>') + "</div>";
  }

  function wireNotices() {
    var ta = $("#ad-notice");
    var cnt = $("#ad-ncount");
    ta.addEventListener("input", function () {
      cnt.textContent = ta.value.length + " / 280";
      setDirty(ta.value.trim().length > 0);
    });
    $("#ad-publish").addEventListener("click", function () {
      var body = ta.value.trim();
      if (body.length < 3) { msg("اكتب نص الإشعار الأول", "err"); ta.focus(); return; }
      var btn = $("#ad-publish");
      btn.disabled = true;
      S.createNotice(body).then(function (n) {
        D.notices.unshift(n);
        viewDash();
        msg("الإشعار اتنشر وظهر على الموقع");
      }, function (e) {
        btn.disabled = false;
        msg(e.message || "مش قادر أنشر الإشعار", "err");
      });
    });

    var nbody = $("#ad-body");
    if (nbody && nbody.getAttribute("data-wired-notices") !== "1") {
    nbody.setAttribute("data-wired-notices", "1");
    nbody.addEventListener("click", function (e) {
      if (ui.tab !== "notices") return;
      var btn = e.target.closest("button[data-act]");
      if (!btn) return;
      var li = btn.closest("li[data-id]");
      if (!li) return;
      var id = li.getAttribute("data-id");
      var n = D.notices.filter(function (x) { return x.id === id; })[0];
      if (!n) return;
      var act = btn.getAttribute("data-act");
      if (act === "toggle") {
        S.setNoticeActive(id, !n.active).then(function () {
          n.active = !n.active;
          viewDash();
          msg(n.active ? "الإشعار رجع ظاهر" : "الإشعار اتوقف");
        }, function (er) { msg(er.message || "مش قادر أعدّل", "err"); });
      } else {
        if (!window.confirm("تحذف الإشعار ده؟")) return;
        S.deleteNotice(id).then(function () {
          D.notices = D.notices.filter(function (x) { return x.id !== id; });
          viewDash();
          msg("الإشعار اتحذف");
        }, function (er) { msg(er.message || "مش قادر أحذف", "err"); });
      }
    });
    }
  }

  /* ---------- تبويب الأقسام ---------- */

  function catsTab() {
    var rows = D.categories.map(function (c) {
      var n = D.prices.filter(function (p) { return p.category === c.id; }).length;
      return '<tr data-id="' + esc(c.id) + '">' +
        '<td class="ad-nm"><b>' + esc(c.name) + '</b><span class="muted">' + esc(c.id) + "</span></td>" +
        "<td>" + n + " سعر</td>" +
        '<td class="ad-acts">' +
        '<button class="btn btn-sm" type="button" data-act="ren">تعديل الاسم</button>' +
        '<button class="btn btn-sm btn-danger" type="button" data-act="del"' + (n ? " disabled title=\"شيل أسعار القسم الأول\"" : "") + ">حذف</button>" +
        "</td></tr>";
    }).join("");

    return '<div class="card ad-card"><h2>إضافة قسم</h2>' +
      '<form id="ad-cat-form" class="ad-bar">' +
      '<input name="name" placeholder="اسم القسم، مثال: الذهب والمجوهرات" required>' +
      '<input name="id" placeholder="المعرّف بالحروف اللاتينية: gold" dir="ltr" pattern="[a-z0-9\\-]+" required>' +
      '<button class="btn btn-primary" type="submit">إضافة القسم</button></form>' +
      '<p class="ad-hint">المعرّف بيستخدم في روابط الأسعار، فخليه حروف لاتينية صغيرة بدون مسافات.</p></div>' +

      '<div class="table-card"><table class="ad-table"><thead><tr><th>القسم</th><th>عدد الأسعار</th><th></th></tr></thead>' +
      "<tbody>" + (rows || '<tr><td colspan="3"><div class="empty">مفيش أقسام</div></td></tr>') + "</tbody></table></div>";
  }

  function wireCats() {
    var catForm = $("#ad-cat-form");
    catForm.addEventListener("input", function () {
      setDirty(catForm.name.value.trim().length > 0 || catForm.id.value.trim().length > 0);
    });
    catForm.addEventListener("submit", function (e) {
      e.preventDefault();
      var f = e.target;
      var id = f.id.value.trim().toLowerCase();
      var name = f.name.value.trim();
      if (!name || !id) return;
      if (D.categories.some(function (c) { return c.id === id; })) { msg("المعرّف ده مستخدم بالفعل", "err"); return; }
      S.saveCategory({ id: id, name: name, sort: D.categories.length, isNew: true }).then(function (c) {
        D.categories.push(c);
        viewDash();
        msg("القسم اتضاف");
      }, function (er) { msg(er.message || "مش قادر أضيف القسم", "err"); });
    });

    var cbody = $("#ad-body");
    if (cbody && cbody.getAttribute("data-wired-cats") !== "1") {
    cbody.setAttribute("data-wired-cats", "1");
    cbody.addEventListener("click", function (e) {
      if (ui.tab !== "cats") return;
      var btn = e.target.closest("button[data-act]");
      if (!btn) return;
      var tr = btn.closest("tr");
      if (!tr) return;
      var id = tr.getAttribute("data-id");
      var c = D.categories.filter(function (x) { return x.id === id; })[0];
      if (!c) return;
      if (btn.getAttribute("data-act") === "ren") {
        var nn = window.prompt("اسم القسم الجديد:", c.name);
        if (!nn || !nn.trim()) return;
        S.saveCategory({ id: c.id, name: nn.trim(), sort: c.sort }).then(function (saved) {
          c.name = saved.name;
          viewDash();
          msg("اسم القسم اتعدل");
        }, function (er) { msg(er.message || "مش قادر أعدل", "err"); });
      } else {
        if (!window.confirm("تحذف قسم «" + c.name + "»؟")) return;
        S.deleteCategory(c.id).then(function () {
          D.categories = D.categories.filter(function (x) { return x.id !== c.id; });
          viewDash();
          msg("القسم اتحذف");
        }, function (er) { msg(er.message || "مش قادر أحذف القسم", "err"); });
      }
    });
    }
  }

  /* ---------- تبويب الإعدادات ---------- */

  function settingsTab() {
    var c = S.config();
    var ses = S.session() || {};
    return '<div class="card ad-card"><h2>قاعدة البيانات</h2>' +
      '<p class="muted">الموقع بيقرأ من هنا. لو المصدر وقع، الموقع بيرجع لملف <code>data/prices.json</code> المدمج ومابيظهرش صفحة فاضية.</p>' +
      '<form id="ad-cfg-form" class="ad-form">' +
      '<label>Project URL<input name="apiUrl" dir="ltr" value="' + esc(c.apiUrl) + '"></label>' +
      '<label>anon public key<input name="apiKey" dir="ltr" value="' + esc(c.apiKey) + '"></label>' +
      '<div class="ad-actions"><button class="btn btn-primary" type="submit">حفظ</button>' +
      '<button class="btn" type="button" id="ad-cfg-reset">مسح الإعداد من الجهاز</button></div>' +
      "</form></div>" +

      '<div class="card ad-card"><h2>الحساب</h2>' +
      '<p class="muted">مسجل دخول كـ <b>مسئول الموقع</b></p>' +
      '<div class="ad-actions"><button class="btn" type="button" id="ad-out2">خروج</button></div></div>' +

      '<div class="card ad-card"><h2>نسخة احتياطية</h2>' +
      '<p class="muted">تنزيل كل الأسعار الحالية في ملف <code>prices.json</code> بنفس شكل الملف المدمج في الموقع.</p>' +
      '<div class="ad-actions"><button class="btn" type="button" id="ad-export">تنزيل prices.json</button></div></div>';
  }

  function wireSettings() {
    var cfgForm = $("#ad-cfg-form");
    if (!cfgForm) {
      /* الإعداد محفوظ على الجهاز فالفورم مش معروض — مفيش حاجة تتوصل */
      var out2 = $("#ad-out2");
      if (out2) out2.addEventListener("click", function () { S.signOut(); repaintHeader(); render(host); });
      return;
    }
    cfgForm.addEventListener("submit", function (e) {
      e.preventDefault();
      try {
        S.setConfig(e.target.apiUrl.value, e.target.apiKey.value);
        msg("الإعداد اتحفظ على الجهاز");
        load();
      } catch (err) { msg(err.message, "err"); }
    });
    $("#ad-cfg-reset").addEventListener("click", function () {
      S.resetConfig();
      render(host);
    });
    $("#ad-out2").addEventListener("click", function () { S.signOut(); repaintHeader(); render(host); });
    $("#ad-export").addEventListener("click", function () {
      var payload = {
        meta: {
          version: "1.0.0",
          lastChecked: D.prices.map(function (p) { return p.checkedAt || ""; }).sort().pop() || today(),
          categories: D.categories
        },
        prices: D.prices.map(function (p) {
          var o = JSON.parse(JSON.stringify(p));
          delete o.isNew;
          return o;
        })
      };
      var blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "prices.json";
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
    });
  }

  /* ---------- نقطة الدخول ---------- */

  function render(container) {
    host = container;
    if (!window.__egyRepFocusHooked) {
      window.__egyRepFocusHooked = true;
      window.addEventListener("focus", reportsRefreshNow);
      document.addEventListener("visibilitychange", function () { if (!document.hidden) reportsRefreshNow(); });
    }
    document.body.classList.add("is-admin");
    /* البوابة (تسجيل الدخول / مش مصرح) بتترسم في app.js قبل ما نوصل هنا.
       ده حزام أمان إضافي لو حد نادى اللوحة مباشرة. */
    if (!S || !S.configured()) { viewSetup(); return; }
    if (!S.session() || !S.isAdmin()) {
      host.innerHTML = '<div class="card ad-card ad-error"><h1>مش مصرح</h1>' +
        '<p class="muted">الحساب ده مش حساب مسؤول.</p>' +
        '<div class="ad-actions"><a class="btn" href="#/prices">رجوع للأسعار</a></div></div>';
      return;
    }
    load();
  }

  return { render: render };
})();
