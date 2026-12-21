/* اسعار مصر - Egy Prices — service worker
   - بيحفظ قشرة الموقع + الملفات + data/prices.json عشان الفتح من غير نت يشتغل كامل.
   - التنقل دايمًا بيجيب الشبكة الأول (لو فيه اتصال)، ويرجع للنسخة المحفوظة لو مفيش.
   - طلبات قاعدة البيانات (Supabase) عمرها ما بتتحفظ هنا: البيانات الحية لازم تفضل حية.
   - assets/admin.js مش بيتحفظ في الكاش: لوحة التحكم لازم تفتح على أحدث نسخة وقت وجود اتصال.
   - كل نشر جديد بيغيّر VERSION، والكاش القديم بيتشال في activate.
   - كل ملف بيتحفظ لوحده: فشل ملف واحد (502 من الاستضافة مثلًا) مايوقفش تثبيت
     العامل. اللي فشل بيتكمّل بعدين (topUp) أول ما الشبكة ترجع. */

var VERSION = "v178-2026-12-22-static-snapshot-5";
var SHELL_CACHE = "egyprices-shell-" + VERSION;
var DATA_CACHE = "egyprices-data-" + VERSION;

var SHELL = [
  "./",
  "./index.html",
  "./200.html",
  "./manifest.json",
  "./favicon.ico",
  "./assets/styles.css",
  "./assets/app.js",
  "./assets/motion.js",
  "./assets/lazydata.js",
  "./assets/news.js",
  "./assets/store.js",
  "./assets/config.js",
  "./assets/prices.js",
  "./assets/transport.js",
  "./assets/railway.js",
  "./assets/search.js",
  "./assets/icon.svg",
  "./assets/icon-192.png",
  "./assets/icon-512.png",
  "./assets/icon-maskable-512.png",
  "./assets/apple-touch-icon.png",
  "./data/prices.json",
  "./robots.txt"
];

/* ملفات البيانات الكبيرة: الموقع بيقراها أوفلاين من نسخة الـJS بس
   (assets/<name>-data.js عن طريق lazydata.js)، فمفيش داعي ننزّل نسخة JSON
   تانية لنفس البيانات. الملفات نفسها باقية في مكانها على السيرفر زي ما هي. */
var DATASETS = [
  "./assets/transport-data.js",
  "./assets/buslines-data.js",
  "./assets/railway-data.js"
];

var PRECACHE = SHELL.concat(DATASETS);

var NETWORK_FIRST_TIMEOUT = 4000;
var RETRY_DELAY = 800;
var TOPUP_COOLDOWN = 5000;

/* أول دقيقة بعد التفعيل: العامل القديم ممكن يكون لسه بيرد على طلبات العامل
   الجديد من كاشه، فأي كتابة في الكاش في الفترة دي بتحط ملفات قديمة.
   بنستنى الدقيقة دي قبل أي كتابة في الخلفية. */
var SETTLE_MS = 60000;
var ACTIVATED_AT = 0;

function canWriteCache() {
  if (!ACTIVATED_AT) return true; /* نسخة عامل جديدة بعد التفعيل: مفيش نافذة */
  return (Date.now() - ACTIVATED_AT) > SETTLE_MS;
}

/* ---------- التثبيت: كل ملف لوحده ---------- */

/* بنجيب الملف بعنوان مربوط بالنسخة (?v=VERSION) وبنخزّنه باسمه الأصلي.
   السبب: العامل القديم اللي لسه شغال بيرد على طلبات العامل الجديد من كاشه
   (كاش-أول)، فالنسخة الجديدة كانت بتتخزن فيها ملفات قديمة من غير أي خطأ.
   العنوان المربوط بالنسخة مابيتلقاش في كاش العامل القديم، فبيروح للشبكة،
   وcache: "reload" بيتخطى كاش المتصفح كمان. */
function bustedUrl(url) {
  var canonical = new URL(url, self.location.href).href;
  return canonical + (canonical.indexOf("?") === -1 ? "?" : "&") + "v=" + encodeURIComponent(VERSION);
}

