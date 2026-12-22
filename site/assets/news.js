/* اسعار مصر - Egy Prices — قسم «اخبار ومقالات»
   - قائمة أخبار ومقالات من جدول articles (Supabase)، مع فلترة بالنوع والوسم وتحميل المزيد.
   - صفحة مقال على مسار حقيقي: /news/<slug> (على Surge بيخدمها 200.html).
   - صورة الهيدر بتتولد على المتصفح كـ SVG من العنوان، ومحفوظة في الكاش بالمفتاح slug.
   مفيش أي بيانات شخصية هنا. */
window.EGY_NEWS = (function () {
  "use strict";

  var PAGE = 12;
  var S = { items: [], kind: "all", tag: "", offset: 0, hasMore: false, loading: false, loaded: false, error: null, tags: [] };
  var imgCache = {};
  var app = null;
  var pendingRestore = null;

  var KIND_LABEL = { news: "خبر", article: "مقال" };
  var MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function arNum(n) { return String(n).replace(/[0-9]/g, function (d) { return "٠١٢٣٤٥٦٧٨٩"[d]; }); }

  function pad2(n) { return (n < 10 ? "0" : "") + n; }

  /* التاريخ الكامل: 16 ديسمبر 2026 */
  function fullDate(iso) {
    var t = iso ? new Date(iso).getTime() : 0;
    if (!t) return "";
    var d = new Date(t);
    return d.getDate() + " " + MONTHS[d.getMonth()] + " " + d.getFullYear();
  }

  /* الساعة بنظام 12 ساعة: 8:25 ص / 9:05 م */
  function clockTime(iso) {
    var t = iso ? new Date(iso).getTime() : 0;
    if (!t) return "";
    var d = new Date(t);
    var h = d.getHours();
    var h12 = h % 12;
    if (h12 === 0) h12 = 12;
    return h12 + ":" + pad2(d.getMinutes()) + " " + (h < 12 ? "ص" : "م");
  }

  function dayStart(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); }

  /* القريب بالمصري: أقل من ساعة → دقايق · نفس اليوم → ساعات · امبارح · منذ يومين ·
     3–10 أيام → منذ X أيام · أقدم من 10 أيام → مفيش ليبل نسبي (بس التاريخ) */
  function relDate(iso) {
    var t = iso ? new Date(iso).getTime() : 0;
    if (!t) return "";
    var now = Date.now();
    var diff = now - t;
    if (diff < 0) diff = 0;
    var min = Math.floor(diff / 60000);
    if (min < 60) return min < 1 ? "الآن" : "منذ " + arNum(min) + " دقيقة";
    var days = Math.round((dayStart(new Date(now)) - dayStart(new Date(t))) / 86400000);
    if (days <= 0) return "منذ " + arNum(Math.floor(diff / 3600000)) + " ساعة";
    if (days === 1) return "امبارح";
    if (days === 2) return "منذ يومين";
    if (days <= 10) return "منذ " + arNum(days) + " أيام";
    return "";
  }

  /* اللي بيتعرض قبل الساعة: الليبل النسبي، ولو المادة أقدم من 10 أيام يبقى التاريخ */
  function whenLabel(iso) { return relDate(iso) || fullDate(iso); }

  /* سطر الوقت: الليبل النسبي · الساعة 12 · التاريخ الكامل (التاريخ بخط رفيع أصغر) */
  function whenHTML(iso) {
    var parts = [];
    var rel = relDate(iso);
    if (rel) parts.push('<span class="when-rel">' + esc(rel) + "</span>");
    var tm = clockTime(iso);
    if (tm) parts.push('<span class="when-time">' + esc(tm) + "</span>");
    var dt = fullDate(iso);
    if (dt) parts.push('<span class="when-date">' + esc(dt) + "</span>");
    return parts.join('<span class="when-sep"> · </span>');
  }

  function whenLine(iso) {
    var parts = [whenLabel(iso), clockTime(iso), fullDate(iso)].filter(Boolean);
    return parts.join(" · ");
  }

  /* ---------- صورة الهيدر: SVG متولّد من العنوان ---------- */

  function wrap(text, perLine, maxLines) {
    var words = String(text || "").split(/\s+/).filter(Boolean);
    var lines = [], cur = "";
    for (var i = 0; i < words.length; i++) {
      var w = words[i];
      if ((cur + " " + w).trim().length <= perLine) cur = (cur + " " + w).trim();
      else { if (cur) lines.push(cur); cur = w; }
      if (lines.length === maxLines) break;
    }
    if (cur && lines.length < maxLines) lines.push(cur);
    if (lines.length === maxLines && words.join(" ").length > lines.join(" ").length) {
      lines[maxLines - 1] = lines[maxLines - 1].replace(/\s+\S*$/, "") + " …";
    }
    return lines;
  }

  /* صورة الهيدر: غلاف مصمم (مفيش صور مسروقة) وفيه الموضوع بس،
     من غير العنوان — العنوان بيتكتب مرة واحدة كنص في الكارت عشان يتحكم في حجمه ويبان للقارئ */
  function headerImage(item) {
    var slug = item.slug || item.id || item.title;
    if (imgCache[slug]) return imgCache[slug];
    var tags = (item.tags || []).filter(Boolean);
    var topic = "";
    for (var ti = 0; ti < tags.length && ti < 3; ti++) {
      var nextTopic = topic ? topic + " · " + tags[ti] : tags[ti];
      if (nextTopic.length > 34) break;
      topic = nextTopic;
    }
    var svg =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630" width="1200" height="630">' +
      "<defs>" +
      '<linearGradient id="g" x1="0" y1="0" x2="1" y2="1">' +
      '<stop offset="0" stop-color="#0b1024"/><stop offset="0.55" stop-color="#1b1740"/><stop offset="1" stop-color="#3a2470"/>' +
      "</linearGradient>" +
      '<linearGradient id="a" x1="0" y1="0" x2="1" y2="0">' +
      '<stop offset="0" stop-color="#7c5cff"/><stop offset="1" stop-color="#a37bff"/>' +
      "</linearGradient>" +
      "</defs>" +
      '<rect width="1200" height="630" fill="url(#g)"/>' +
      '<g opacity="0.16" stroke="#a37bff" stroke-width="3" fill="none">' +
      '<path d="M64 470 L200 430 L330 452 L470 372 L610 400 L760 300 L900 336 L1040 236 L1136 262"/>' +
      "</g>" +
      '<rect x="1072" y="72" width="72" height="8" rx="4" fill="url(#a)"/>' +
      '<text x="1136" y="128" text-anchor="end" fill="#cfc6ff" font-family="Segoe UI, Noto Sans Arabic, Tahoma, sans-serif" font-size="30" font-weight="700">' +
      "اسعار مصر - Egy Prices</text>" +
      (topic
        ? '<text x="1136" y="250" text-anchor="end" fill="#ffffff" font-family="Segoe UI, Noto Sans Arabic, Tahoma, sans-serif" font-size="52" font-weight="800">' +
          esc(topic) + "</text>"
        : "");
    if (item.source_name) {
      svg += '<text x="1136" y="560" text-anchor="end" fill="#9f97c9" font-family="Segoe UI, Noto Sans Arabic, Tahoma, sans-serif" font-size="24">' +
        "المصدر: " + esc(item.source_name) + "</text>";
    }
    svg += "</svg>";
    var uri = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
    imgCache[slug] = uri;
    return uri;
  }

  function imageFor(item) {
    if (item.image_url && /^https?:\/\//i.test(item.image_url)) return item.image_url;
    return headerImage(item);
  }

  /* ---------- القائمة ---------- */

  /* محاولات متباعدة قبل ما نعلن فشل. النجاح في أي محاولة بيرسم القائمة فورًا. */
  var NEWS_DELAYS = [900, 2200, 5000];

  function fetchPage(reset) {
    if (S.loading) return;
    S.loading = true;
    S.error = null;
    var offset = reset ? 0 : S.offset;
    if (reset) { S.items = []; S.offset = 0; S.loaded = false; }
    if (S.kind !== "all") paintGrid();
    var store = window.EGY_STORE;
    if (!store || !store.configured || !store.configured()) {
      S.loading = false;
      S.error = "offline";
      S.items = [];
      paintGrid();
      return;
    }
    var attempt = 0;
    function go() {
      attempt++;
      return (store.articlesShared || store.loadArticles)({ kind: S.kind, tag: S.tag, limit: PAGE, offset: offset }).then(function (rows) {
        rows = rows || [];
        S.items = S.items.concat(rows);
        S.offset = offset + rows.length;
        S.hasMore = rows.length === PAGE;
        S.loading = false;
        S.loaded = true;
        rows.forEach(function (r) { (r.tags || []).forEach(function (t) { if (S.tags.indexOf(t) === -1) S.tags.push(t); }); });
        paintGrid();
      }, function (er) {
        /* الجدول لسه مش موجود (404) = مفيش محتوى، مش عطل */
        if (er && er.status === 404) {
          S.loading = false;
          S.loaded = true;
          S.error = null;
          paintGrid();
          return;
        }
        var again = attempt <= NEWS_DELAYS.length && !(store.retriable && !store.retriable(er));
        if (again) {
          var wait = NEWS_DELAYS[attempt - 1];
          return new Promise(function (res) { setTimeout(res, wait); }).then(go);
        }
        S.loading = false;
        S.error = (er && er.offline) ? "offline" : "failed";
        paintGrid();
      });
    }
    go();
  }

  /* محاولة كمان لما التاب يرجع للشاشة أو النت يرجع — بس لو القائمة فشلت. */
  var watchWired = false;
  function watchRetry() {
    if (watchWired) return;
    watchWired = true;
    function again() {
      if (!S.error || S.loading) return;
      if (!document.getElementById("news-grid")) return;
      fetchPage(true);
    }
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "visible") again();
    });
    window.addEventListener("online", again);
  }

  /* سطر المصدر: لينك لو المصدر متسجل، ولو المقال من كتابتنا بنقولها صريح
     بدل ما نسيبه فاضي أو نحط اسم مصدر من غير لينك */
  function srcLine(item, cls) {
    if (item.source_name) {
      var href = item.source_url ? esc(item.source_url) : "";
      var label = esc(item.source_name);
      return '<p class="' + cls + '">المصدر: ' +
        (href ? '<a href="' + href + '" target="_blank" rel="noopener nofollow">' + label + "</a>" : label) +
        "</p>";
    }
    if (item.kind === "article") {
      return '<p class="' + cls + ' src-own">من إعداد اسعار مصر — المصادر مذكورة في نص المقال</p>';
    }
    return '<p class="' + cls + ' src-own">المصدر مش متسجل على الخبر ده</p>';
  }

  function cardHTML(item) {
    var href = "/news/" + encodeURIComponent(item.slug || "");
    return '<article class="news-card">' +
      '<a class="news-card-link" href="' + href + '" data-news-slug="' + esc(item.slug || "") + '">' +
      '<img class="news-thumb" src="' + imageFor(item) + '" alt="" loading="lazy" width="1200" height="630">' +
      "</a>" +
      '<div class="news-card-body">' +
      '<div class="news-meta"><span class="news-kind news-kind-' + esc(item.kind) + '">' + (KIND_LABEL[item.kind] || "خبر") + "</span>" +
      '<span class="news-when">' + whenHTML(item.published_at) + "</span></div>" +
      '<h2><a href="' + href + '" data-news-slug="' + esc(item.slug || "") + '">' + esc(item.title) + "</a></h2>" +
      (item.summary ? '<p class="news-sum">' + esc(item.summary) + "</p>" : "") +
      srcLine(item, "news-src") +
      "</div></article>";
  }

  function paintGrid() {
    var grid = document.getElementById("news-grid");
    if (!grid) return;
    if (!S.items.length) {
      grid.innerHTML = "";
      paintEmpty();
      var more = document.getElementById("news-more");
      if (more) more.hidden = true;
      return;
    }
    var empty2 = document.getElementById("news-empty");
    if (empty2) empty2.hidden = true;
    grid.innerHTML = S.items.map(cardHTML).join("");
    /* رجوع من مقال: نرجّع موضع القراءة في القائمة بعد ما الكروت ترسم */
    if (pendingRestore != null) {
      var y = pendingRestore;
      pendingRestore = null;
      var docH = Math.max(document.documentElement.scrollHeight || 0, document.body.scrollHeight || 0);
      window.scrollTo(0, Math.min(y, Math.max(0, docH - window.innerHeight)));
    }
    if (window.EGY_MOTION) window.EGY_MOTION();
    var moreBtn = document.getElementById("news-more");
    if (moreBtn) {
      moreBtn.hidden = !S.hasMore;
      moreBtn.textContent = S.loading ? "بيحمّل…" : "حمّل المزيد";
      moreBtn.disabled = S.loading;
    }
  }

  /* الحالة الفاضية بتتكتب من الحالة نفسها: تحميل، ولا فشل بزر إعادة، ولا فاضي فعلًا.
     «مفيش أخبار هنا لسه» مش بتظهر غير لما الطلب ينجح ويرجّع صفر. */
  function paintEmpty() {
    var empty = document.getElementById("news-empty");
    if (!empty) return;
    if (!S.error && !S.loaded) empty.innerHTML = '<span class="spinner"></span> بيحمّل الأخبار…';
    else empty.innerHTML = emptyStateHTML();
    empty.hidden = false;
  }

  function emptyStateHTML() {
    var retry = '<button class="btn news-retry" type="button" id="news-retry">جرّب تاني</button>';
    if (S.error === "offline") {
      return "<b>مفيش اتصال بالأخبار دلوقتي</b><p>الأسعار شغالة من نسخة محفوظة على الجهاز، والأخبار بتحتاج نت. جرّب تاني بعد شوية.</p>" + retry;
    }
    if (S.error === "failed") {
      return "<b>مش قادر أجيب الأخبار</b><p>حصلت مشكلة في التحميل. جرّب تاني من غير ما تعمل ريفريش.</p>" + retry;
    }
    return "<b>مفيش أخبار هنا لسه</b><p>القسم ده فاضي دلوقتي. جرّب «الكل» أو شوف قسم تاني.</p>";
  }

  function renderList(container) {
    app = container;
    document.title = "اخبار ومقالات · اسعار مصر";
    setMeta("اخبار ومقالات", "أخبار أسعار من مصادر مصرية ومقالات عن اللي بيغلى واللي بيرخص.",
      location.origin + "/news");
    var kinds = [["all", "الكل"], ["news", "اخبار"], ["article", "مقالات"]];
    container.innerHTML =
      '<div class="news-head">' +
      "<h1>اخبار ومقالات</h1>" +
      '<p class="muted">أخبار أسعار من مصادر مصرية، ومقالات بتشرح اللي بيغلى واللي بيرخص.</p>' +
      "</div>" +
      '<div class="news-filters">' +
      '<div class="news-kinds" role="tablist">' +
      kinds.map(function (k) {
        return '<button class="news-kind-btn" type="button" role="tab" data-kind="' + k[0] + '" aria-selected="' +
          (S.kind === k[0] ? "true" : "false") + '" aria-pressed="' + (S.kind === k[0] ? "true" : "false") + '">' + k[1] + "</button>";
      }).join("") +
      "</div>" +
      '<label class="news-tag"><span>الوسم</span><select id="news-tag"><option value="">كل الوسوم</option></select></label>' +
      "</div>" +
      '<div class="news-grid" id="news-grid"></div>' +
      '<div class="news-empty card" id="news-empty" hidden></div>' +
      '<div class="news-more-wrap"><button class="btn" type="button" id="news-more" hidden>حمّل المزيد</button></div>';

    var tagSel = document.getElementById("news-tag");
    tagSel.innerHTML = '<option value="">كل الوسوم</option>' +
      S.tags.map(function (t) { return '<option value="' + esc(t) + '"' + (S.tag === t ? " selected" : "") + ">" + esc(t) + "</option>"; }).join("");
    tagSel.addEventListener("change", function () { S.tag = this.value; fetchPage(true); });

    container.querySelector(".news-kinds").addEventListener("click", function (e) {
      var b = e.target.closest(".news-kind-btn");
      if (!b) return;
      S.kind = b.getAttribute("data-kind");
      Array.prototype.forEach.call(container.querySelectorAll(".news-kind-btn"), function (x) {
        x.setAttribute("aria-selected", x === b ? "true" : "false");
      });
      fetchPage(true);
    });

    document.getElementById("news-more").addEventListener("click", function () { fetchPage(false); });

    /* زر «جرّب تاني» جوّا الحالة الفاضية — من غير ريفريش */
    var empty = document.getElementById("news-empty");
    empty.addEventListener("click", function (e) {
      var b = e.target && e.target.closest ? e.target.closest("#news-retry") : null;
      if (b) fetchPage(true);
    });

    S.items = []; S.offset = 0; S.hasMore = false; S.loaded = false;
    paintEmpty();
    watchRetry();
    fetchPage(true);
  }

  /* ---------- صفحة المقال ---------- */

  function setMeta(title, desc, url) {
    document.title = title + " · اسعار مصر";
    function tag(sel, attrs, content) {
      var el = document.querySelector(sel);
      if (!el) {
        el = document.createElement("meta");
        Object.keys(attrs).forEach(function (k) { el.setAttribute(k, attrs[k]); });
        document.head.appendChild(el);
      }
      el.setAttribute("content", content);
    }
    tag('meta[name="description"]', { name: "description" }, desc || "");
    tag('meta[property="og:title"]', { property: "og:title" }, title);
    tag('meta[property="og:description"]', { property: "og:description" }, desc || "");
    tag('meta[property="og:url"]', { property: "og:url" }, url || location.href);
    var canon = document.querySelector('link[rel="canonical"]');
    if (!canon) { canon = document.createElement("link"); canon.setAttribute("rel", "canonical"); document.head.appendChild(canon); }
    canon.setAttribute("href", url || location.href);
  }

  /* أي رابط مكتوب جوه نص المقال بيتحول لينك قابل للضغط — من غير ما نلمس
     الروابط الموجودة أصلاً ولا نكوّن <a> جوه <a>. */
  /* اسم الموقع من الرابط: amwalalghad.com → amwalalghad */
  function siteName(url) {
    try {
      var h = new URL(url).hostname.replace(/^www\./i, "");
      var p = h.split(".");
      return p.length >= 2 ? p[p.length - 2] : h;
    } catch (e) { return "الموقع الأصلي"; }
  }

  function linkify(html) {
    var parts = String(html).split(/(<[^>]+>)/);
    var inAnchor = false;
    return parts.map(function (seg) {
      if (seg.charAt(0) === "<") {
        if (/^<a\b/i.test(seg)) inAnchor = true;
        else if (/^<\/a\s*>/i.test(seg)) inAnchor = false;
        return seg;
      }
      if (inAnchor || !seg) return seg;
      return seg.replace(/https?:\/\/[^\s<>"']+/g, function (u) {
        var clean = u.replace(/[.,;:!؟،)\]»]+$/, "");
        var tail = u.slice(clean.length);
        /* بدل ما نعرض الرابط الطويل كله، بنعرض «المصدر: اسم الموقع» —
           والاسم بيتاخد من الرابط نفسه مش مكتوب بالإيد. */
        return '<a class="inline-link" href="' + clean + '" target="_blank" rel="noopener noreferrer"' +
          ' title="' + clean + '">المصدر: ' + esc(siteName(clean)) + "</a>" + tail;
      });
    }).join("");
  }

  function bodyHTML(body) {
    if (!body) return "";
    /* النص بييجي فقرات مفصولة بسطرين، أو HTML بسيط من المحرر */
    if (/<(p|h2|h3|ul|ol|blockquote)\b/i.test(body)) return linkify(body);
    return String(body).split(/\n{2,}/).map(function (p) {
      return "<p>" + linkify(esc(p)).replace(/\n/g, "<br>") + "</p>";
    }).join("");
  }

  function renderArticle(container, slug) {
    app = container;
    container.innerHTML = '<div class="article card"><span class="spinner"></span> بيحمّل…</div>';
    var store = window.EGY_STORE;
    if (!store || !store.configured || !store.configured()) {
      renderNotFound(container);
      return;
    }
    store.loadArticle(slug).then(function (item) {
      if (!item) { renderNotFound(container); return; }
      setMeta(item.title, item.summary || "", location.origin + "/news/" + encodeURIComponent(item.slug));
      container.innerHTML =
        '<article class="article">' +
        '<div class="detail-top">' +
        '<button class="back-btn" type="button" data-back aria-label="رجوع للصفحة السابقة">' +
        '<span aria-hidden="true">→</span> رجوع</button>' +
        '<a class="article-back" href="#/news">كل الأخبار والمقالات</a></div>' +
        '<img class="article-hero" src="' + imageFor(item) + '" alt="" width="1200" height="630">' +
        '<div class="article-body card">' +
        '<div class="news-meta"><span class="news-kind news-kind-' + esc(item.kind) + '">' + (KIND_LABEL[item.kind] || "خبر") + "</span>" +
        '<span class="news-when">' + whenHTML(item.published_at) + "</span></div>" +
        "<h1>" + esc(item.title) + "</h1>" +
        (item.summary ? '<p class="article-sum">' + esc(item.summary) + "</p>" : "") +
        '<div class="article-text">' + bodyHTML(item.body) + "</div>" +
        srcLine(item, "article-src") +
        '<p class="article-foot"><a class="btn" href="#/news">رجوع للقائمة</a></p>' +
        "</div></article>";
      window.scrollTo(0, 0);
      if (window.EGY_MOTION) window.EGY_MOTION();
    }, function () {
      renderNotFound(container);
    });
  }

  function renderNotFound(container) {
    document.title = "الصفحة مش موجودة · اسعار مصر";
    container.innerHTML =
      '<div class="auth"><div class="card auth-card">' +
      "<h1>الخبر مش موجود</h1>" +
      '<p class="muted">يمكن اتحذف أو الرابط غلط.</p>' +
      '<div class="ad-actions"><a class="btn btn-primary" href="#/news">كل الأخبار والمقالات</a>' +
      '<a class="btn" href="#/prices">الأسعار</a></div></div></div>';
  }

  /* ---------- المسارات ---------- */

  function slugFromPath() {
    var p = location.pathname || "/";
    var m = /^\/news\/(.+?)\/?$/.exec(p);
    return m ? decodeURIComponent(m[1]) : "";
  }

  function openArticle(slug, push) {
    if (push && window.EGY_SCROLL) window.EGY_SCROLL.memo("/news");
    if (push && window.history && history.pushState) {
      history.pushState({ news: slug }, "", "/news/" + encodeURIComponent(slug));
    }
    var appEl = document.getElementById("app");
    document.body.classList.remove("is-admin");
    renderArticle(appEl, slug);
  }

  function onPathArticle() {
    var p = location.pathname || "/";
    if (p === "/news" || p === "/news/") {
      var appEl0 = document.getElementById("app");
      document.body.classList.remove("is-admin");
      renderList(appEl0);
      return true;
    }
    var slug = slugFromPath();
    if (!slug) return false;
    var appEl = document.getElementById("app");
    document.body.classList.remove("is-admin");
    renderArticle(appEl, slug);
    return true;
  }

  /* الضغط على أي لينك مقال يفضل جوه الموقع من غير تحميل صفحة */
  function wireLinks() {
    document.addEventListener("click", function (e) {
      var a = e.target.closest && e.target.closest("a[data-news-slug]");
      if (!a) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
      e.preventDefault();
      openArticle(a.getAttribute("data-news-slug"), true);
    });
    /* الرجوع للخلف: لو المسار بقى مقال نرسمه. غير كده لازم نعيد الرسم بإيدينا:
       الهاش بيتغير مع المسار في نفس الحركة، فحدث hashchange مش بيوصل للراوتر. */
    window.addEventListener("popstate", function () {
      var slug = slugFromPath();
      if (slug) { openArticle(slug, false); return; }
      var p = location.pathname || "/";
      if (p === "/news" || p === "/news/") {
        var appEl = document.getElementById("app");
        document.body.classList.remove("is-admin");
        pendingRestore = window.EGY_SCROLL ? window.EGY_SCROLL.take("/news") : null;
        renderList(appEl);
        if (window.EGY_ROUTE) window.EGY_ROUTE();
        return;
      }
      if (window.EGY_ROUTE) window.EGY_ROUTE();
    });
  }

  return {
    renderList: renderList,
    renderArticle: renderArticle,
    onPathArticle: onPathArticle,
    openArticle: openArticle,
    wireLinks: wireLinks,
    headerImage: headerImage,
    whenHTML: whenHTML,
    whenLine: whenLine,
    reset: function () { S = { items: [], kind: "all", tag: "", offset: 0, hasMore: false, loading: false, loaded: false, error: null, tags: [] }; }
  };
})();
