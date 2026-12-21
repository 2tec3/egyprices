/* تحميل بيانات الأقسام الثقيلة عند الحاجة بس — مع رجوع للنسخة المخزّنة أوفلاين.
   كل ملف له سقف زمني: لو ما وصلش، بنفكّ الطلب ونقول للقسم إن البيانات مش جاهزة،
   بدل ما الصفحة تفضل واقفة على «بيتحمّل…» للأبد. وكل محاولة فاشلة بتتشال من
   الذاكرة عشان زرار «جرّب تاني» يبدأ طلب جديد من الأول.
   الملفات دي كبيرة (5–11 ميجا) ونت المستخدم ممكن يكون ضعيف، و502 لحظي من
   الاستضافة بيضيّع التحميل كله — فبنعيد المحاولة مرتين بفاصل قصير قبل الفشل. */
(function () {
  var TIMEOUT_MS = 15000;
  var ATTEMPTS = 3;       /* المحاولة الأولى + محاولتين */
  var RETRY_DELAY = 800;  /* الفاصل بيزيد مع كل محاولة */
  var STRICT_MS = 15000;
  var loading = {};
  var loaded = { transport: !!window.EGY_TRANSPORT, railway: !!window.EGY_RAILWAY, buslines: !!window.EGY_BUSLINES };

  /* الملف ممكن يوصل صفحة خطأ HTML من الاستضافة: السكربت بيتحمّل من غير خطأ
     شبكة، لكن البيانات عمرها ما بتتعرف. وكمان ممكن يوصل ناقص فيعرّف كائن فاضي.
     الاتنين مش «جاهز»: بنعدّها محاولة فاشلة عشان نجرب تاني بدل ما نعرض 0 من 0. */
  function hasContent(g) {
    if (!g || typeof g !== "object") return false;
    for (var k in g) {
      if (Object.prototype.hasOwnProperty.call(g, k) && Array.isArray(g[k]) && g[k].length) return true;
    }
    return false;
  }

  function ready(name) {
    if (name === "transport") return hasContent(window.EGY_TRANSPORT);
    if (name === "buslines") return hasContent(window.EGY_BUSLINES);
    return hasContent(window.EGY_RAILWAY);
  }

  function loadOne(name) {
    if (loaded[name] || ready(name)) { loaded[name] = true; return Promise.resolve(true); }
    if (loading[name]) return loading[name];
    loading[name] = new Promise(function (resolve) {
      var attempt = 0, done = false, script = null, timer = null;

      function dropScript() {
        if (timer) { clearTimeout(timer); timer = null; }
        if (script) {
          script.onload = null;
          script.onerror = null;
          if (script.parentNode) script.parentNode.removeChild(script);
          script = null;
        }
      }

      function succeed() {
        if (done) return;
        done = true;
        dropScript();
        loaded[name] = true;
        resolve(true);
      }

      function giveUp() {
        if (done) return;
        done = true;
        dropScript();
        delete loading[name];
        delete loaded[name];
        resolve(false);
      }

      /* محاولة فاشلة: نشيل السكربت، نستنى شوية، ونجرّب تاني. العنوان بيتغيّر
         في المحاولات اللي بعد الأولى عشان ما نستلمش نفس الرد الفاشل من الكاش. */
      function failed() {
        if (done) return;
        dropScript();
        if (attempt >= ATTEMPTS) { giveUp(); return; }
        setTimeout(function () { if (!done) tryOnce(); }, RETRY_DELAY * attempt);
      }

      function tryOnce() {
        attempt++;
        var s = document.createElement("script");
        script = s;
        s.src = "/assets/" + name + "-data.js" + (attempt > 1 ? "?r=" + attempt : "");
        s.async = true;
        /* ملف رجع صفحة خطأ (HTML) بيعمل onload من غير ما يعرّف البيانات،
           فبنعتبره محاولة فاشلة زي قطع الشبكة بالظبط */
        s.onload = function () { if (done) return; if (ready(name)) succeed(); else failed(); };
        s.onerror = function () { failed(); };
        timer = setTimeout(failed, STRICT_MS);
        document.head.appendChild(s);
      }

      tryOnce();
    });
    return loading[name];
  }

  /* صفحة المواصلات بتحتاج جدول خطوط الأتوبيس مع بياناتها: الاتنين بيتحمّلوا مع
     بعض والقسم بيرسم بعد ما يخلصوا، عشان تبويب الخطوط يبقى موجود من أول رسمة.
     لو ملف الخطوط ما نزلش، الصفحة بترسم عادي والتبويب بيقول إن البيانات مش متاحة. */
  window.EGY_LOAD = function (name) {
    if (name === "transport") {
      return Promise.all([loadOne("transport"), loadOne("buslines")]).then(function (r) { return r[0]; });
    }
    return loadOne(name);
  };

  /* محاولة جديدة من الصفر — بيستخدمها زرار «جرّب تاني» */
  window.EGY_DATA_RETRY = function (name) {
    delete loading[name];
    delete loaded[name];
    return loadOne(name);
  };

  window.EGY_DATA_READY = function (name) { return loaded[name] || ready(name); };
})();