function addOne(cache, url) {
  var canonical = new URL(url, self.location.href).href;

  function grab() {
    return fetch(bustedUrl(url), { cache: "reload", credentials: "same-origin" }).then(function (res) {
      if (!res || !res.ok) throw new Error("bad status " + (res ? res.status : "?"));
      return cache.put(new Request(canonical), res);
    });
  }

  /* استضافة بترجع 502/504 للحظة؟ بنعيد مرتين بعد وقفة قصيرة قبل ما نعلن الفشل.
     الملفات دي كبيرة (5–11 ميجا) وقطع لحظي في النص مش نادر. */
  return grab().catch(function () {
    return new Promise(function (resolve) { setTimeout(resolve, RETRY_DELAY); }).then(grab);
  }).catch(function () {
    return new Promise(function (resolve) { setTimeout(resolve, RETRY_DELAY * 2); }).then(grab);
  });
}

/* بيرجّع لستة الملفات اللي فشلت، ومابيرفضش أبدًا */
function precacheAll(cache, urls) {
  return Promise.all(urls.map(function (url) {
    return addOne(cache, url).then(function () { return null; }, function () { return url; });
  })).then(function (res) {
    return res.filter(function (u) { return !!u; });
  });
}

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(SHELL_CACHE).then(function (cache) {
      /* حتى لو ملف فشل بعد المحاولتين، العامل بيتثبّت ويكمل،
         والملف الناقص بيتجاب في topUp. */
      return precacheAll(cache, PRECACHE);
    }).then(function () {
      return self.skipWaiting();
    }).catch(function () {
      return self.skipWaiting();
    })
  );
});

/* ---------- استكمال الناقص ---------- */

function pathOf(url) {
  try { return new URL(url, self.location.href).pathname; } catch (e) { return url; }
}

function missingEntries(cache) {
  return cache.keys().then(function (keys) {
    var have = {};
    keys.forEach(function (k) { have[pathOf(k.url)] = true; });
    return PRECACHE.filter(function (url) { return !have[pathOf(url)]; });
  });
}

/* ملفات ناقصة من تثبيت ناقص أو من كاش قديم: بنجيبها في الخلفية */
var topUpRunning = false;
var lastTopUp = 0;

function topUp() {
  if (topUpRunning) return Promise.resolve([]);
  if (Date.now() - lastTopUp < TOPUP_COOLDOWN) return Promise.resolve([]);
  topUpRunning = true;
  lastTopUp = Date.now();
  return caches.open(SHELL_CACHE).then(function (cache) {
    return missingEntries(cache).then(function (miss) {
      if (!miss.length) return [];
      return precacheAll(cache, miss);
    });
  }).catch(function () {
    return [];
  }).then(function (res) {
    topUpRunning = false;
    /* لو لسه فيه ناقص، نحاول تاني في أقرب فتحة بدل ما نستنى دقيقة */
    if (res && res.length) lastTopUp = 0;
    return res || [];
  });
}

/* لو ملف ما نزلش في التثبيت الجديد، بننقله من الكاش القديم قبل ما نمسحه،
   عشان التحديث مايضيّعش تغطية أوفلاين كانت موجودة. */
function carryForward() {
  return caches.open(SHELL_CACHE).then(function (cache) {
    return Promise.all(PRECACHE.map(function (url) {
      return cache.match(url).then(function (hit) {
        if (hit) return null;
        return caches.match(url).then(function (old) {
          return old ? cache.put(url, old) : null;
        });
      }).catch(function () { return null; });
    }));
  });
}

self.addEventListener("activate", function (event) {
  ACTIVATED_AT = Date.now();
  event.waitUntil(
    carryForward().then(function () {
      return caches.keys();
    }).then(function (keys) {
      return Promise.all(keys.map(function (key) {
        if (key !== SHELL_CACHE && key !== DATA_CACHE) return caches.delete(key);
        return null;
      }));
    }).then(function () {
      return self.clients.claim();
    }).then(function () {
      /* محاولة سريعة في الخلفية؛ لو الشبكة لسه بتغلط، الصفحة الجاية بتحاول تاني */
      return topUp();
    }).catch(function () { return null; })
  );
});

/* ---------- الشبكة ---------- */

function isLiveData(url) {
  /* قاعدة البيانات عمرها ما بتتحفظ في الكاش */
  return url.pathname.indexOf("/rest/") !== -1 || url.pathname.indexOf("/auth/") !== -1;
}

