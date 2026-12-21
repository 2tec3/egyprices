/* حركة الموقع — CSS + IntersectionObserver بس، بدون مكتبات.
   قاعدة واحدة ثابتة: المحتوى ما يفضلش مخفي أبدًا. الحركة طبقة فوقه، مش شرط لعرضه.
   أي عنصر مش مضمون إنه يظهر بالحركة بيتعرض فورًا من غير أنيميشن. */
(function () {
  if (!("IntersectionObserver" in window)) return;
  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  var DONE = "data-rv-done";
  var STEP = 8;

  try {
    document.documentElement.classList.add("m-on");

    var seen = typeof WeakSet === "function" ? new WeakSet() : null;

    function once(el) {
      if (!seen) return !el.getAttribute(DONE);
      if (seen.has(el)) return false;
      seen.add(el);
      return true;
    }

    function reveal(el) {
      if (!el || el.getAttribute(DONE)) return;
      el.setAttribute(DONE, "1");
      io.unobserve(el);
      if (el.hasAttribute("data-mcount")) countUp(el);
    }

    /* نسبة الظهور كانت 0.12 — مستحيلة على قائمة طويلة: كارت الخطوط في صفحة
       المواصلات طوله ~40,000 بكسل، وأقصى نسبة ممكنة على شاشة 640 هي 1.6%،
       فالمراقب ما كانش بينده أبدًا والكارت يفضل opacity:0 (الصفحة تبان فاضية).
       بقى أي تلامس مع الشاشة كفاية (threshold 0). */
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) reveal(e.target);
      });
    }, { threshold: 0, rootMargin: "0px 0px -6% 0px" });

    function vh() { return window.innerHeight || document.documentElement.clientHeight || 0; }

    /* يجهّز عنصر للحركة، أو يعرضه فورًا لو الحركة مش هتشتغل عليه:
       أطول من الشاشة، أو بدايته فوق الشاشة، أو الصفحة مش ظاهرة. */
    function arm(el, kind, i) {
      var r = el.getBoundingClientRect();
      var h = vh();
      if (!h || document.hidden || r.top < 0 || r.height > h * 1.2) { reveal(el); return; }
      el.setAttribute("data-rv", kind);
      el.style.setProperty("--i", i % STEP);
      io.observe(el);
    }

    /* سطر تحت العنوان بيترسم — SVG stroke-dashoffset */
    function rule(el) {
      if (el.querySelector(":scope > .rv-rule")) return;
      var svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("class", "rv-rule");
      svg.setAttribute("viewBox", "0 0 100 3");
      svg.setAttribute("preserveAspectRatio", "none");
      svg.setAttribute("aria-hidden", "true");
      var path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("d", "M0 2 H100");
      svg.appendChild(path);
      el.appendChild(svg);
    }

    /* عدّاد بيوصل للرقم الظبط — الرقم الأصلي هو اللي بيتعرض في الآخر */
    function numFrom(txt) {
      var m = String(txt).replace(/[٠-٩]/g, function (d) { return "٠١٢٣٤٥٦٧٨٩".indexOf(d); })
        .match(/-?\d[\d,٬]*(\.\d+)?/);
      if (!m) return null;
      var raw = m[0].replace(/[,٬]/g, "");
      return { value: parseFloat(raw), raw: m[0] };
    }

    var PURE = /^\s*[\d٠-٩][\d٠-٩,٬.]*\s*$/;

    function countUp(el) {
      if (el.getAttribute("data-counted")) return;
      if (el.children.length) return;
      var original = el.textContent;
      if (!PURE.test(original)) return;
      el.setAttribute("data-counted", "1");
      var n = numFrom(original);
      if (!n || !isFinite(n.value) || n.value === 0) return;
      var decimals = (n.raw.split(".")[1] || "").length;
      var start = performance.now();
      var dur = 620;
      function frame(t) {
        var p = Math.min(1, (t - start) / dur);
        var eased = 1 - Math.pow(1 - p, 3);
        var cur = n.value * eased;
        el.textContent = p >= 1 ? original
          : String(cur.toFixed(decimals)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
        if (p < 1) requestAnimationFrame(frame);
        else el.textContent = original;
      }
      requestAnimationFrame(frame);
      setTimeout(function () { el.textContent = original; }, dur + 120);
    }

    function scan(root) {
      var host = root || document.body;
      if (!host || !host.querySelectorAll) return;

      /* عناوين الأقسام + سطر الرسم */
      Array.prototype.forEach.call(host.querySelectorAll("h1, h2.section-title, .point-panel > h2, .home-sec h2"), function (h, i) {
        if (!once(h)) return;
        if (h.tagName !== "H1") rule(h);
        arm(h, "head", i);
      });

      /* المقدمة */
      Array.prototype.forEach.call(host.querySelectorAll(".point-intro, .detail-sub, .prose > p"), function (p, i) {
        if (!once(p)) return;
        arm(p, "lead", i);
      });

      /* الكروت */
      var cards = host.querySelectorAll(".card, .rail-card, .news-card, .detail-card, .home-num, .home-sec, .table-card");
      Array.prototype.forEach.call(cards, function (c, i) {
        if (c.classList.contains("rv-rule")) return;
        if (!once(c)) return;
        arm(c, "card", i);
      });

      /* الأرقام — من غير إخفاء، بتعدّ بس لما تبان */
      Array.prototype.forEach.call(host.querySelectorAll("[data-num-anim], .home-num .n, .home-num b, .rail-dest .n, .tab .n"), function (n) {
        if (n.children.length) return;
        if (!PURE.test(n.textContent)) return;
        if (!once(n)) return;
        n.setAttribute("data-mcount", "1");
        var r = n.getBoundingClientRect();
        var h = vh();
        if (!h || document.hidden || r.top < 0) { countUp(n); return; }
        io.observe(n);
      });
    }

    var pending = null;
    function schedule() {
      if (pending) return;
      pending = requestAnimationFrame(function () { pending = null; scan(document.body); });
    }

    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", schedule);
    } else {
      schedule();
    }

    new MutationObserver(schedule).observe(document.documentElement, { childList: true, subtree: true });

    /* شبكة أمان أولى: أي حاجة لسه مخفية وبانت في الشاشة بعد 1.2 ثانية بتظهر */
    setTimeout(function () {
      Array.prototype.forEach.call(document.querySelectorAll("[data-rv]:not([data-rv-done])"), function (el) {
        if (el.getBoundingClientRect().top < vh()) reveal(el);
      });
    }, 1200);

    /* شبكة أمان أخيرة: الصفحة وهي بتتقفل أو بتخرج من الشاشة، مفيش حاجة تفضل مخفية */
    function revealAll() {
      Array.prototype.forEach.call(document.querySelectorAll("[data-rv]:not([data-rv-done])"), reveal);
    }
    window.addEventListener("pagehide", revealAll);
    document.addEventListener("visibilitychange", function () {
      if (document.hidden) revealAll();
    });

    window.EGY_MOTION = { scan: scan, revealAll: revealAll };
  } catch (e) {
    /* لو أي حاجة في طبقة الحركة وقعت، منعرضش المحتوى من غيرها */
    document.documentElement.classList.remove("m-on");
  }
})();