/* صفحة بسيطة بدل شاشة بيضاء لو حتى index.html نفسه مش موجود في الكاش */
function offlineFallback() {
  var html = '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<title>اسعار مصر</title></head>' +
    '<body style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;padding:28px;' +
    'text-align:center;background:#0a0f1f;color:#eef2ff">' +
    '<h1 style="font-size:22px">مفيش اتصال</h1>' +
    '<p style="color:#aab;line-height:1.7">الموقع محتاج نت مرة واحدة عشان يحمّل نسخته أوفلاين. ' +
    'جرّب تاني لما الاتصال يرجع.</p>' +
    '<p><button onclick="location.reload()" style="font:inherit;padding:10px 18px;border:0;' +
    'border-radius:10px;background:#6d5efc;color:#fff">جرّب تاني</button></p>' +
    '</body></html>';
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8" } });
}

function cachedIndex() {
  return caches.match("./index.html").then(function (shell) {
    return shell || caches.match("./");
  }).then(function (hit) {
    return hit || offlineFallback();
  });
}

function networkFirstNoStore(request) {
  return fetch(request).catch(function () {
    return caches.match(request).then(function (hit) {
      return hit || cachedIndex();
    });
  });
}

function fromCacheThenNetwork(request) {
  return caches.match(request).then(function (hit) {
    /* no-cache: نتحقق من السيرفر بدل ما كاش المتصفح يرجّع نسخة قديمة
       من غير ما يسأل (بيحصل مع الملفات اللي لسه "طازة" في كاش المتصفح). */
    var network = fetch(request, { cache: "no-cache" }).then(function (res) {
      /* في نافذة الاستقرار بنعرض الرد بس مش بنكتبه: ممكن يكون جاي من كاش
         العامل القديم، ولو كتبناه بنرجع نلوّث الكاش بالملفات القديمة. */
      if (res && res.ok && canWriteCache()) {
        var copy = res.clone();
        caches.open(SHELL_CACHE).then(function (c) { c.put(request, copy); });
      }
      return res;
    }).catch(function () { return hit; });
    return hit || network;
  });
}

function networkFirst(request) {
  return new Promise(function (resolve) {
    var settled = false;
    var timer = setTimeout(function () {
      if (settled) return;
      caches.match(request).then(function (hit) {
        if (hit && !settled) { settled = true; resolve(hit); }
      });
    }, NETWORK_FIRST_TIMEOUT);

    fetch(request, { cache: "no-cache" }).then(function (res) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (res && res.ok && canWriteCache()) {
        var copy = res.clone();
        caches.open(SHELL_CACHE).then(function (c) { c.put(request, copy); });
      }
      resolve(res);
    }).catch(function () {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      caches.match(request).then(function (hit) {
        if (hit) resolve(hit);
        else if (request.mode === "navigate") resolve(cachedIndex());
        else resolve(Response.error());
      });
    });
  });
}

self.addEventListener("fetch", function (event) {
  var request = event.request;
  if (request.method !== "GET") return;

  var url;
  try { url = new URL(request.url); } catch (e) { return; }

  /* أي طلب خارج الموقع (Supabase وغيره) بيعدي زي ما هو */
  if (url.origin !== self.location.origin) return;
  if (isLiveData(url)) return;

  if (request.mode === "navigate") {
    /* صفحات التنقل (ومنها /news/<slug>) شبكة-الأول ومن غير تخزين دائم:
       المحتوى بيتغير، فمينفعش نسخة قديمة تفضل معروضة للأبد.
       وبنستغل الفتحة دي إننا نكمّل أي ملف ناقص من تثبيت ناقص. */
    event.respondWith(networkFirstNoStore(request));
    event.waitUntil(topUp());
    return;
  }

  /* طلب جاي من خدمة العامل نفسه (تثبيت نسخة جديدة مثلًا): مفيش عميل.
     لو قدّمناه من الكاش، العامل الجديد بياخد ملفات قديمة. بنسيبه للشبكة. */
  if (!event.clientId && request.mode !== "navigate") return;

  /* مؤشر الإصدار (latest.json) شبكة الأول: لازم النشر الجديد يبان،
     والكاش بيبقى للطوارئ بس لو النت قطع. */
  if (/latest\.json$/.test(url.pathname)) {
    event.respondWith(networkFirst(request));
    return;
  }

  /* لوحة التحكم: شبكة الأول، ومفيش نسخة قديمة وقت وجود اتصال */
  if (url.pathname.indexOf("assets/admin.js") !== -1) {
    event.respondWith(networkFirst(request));
    return;
  }

  event.respondWith(fromCacheThenNetwork(request));
});
