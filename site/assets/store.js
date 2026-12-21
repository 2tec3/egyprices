/* اسعار مصر — طبقة البيانات
   واجهة واحدة صغيرة فوق Supabase (REST + تسجيل دخول). مفيش أي مكتبة خارجية:
   كل الطلبات fetch عادي، عشان الموقع يفضل ملفات ثابتة بدون build وبدون طلبات خارجية غير قاعدة البيانات. */
window.EGY_STORE = (function () {
  "use strict";

  var LS_CFG = "egyprices-config";
  var LS_SES = "egyprices-session";
  var cfg = { apiUrl: "", apiKey: "" };
  var ses = null;

  function readLS(k) { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch (e) { return null; } }
  function writeLS(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function dropLS(k) { try { localStorage.removeItem(k); } catch (e) {} }

  function jwtPayload(token) {
    try {
      var part = String(token || "").split(".")[1] || "";
      var b64 = part.replace(/-/g, "+").replace(/_/g, "/");
      while (b64.length % 4) b64 += "=";
      return JSON.parse(atob(b64));
    } catch (e) { return null; }
  }

  (function init() {
    var base = window.EGY_CONFIG || {};
    cfg.apiUrl = String(base.apiUrl || "").trim();
    cfg.apiKey = String(base.apiKey || "").trim();
    var o = readLS(LS_CFG);
    if (o && o.apiUrl && o.apiKey) {
      cfg.apiUrl = String(o.apiUrl).trim();
      cfg.apiKey = String(o.apiKey).trim();
    }
    ses = readLS(LS_SES);
  })();

  /* ---------- إعدادات ---------- */

  function configured() {
    return /^https?:\/\//i.test(cfg.apiUrl) && cfg.apiKey.length > 12;
  }

  function config() { return { apiUrl: cfg.apiUrl, apiKey: cfg.apiKey }; }

  function setConfig(apiUrl, apiKey) {
    apiUrl = String(apiUrl || "").trim().replace(/\/+$/, "");
    apiKey = String(apiKey || "").trim();
    if (!/^https?:\/\//i.test(apiUrl)) throw new Error("رابط المشروع لازم يبدأ بـ https://");
    if (apiKey.length < 12) throw new Error("المفتاح (anon key) مش مكتمل");
    cfg = { apiUrl: apiUrl, apiKey: apiKey };
    writeLS(LS_CFG, cfg);
  }

  function resetConfig() { dropLS(LS_CFG); cfg = { apiUrl: "", apiKey: "" }; }

  /* ---------- الطلبات ---------- */

  function request(path, opt) {
    opt = opt || {};
    var headers = { apikey: cfg.apiKey, Accept: "application/json" };
    /* المفتاح بيمشي في apikey بس. Authorization بيتحط بعد تسجيل الدخول وبيكون توكن المستخدم نفسه. */
    if (opt.token) headers.Authorization = "Bearer " + opt.token;
    if (opt.body !== undefined) headers["Content-Type"] = "application/json";
    if (opt.prefer) headers.Prefer = opt.prefer;

    var ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
    var timer = ctl ? setTimeout(function () { ctl.abort(); }, opt.timeout || 7000) : null;

    return fetch(cfg.apiUrl.replace(/\/+$/, "") + path, {
      method: opt.method || "GET",
      headers: headers,
      body: opt.body === undefined ? undefined : JSON.stringify(opt.body),
      signal: ctl ? ctl.signal : undefined,
      cache: "no-store"
    }).then(function (r) {
      if (timer) clearTimeout(timer);
      if (!r.ok) {
        return r.text().then(function (t) {
          var msg = t || ("HTTP " + r.status), code = "";
          try {
            var j = JSON.parse(t);
            code = j && j.code || "";
            if (j && (j.message || j.error_description || j.msg || j.hint)) {
              msg = j.message || j.error_description || j.msg;
            }
          } catch (e) {}
          var err = new Error(msg);
          err.status = r.status;
          if (code) err.code = code;
          throw err;
        });
      }
      if (r.status === 204) return null;
      return r.text().then(function (t) { return t ? JSON.parse(t) : null; });
    }, function (e) {
      if (timer) clearTimeout(timer);
      var err = new Error("مش قادر أوصل لقاعدة البيانات");
      err.offline = true;
      throw err;
    });
  }

  function authed(path, opt) {
    var s = session();
    if (!s) return Promise.reject(new Error("لازم تسجل الدخول الأول"));
    opt = opt || {};
    opt.token = s.token;
    if (opt.method && opt.method !== "GET" && !opt.prefer) opt.prefer = "return=representation";
    return request(path, opt).catch(function (e) {
      if (e.status === 401) { signOut(); var n = new Error("انتهت الجلسة، سجل الدخول تاني"); n.status = 401; throw n; }
      throw e;
    });
  }

  /* ---------- الدخول ---------- */

  /* ---------- أخطاء التسجيل برسائل عربي واضحة ---------- */
  function authError(e, ctx) {
    var msg = String((e && e.message) || "");
    var code = String((e && e.code) || "");
    var status = e && e.status;
    var out;
    if (e && e.offline) {
      out = "مش قادر أوصل بقاعدة البيانات. اتأكد من اتصال النت وجرّب تاني.";
    } else if (status === 429 || /rate limit|too many|over_email_send_rate_limit|over_request_rate_limit/i.test(msg)) {
      out = "محاولات كتير في وقت قصير. استنى دقيقة وجرّب تاني.";
    } else if (/already registered|already exists|user_already_exists/i.test(msg + " " + code)) {
      out = "الإيميل ده مسجل بالفعل — سجل دخول بدل ما تعمل حساب جديد.";
    } else if (/weak|password should be|password is too short|weak_password/i.test(msg + " " + code)) {
      out = "كلمة السر ضعيفة. لازم ٦ حروف على الأقل.";
    } else if (/invalid.*email|email.*invalid|unable to validate email/i.test(msg + " " + code)) {
      out = "اكتب إيميل صحيح.";
    } else if (/not confirmed|email_not_confirmed/i.test(msg + " " + code)) {
      out = "الإيميل ده لسه مش متأكد. افتح رسالة التأكيد اللي بعتناها واضغط الرابط، وبعدها سجل الدخول.";
    } else if (status === 400 || status === 401) {
      out = ctx === "in" ? "الإيميل أو كلمة السر غلط." : "البيانات مش مظبوطة، راجع الإيميل وكلمة السر.";
    } else if (status >= 500) {
      out = "الخدمة مش متاحة دلوقتي. جرّب تاني بعد شوية.";
    } else {
      out = "حصلت مشكلة، جرّب تاني.";
    }
    var err = new Error(out);
    err.status = status || 0;
    err.raw = msg;
    if (/not confirmed|email_not_confirmed/i.test(msg + " " + code)) err.needsConfirm = true;
    return err;
  }

  function signIn(email, password) {
    return request("/auth/v1/token?grant_type=password", {
      method: "POST",
      body: { email: String(email || "").trim(), password: String(password || "") },
      timeout: 15000
    }).then(function (j) {
      if (!j || !j.access_token) throw new Error("فشل تسجيل الدخول");
      ses = {
        token: j.access_token,
        refresh: j.refresh_token || "",
        email: (j.user && j.user.email) || String(email || "").trim(),
        uid: (j.user && j.user.id) || "",
        at: Date.now()
      };
      writeLS(LS_SES, ses);
      return ses;
    }, function (e) {
      throw authError(e, "in");
    });
  }

  function signUp(email, password) {
    return request("/auth/v1/signup", {
      method: "POST",
      body: { email: String(email || "").trim(), password: String(password || "") },
      timeout: 15000
    }).then(function (j) {
      if (j && j.access_token) {
        ses = {
          token: j.access_token,
          refresh: j.refresh_token || "",
          email: (j.user && j.user.email) || String(email || "").trim(),
          at: Date.now()
        };
        writeLS(LS_SES, ses);
        return { needsConfirm: false, email: ses.email };
      }
      return { needsConfirm: true, email: String(email || "").trim() };
    }, function (e) {
      throw authError(e, "up");
    });
  }

  /* جلسة جاهزة من رابط تأكيد الإيميل (التوكنات بتيجي في الـ fragment) */
  function adoptSession(accessToken, refreshToken) {
    var pl2 = jwtPayload(accessToken) || {};
    ses = { token: accessToken, refresh: refreshToken || "", email: pl2.email || "", uid: pl2.sub || "", at: Date.now() };
    writeLS(LS_SES, ses);
    return ses;
  }

  /* ---------- اخبار ومقالات ---------- */

  var ART_COLS = "slug,title,summary,body,image_url,source_name,source_url,kind,tags,status,published_at";

  function loadArticlesDb(o) {
    o = o || {};
    var q = "/rest/v1/articles?select=" + ART_COLS +
      "&status=eq.published&order=published_at.desc" +
      "&limit=" + (o.limit || 12) + "&offset=" + (o.offset || 0);
    if (o.kind && o.kind !== "all") q += "&kind=eq." + encodeURIComponent(o.kind);
    if (o.tag) q += "&tags=cs.{" + encodeURIComponent(o.tag) + "}";
    return request(q).then(function (r) { return r || []; });
  }

  function staticArticles(o) {
    o = o || {};
    return staticSnap("news").then(function (d) {
      var rows = (d.articles || []).filter(function (a) { return (a.status || "published") === "published"; });
      if (o.kind && o.kind !== "all") rows = rows.filter(function (a) { return a.kind === o.kind; });
      if (o.tag) rows = rows.filter(function (a) { return (a.tags || []).indexOf(o.tag) !== -1; });
      rows.sort(function (a, b) { return String(b.published_at || "").localeCompare(String(a.published_at || "")); });
      var off = o.offset || 0;
      return rows.slice(off, off + (o.limit || 12));
    }, function () { return loadArticlesDb(o); });
  }

  function loadArticles(o) {
    if (!staticOn()) return loadArticlesDb(o);
    return staticArticles(o);
  }

  function loadArticleDb(slug) {
    return request("/rest/v1/articles?select=" + ART_COLS + "&status=eq.published&slug=eq." +
      encodeURIComponent(slug) + "&limit=1").then(function (r) { return (r && r[0]) || null; });
  }

  function loadArticle(slug) {
    if (!slug) return Promise.resolve(null);
    if (!staticOn()) return loadArticleDb(slug);
    return staticSnap("news").then(function (d) {
      var rows = (d.articles || []).filter(function (a) {
        return a.slug === slug && (a.status || "published") === "published";
      });
      if (!rows.length) throw new Error("not in snapshot");
      var entry = rows[0];
      if (!entry.file) return entry;
      /* نص المقال ملف لوحده، بيتنزّل أول مرة حد يفتح المقال بس */
      return staticJson(staticBase() + entry.file).then(function (doc) {
        var out = {};
        for (var k in entry) if (Object.prototype.hasOwnProperty.call(entry, k)) out[k] = entry[k];
        out.body = (doc && doc.body) || "";
        return out;
      }, function () { throw new Error("article file failed"); });
    }, function () { return loadArticleDb(slug); });
  }

  /* خطأ يستاهل إعادة: الشبكة وقعت، أو السيرفر ردّ 5xx/429/408.
     الرفض الحقيقي (400/401/403/404) مش بيستاهل إعادة — هيفضل مرفوض. */
  function retriable(e) {
    if (!e) return true;
    if (e.offline) return true;
    var s = e.status || 0;
    return s === 0 || s === 408 || s === 429 || s >= 500;
  }

  function resendConfirmation(email) {
    return request("/auth/v1/resend", {
      method: "POST",
      body: { type: "signup", email: String(email || "").trim() },
      timeout: 15000
    }).catch(function (e) { throw authError(e, "up"); });
  }

  function signOut() { ses = null; dropLS(LS_SES); }
  function session() { return ses && ses.token ? ses : null; }

  /* الصلاحية بتيجي من قاعدة البيانات: دالة is_admin() بترجّع true/false للجلسة الحالية.
     المتصفح مش بيشيل أي معرّف شخصي، وبس بيستخدم النتيجة عشان يرسم زر الإدارة. */
  function refreshAdmin() {
    if (!ses || !ses.token) return Promise.resolve(false);
    var s0 = ses;

    function call(tok) {
      return request("/rest/v1/rpc/is_admin", { method: "POST", body: {}, token: tok, timeout: 8000 });
    }
    /* تجديد التوكن من غير ما نطرد المستخدم لو الشبكة وقعت.
       لو الخادم نفسه رفض الـ refresh (400/401) يبقى الجلسة انتهت فعلاً. */
    function renew() {
      return request("/auth/v1/token?grant_type=refresh_token", {
        method: "POST", body: { refresh_token: s0.refresh }, timeout: 15000
      }).then(function (j) {
        if (!j || !j.access_token) throw new Error("انتهت الجلسة");
        ses = { token: j.access_token, refresh: j.refresh_token || s0.refresh, email: s0.email, at: Date.now(), admin: s0.admin };
        writeLS(LS_SES, ses);
        return ses.token;
      }, function (e) {
        if (e && (e.status === 400 || e.status === 401)) {
          var dead = new Error("انتهت الجلسة، سجل الدخول تاني");
          dead.status = 401;
          dead.sessionDead = true;
          throw dead;
        }
        throw e;
      });
    }

    /* 1) توكن قرب يخلص → نجدده الأول. لو التجديد فشل بسبب الشبكة، بنجرب بالتوكن الحالي.
       2) 401 من الدالة معناه «التوكن محتاج تجديد» مش «مش مسؤول» → نجدد ونحاول تاني مرة واحدة. */
    var pre = (s0.refresh && Date.now() - (s0.at || 0) > 45 * 60 * 1000)
      ? renew().catch(function (e) { if (e && e.sessionDead) throw e; return s0.token; })
      : Promise.resolve(s0.token);

    return pre.then(call).catch(function (e) {
      if (e && e.sessionDead) throw e;
      if (e && e.status === 401 && s0.refresh) return renew().then(call);
      throw e;
    }).then(function (v) {
      var b = v === true || v === "true" || v === 1;
      if (!ses) return b;
      ses.admin = b;
      ses.adminFailed = false;
      ses.adminAt = Date.now();
      writeLS(LS_SES, ses);
      return b;
    }, function (e) {
      if (e && e.sessionDead) { signOut(); return false; }
      /* فشل تحقق (شبكة/سيرفر): مش رفض. بنسيب آخر نتيجة معروفة زي ما هي،
         ولو مفيش نتيجة معروفة خالص بنسيبها مجهولة بدل ما نكتب false. */
      if (!ses) return false;
      ses.adminFailed = true;
      writeLS(LS_SES, ses);
      return ses.admin === true;
    });
  }

  function adminFailed() { return !!(ses && ses.adminFailed === true); }

  function adminKnown() {
    return !!ses && typeof ses.admin === "boolean";
  }

  /* المسؤول بيتحدد بمعرّف الحساب (uid) مش بالإيميل: الإيميل عمره ما بيتحفظ في ملفات الموقع،
     والكتابة في قاعدة البيانات محكومة بـ RLS على نفس المعرّف. */
  function isAdmin() {
    var s = session();
    return !!(s && s.admin === true);
  }

  function ensure() {
    var s = session();
    if (!s) return Promise.reject(new Error("لازم تسجل الدخول الأول"));
    /* التوكن بيعيش ساعة: بنجدده بعد 45 دقيقة، أو لو اتقال إنه منتهي */
    if (!s.refresh || Date.now() - (s.at || 0) < 45 * 60 * 1000) return Promise.resolve(s);
    return request("/auth/v1/token?grant_type=refresh_token", {
      method: "POST", body: { refresh_token: s.refresh }, timeout: 15000
    }).then(function (j) {
      if (!j || !j.access_token) { signOut(); throw new Error("انتهت الجلسة"); }
      ses = { token: j.access_token, refresh: j.refresh_token || s.refresh, email: s.email, at: Date.now() };
      writeLS(LS_SES, ses);
      return ses;
    }, function () { signOut(); throw new Error("انتهت الجلسة، سجل الدخول تاني"); });
  }

  /* ---------- تحويل الصفوف ---------- */

  /* ---------- بيانات الحساب من الجلسة ---------- */

  /* الإيميل وتاريخ الانضمام بييجوا من حساب المستخدم نفسه بالتوكن بتاعه،
     مش من أي ملف في الموقع. */
  function me() {
    if (!session()) return Promise.reject(new Error("مش مسجل دخول"));
    return ensure().then(function (s2) {
      return request("/auth/v1/user", { token: s2.token, timeout: 10000 });
    }).then(function (u) {
      if (u && (u.id || u.email)) {
        ses = ses || {};
        if (u.id) ses.uid = u.id;
        if (u.email) ses.email = u.email;
        if (u.created_at) ses.joined = u.created_at;
        writeLS(LS_SES, ses);
      }
      return u || {};
    });
  }

  function changePassword(pass) {
    return ensure().then(function (s2) {
      return request("/auth/v1/user", {
        method: "PUT",
        body: { password: String(pass || "") },
        token: s2.token,
        timeout: 15000
      });
    }).catch(function (e) {
      throw authError(e, "in");
    });
  }

  /* ---------- إدارة المشرفين ----------
     كل حاجة عن طريق دوال محمية في قاعدة البيانات: مفيش صلاحية مباشرة على جدول admins
     من المتصفح، والدوال نفسها بترفض أي حد مش مشرف. */

  function rpcFail(e) {
    var txt = String((e && (e.raw || e.message)) || "");
    var m = txt.match(/no_account|already_admin|last_admin|not_found/);
    var err = new Error(txt || "فشل الطلب");
    err.code = m ? m[0] : "";
    err.status = (e && e.status) || 0;
    return err;
  }

  function adminList() {
    return ensure().then(function (s2) {
      return request("/rest/v1/rpc/admin_list", { method: "POST", body: {}, token: s2.token, timeout: 10000 });
    }).then(function (rows) {
      return Array.isArray(rows) ? rows : [];
    }, function (e) { throw rpcFail(e); });
  }

  function adminAdd(email) {
    return ensure().then(function (s2) {
      return request("/rest/v1/rpc/admin_add", {
        method: "POST",
        body: { p_email: String(email || "").trim() },
        token: s2.token,
        timeout: 12000
      });
    }).then(function (r) {
      return Array.isArray(r) ? r[0] : r;
    }, function (e) { throw rpcFail(e); });
  }

  function adminRemove(uid) {
    return ensure().then(function (s2) {
      return request("/rest/v1/rpc/admin_remove", {
        method: "POST",
        body: { p_uid: String(uid || "") },
        token: s2.token,
        timeout: 12000
      });
    }).then(function (r) {
      return r;
    }, function (e) { throw rpcFail(e); });
  }

  function normBadge(b) {
    if (b === "official" || b === "editorial" || b === "pending" || b === "tamween") return b;
    return "market";
  }

  function rowToPrice(r) {
    return {
      id: r.id,
      name: r.name,
      category: r.category,
      group: r.grp || "",
      value: r.value == null ? null : Number(r.value),
      unit: r.unit || "",
      badge: normBadge(r.badge),
      valueMin: r.value_min == null ? null : Number(r.value_min),
      valueMax: r.value_max == null ? null : Number(r.value_max),
      badgeDetail: r.badge_detail || "",
      basis: r.basis || "",
      sourceName: r.source_name || "",
      sourceUrl: r.source_url || "",
      sourceDate: r.source_date || "",
      effectiveDate: r.effective_date || "",
      checkedAt: r.checked_at || "",
      geography: r.geography || "",
      reference: r.reference || "",
      note: r.note || "",
      sort: r.sort == null ? 0 : Number(r.sort),
      officialValue: r.official_value == null ? null : Number(r.official_value),
      officialDate: r.official_date || ""
    };
  }

  function priceToRow(p) {
    return {
      id: p.id,
      name: p.name,
      category: p.category,
      grp: p.group || "",
      value: p.value == null || p.value === "" ? null : Number(p.value),
      unit: p.unit || "",
      badge: normBadge(p.badge),
      value_min: p.valueMin == null ? null : Number(p.valueMin),
      value_max: p.valueMax == null ? null : Number(p.valueMax),
      badge_detail: p.badgeDetail || "",
      basis: p.basis || "",
      source_name: p.sourceName || "",
      source_url: p.sourceUrl || "",
      source_date: p.sourceDate || "",
      effective_date: p.effectiveDate || "",
      checked_at: p.checkedAt || "",
      geography: p.geography || "",
      reference: p.reference || "",
      note: p.note || "",
      sort: p.sort == null ? 0 : Number(p.sort)
    };
  }

  function rowToCat(r) { return { id: r.id, name: r.name, sort: r.sort == null ? 0 : Number(r.sort) }; }

  /* ---------- قراءة ---------- */

  function q(v) { return encodeURIComponent(v); }

  /* ---------- قراءة من ملفات ثابتة (snapshot) ----------
     الزوار بيقروا الأسعار والأخبار من ملفات على الاستضافة بدل قاعدة البيانات:
     المؤشر latest.json صغير (كاش دقيقة) وبيقول أسماء ملفات الإصدار الحالي،
     والملفات نفسها اسمها فيه hash وبتتكاش سنة كاملة — يعني كل جهاز بينزّل
     كل إصدار مرة واحدة بس، وقراءات قاعدة البيانات للزوار بتبقى صفر.
     لو أي خطوة فشلت، بنرجع لقراءة قاعدة البيانات زي الأول، وبعدها للداتا المدمجة. */
  var STATIC = (window.EGY_CONFIG && window.EGY_CONFIG.staticData) || null;
  var staticFiles = Object.create(null);
  var staticPtr = null, staticPtrP = null;

  function staticBase() {
    var b = String((STATIC && STATIC.base) || "");
    if (!b) return "";
    return b.charAt(b.length - 1) === "/" ? b : b + "/";
  }

  function staticOn() { return !!staticBase(); }

  function staticJson(url) {
    return fetch(url, { cache: "no-cache", credentials: "omit" }).then(function (r) {
      if (!r.ok) throw new Error("snapshot " + r.status);
      return r.json();
    });
  }

  function staticPointer() {
    if (!staticOn()) return Promise.resolve(null);
    if (staticPtr) return Promise.resolve(staticPtr);
    if (staticPtrP) return staticPtrP;
    var p = staticJson(staticBase() + ((STATIC && STATIC.pointer) || "latest.json")).then(function (o) {
      staticPtr = o || {};
      staticPtrP = null;
      return staticPtr;
    }, function () { staticPtrP = null; return null; });
    staticPtrP = p;
    return p;
  }

  var staticPending = Object.create(null);

  function staticSnap(name) {
    if (!staticOn()) return Promise.reject(new Error("no static base"));
    if (staticFiles[name]) return Promise.resolve(staticFiles[name]);
    if (staticPending[name]) return staticPending[name];
    var p = staticPointer().then(function (ptr) {
      var file = ptr && ptr[name];
      if (!file) throw new Error("no " + name + " in latest.json");
      return staticJson(staticBase() + file).then(function (d) {
        staticFiles[name] = d || {};
        delete staticPending[name];
        return staticFiles[name];
      }, function (e) { delete staticPending[name]; throw e; });
    }, function (e) { delete staticPending[name]; throw e; });
    staticPending[name] = p;
    return p;
  }

  function forgetStatic() { staticPtr = null; staticPtrP = null; staticFiles = Object.create(null); }

  /* ---------- بناء ونشر الملفات الثابتة ----------
     الأدمن بيبني نفس ملفات الزوار من اللي في قاعدة البيانات دلوقتي،
     وبيرفعها بأسماء فيها hash (كاش سنة) ويحدّث latest.json بعده. */

  var SNAP_BUCKET = "site-data";

  function sha16(bytes) {
    if (!window.crypto || !window.crypto.subtle) return Promise.reject(new Error("المتصفح مش بيدعم التشفير"));
    return window.crypto.subtle.digest("SHA-256", bytes).then(function (buf) {
      var b = new Uint8Array(buf), out = "";
      for (var i = 0; i < 8; i++) out += ("0" + b[i].toString(16)).slice(-2);
      return out;
    });
  }

  function bytesOf(obj) { return new TextEncoder().encode(JSON.stringify(obj)); }

  function rawSnapshotParts() {
    return Promise.all([
      request("/rest/v1/categories?select=id,name,sort&order=sort.asc", { timeout: 30000 }),
      request("/rest/v1/prices?select=*&order=category.asc,sort.asc", { timeout: 30000 }),
      request("/rest/v1/notices?select=id,body,active,created_at&order=created_at.desc&limit=20&active=eq.true", { timeout: 30000 }),
      request("/rest/v1/articles?select=id,slug,title,summary,body,image_url,source_name,source_url,kind,tags,status,published_at&status=eq.published&order=published_at.desc&limit=100", { timeout: 30000 }),
      request("/rest/v1/market_price_rows?select=price_id,paid,report_count,checked_on&active=is.true&order=checked_on.desc&limit=500", { timeout: 30000 }),
      request("/rest/v1/market_fares?select=route_id,mode,fare,report_count,checked_on&active=is.true&order=checked_on.desc&limit=500", { timeout: 30000 }),
      request("/rest/v1/rpc/transport_overrides", { method: "POST", body: {}, timeout: 30000 }),
      request("/rest/v1/rpc/public_site_settings", { method: "POST", body: {}, timeout: 30000 })
    ]);
  }

  function buildSnapshot() {
    return rawSnapshotParts().then(function (a) {
      var cats = a[0] || [], prices = a[1] || [], notices = a[2] || [], arts = a[3] || [];
      var rows = a[4] || [], fares = a[5] || [], overrides = a[6] || [], setRows = a[7] || [];
      var settings = {};
      setRows.forEach(function (r) { if (r && r.key) settings[r.key] = r.value; });
      var builtAt = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");

      var index = arts.map(function (art) {
        var entry = {};
        for (var k in art) {
          if (Object.prototype.hasOwnProperty.call(art, k) && k !== "body") entry[k] = art[k];
        }
        entry.__body = art.body || "";
        return entry;
      });

      return Promise.all(index.map(function (entry) {
        var body = entry.__body;
        delete entry.__body;
        if (!body) return Promise.resolve();
        var bytes = bytesOf({ slug: entry.slug, body: body });
        return sha16(bytes).then(function (h) {
          entry.file = "a-" + h + ".json";
          return { name: entry.file, bytes: bytes };
        });
      })).then(function (list) {
        var files = list.filter(Boolean);
        var site = {
          meta: { v: 1, builtAt: builtAt, prices: prices.length, categories: cats.length,
                  notices: notices.length, marketRows: rows.length },
          categories: cats, prices: prices, notices: notices,
          marketRows: rows, fares: fares, overrides: overrides, settings: settings
        };
        var news = { meta: { v: 1, builtAt: builtAt, articles: index.length }, articles: index };
        var siteBytes = bytesOf(site), newsBytes = bytesOf(news);
        return Promise.all([sha16(siteBytes), sha16(newsBytes)]).then(function (hs) {
          files.push({ name: "prices-" + hs[0] + ".json", bytes: siteBytes });
          files.push({ name: "news-" + hs[1] + ".json", bytes: newsBytes });
          var latest = { v: 1, builtAt: builtAt, prices: "prices-" + hs[0] + ".json",
                         news: "news-" + hs[1] + ".json",
                         counts: { prices: prices.length, categories: cats.length, notices: notices.length, articles: index.length } };
          files.push({ name: "latest.json", bytes: bytesOf(latest), short: true });
          return { files: files, latest: latest };
        });
      });
    });
  }

  function uploadSnapshotFile(f) {
    var tok = ses && ses.token;
    if (!tok) return Promise.reject(new Error("محتاج تسجيل دخول"));
    return fetch(cfg.apiUrl.replace(/\/+$/, "") + "/storage/v1/object/" + SNAP_BUCKET + "/" + f.name, {
      method: "POST",
      headers: {
        apikey: cfg.apiKey,
        Authorization: "Bearer " + tok,
        "Content-Type": "application/json",
        "x-upsert": "true",
        "cache-control": f.short ? "60" : "31536000"
      },
      body: f.bytes,
      cache: "no-store"
    }).then(function (r) {
      if (r.ok) return true;
      return r.text().then(function (t) { throw new Error(f.name + ": " + String(t || r.status).slice(0, 140)); });
    });
  }

  /* الملفات الكبيرة الأول، والمؤشر آخر واحد عشان الزوار مايشوفوش مؤشر لملف لسه مرفوعش */
  function publishSnapshot(built) {
    var files = built.files.slice().sort(function (x, y) { return (x.short ? 1 : 0) - (y.short ? 1 : 0); });
    var done = 0;
    return files.reduce(function (chain, f) {
      return chain.then(function () {
        return uploadSnapshotFile(f).then(function () { done++; });
      });
    }, Promise.resolve()).then(function () {
      forgetStatic();
      return { files: done, latest: built.latest };
    });
  }

  function snapshotInfo() {
    var base = staticBase();
    if (!base) return Promise.reject(new Error("مفيش مسار ملفات ثابتة في الإعدادات"));
    return fetch(base + ((STATIC && STATIC.pointer) || "latest.json"), { cache: "no-store", credentials: "omit" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (o) { return o || null; }, function () { return null; });
  }

  function loadCategoriesDb() {
    return request("/rest/v1/categories?select=id,name,sort&order=sort.asc", { timeout: 20000 })
      .then(function (rows) { return (rows || []).map(rowToCat); });
  }

  function loadCategories() {
    if (!staticOn()) return loadCategoriesDb();
    return staticSnap("prices").then(function (d) {
      if (!d || !d.categories) throw new Error("no categories");
      return d.categories.map(rowToCat);
    }, loadCategoriesDb);
  }

  function loadPricesDb() {
    return request("/rest/v1/prices?select=*&order=category.asc,sort.asc", { timeout: 20000 })
      .then(function (rows) { return (rows || []).map(rowToPrice); });
  }

  function loadPrices() {
    if (!staticOn()) return loadPricesDb();
    return staticSnap("prices").then(function (d) {
      if (!d || !d.prices) throw new Error("no prices");
      return d.prices.map(rowToPrice);
    }, loadPricesDb);
  }

  /* قراءة واحدة مشتركة في تحميل الصفحة: أكتر من جزء بيحتاج نفس الأسعار أو
     نفس الأخبار في نفس اللحظة (جدول الأسعار + سطر المحروقات في المواصلات،
     بلوك أخبار الرئيسية + قائمة الأخبار). الطلب المتكرر بيرجع نفس النتيجة
     بدل ما ينزل الشبكة تاني. أي كتابة بتفضّي المحفوظ، و"طازة" بيتخطاه. */
  var pricesValue = null, pricesPending = null;
  function pricesShared(fresh) {
    if (!fresh && pricesValue) return Promise.resolve(pricesValue);
    if (!fresh && pricesPending) return pricesPending;
    var p = loadPrices().then(function (rows) {
      pricesValue = rows;
      if (pricesPending === p) pricesPending = null;
      return rows;
    }, function (e) {
      if (pricesPending === p) pricesPending = null;
      throw e;
    });
    pricesPending = p;
    return p;
  }
  function forgetPrices() { pricesValue = null; pricesPending = null; }

  var artFeeds = Object.create(null);
  function articlesShared(o) {
    o = o || {};
    var kind = o.kind || "all", tag = o.tag || "";
    var offset = o.offset || 0, limit = o.limit || 12;
    var key = kind + "|" + tag + "|" + offset;
    var slot = artFeeds[key];
    if (slot && slot.limit >= limit) {
      if (slot.rows) return Promise.resolve(slot.rows.slice(0, limit));
      if (slot.pending) return slot.pending.then(function (rows) { return rows.slice(0, limit); });
    }
    var p = loadArticles({ kind: kind, tag: tag, limit: limit, offset: offset }).then(function (rows) {
      artFeeds[key] = { rows: rows, limit: limit };
      return rows;
    }, function (e) {
      if (artFeeds[key] && artFeeds[key].pending === p) delete artFeeds[key];
      throw e;
    });
    artFeeds[key] = { rows: null, limit: limit, pending: p };
    return p;
  }
  function forgetArticles() { artFeeds = Object.create(null); }

  function mapNotices(rows) {
    return (rows || []).map(function (r) {
      return { id: r.id, body: r.body, active: r.active !== false, createdAt: r.created_at };
    });
  }

  function loadNoticesDb(onlyActive) {
    var path = "/rest/v1/notices?select=id,body,active,created_at&order=created_at.desc&limit=20";
    if (onlyActive) path += "&active=eq.true";
    return request(path, { timeout: 20000 }).then(mapNotices);
  }

  function loadNotices(onlyActive) {
    if (!staticOn()) return loadNoticesDb(onlyActive);
    return staticSnap("prices").then(function (d) {
      if (!d || !d.notices) throw new Error("no notices");
      var rows = d.notices;
      if (onlyActive) rows = rows.filter(function (n) { return n.active !== false; });
      return mapNotices(rows);
    }, function () { return loadNoticesDb(onlyActive); });
  }

  function loadPublic(fresh) {
    return Promise.all([loadCategories(), pricesShared(fresh), loadNotices(true)]).then(function (a) {
      return { categories: a[0], prices: a[1], notices: a[2] };
    });
  }

  function loadAdminArticles() {
    if (!ses || !ses.token) return Promise.resolve([]);
    return request("/rest/v1/articles?select=id," + ART_COLS +
      "&order=published_at.desc&limit=200", { token: ses.token }).then(function (r) { return r || []; });
  }

  function saveArticle(row) {
    if (!ses || !ses.token) return Promise.reject(new Error("محتاج تسجيل دخول"));
    forgetArticles();
    var body = {
      slug: row.slug, title: row.title, summary: row.summary || "", body: row.body || "",
      image_url: row.image_url || null, source_name: row.source_name || "", source_url: row.source_url || "",
      kind: row.kind || "news", tags: row.tags || [], status: row.status || "draft",
      published_at: row.published_at || new Date().toISOString()
    };
    if (row.id) {
      return request("/rest/v1/articles?id=eq." + encodeURIComponent(row.id), {
        method: "PATCH", body: body, token: ses.token, prefer: "return=representation"
      }).then(function (r) { return (r && r[0]) || null; });
    }
    return request("/rest/v1/articles", {
      method: "POST", body: body, token: ses.token, prefer: "return=representation"
    }).then(function (r) { return (r && r[0]) || null; });
  }

  function deleteArticle(id) {
    if (!ses || !ses.token) return Promise.reject(new Error("محتاج تسجيل دخول"));
    forgetArticles();
    return request("/rest/v1/articles?id=eq." + encodeURIComponent(id), { method: "DELETE", token: ses.token });
  }

  function loadAdmin() {
    return Promise.all([loadCategories(), loadPrices(), loadNotices(false), loadAdminArticles()]).then(function (a) {
      return { categories: a[0], prices: a[1], notices: a[2], articles: a[3] };
    });
  }

  /* الأساس اللي لوحة التحكم محتاجاه أول ما تفتح: الأقسام والأسعار والإشعارات.
     الأخبار (‎~76 كيلوبايت لـ29 مقال) بتتجاب لوحدها بعد كده، عشان الصفحة
     متستناش أكبر رد في الشبكة قبل ما ترسم. */
  function loadAdminCore() {
    return Promise.all([loadCategories(), loadPrices(), loadNotices(false)]).then(function (a) {
      return { categories: a[0], prices: a[1], notices: a[2] };
    });
  }

  /* ---------- كتابة ---------- */

  function savePrice(p) {
    var row = priceToRow(p);
    forgetPrices();
    if (p.isNew) {
      return authed("/rest/v1/prices", { method: "POST", body: [row] }).then(function (r) {
        return r && r[0] ? rowToPrice(r[0]) : rowToPrice(row);
      });
    }
    return authed("/rest/v1/prices?id=eq." + q(p.id), { method: "PATCH", body: row }).then(function (r) {
      return r && r[0] ? rowToPrice(r[0]) : rowToPrice(row);
    });
  }

  function deletePrice(id) {
    forgetPrices();
    return authed("/rest/v1/prices?id=eq." + q(id), { method: "DELETE", prefer: "return=minimal" });
  }

  function saveCategory(c) {
    var row = { id: c.id, name: c.name, sort: c.sort == null ? 0 : Number(c.sort) };
    if (c.isNew) {
      return authed("/rest/v1/categories", { method: "POST", body: [row] }).then(function (r) {
        return r && r[0] ? rowToCat(r[0]) : rowToCat(row);
      });
    }
    return authed("/rest/v1/categories?id=eq." + q(c.id), { method: "PATCH", body: row }).then(function (r) {
      return r && r[0] ? rowToCat(r[0]) : rowToCat(row);
    });
  }

  function deleteCategory(id) {
    return authed("/rest/v1/categories?id=eq." + q(id), { method: "DELETE", prefer: "return=minimal" });
  }

  function createNotice(body) {
    return authed("/rest/v1/notices", { method: "POST", body: [{ body: body }] }).then(function (r) {
      var row = r && r[0] ? r[0] : {};
      return { id: row.id, body: row.body || body, active: row.active !== false, createdAt: row.created_at };
    });
  }

  function setNoticeActive(id, active) {
    return authed("/rest/v1/notices?id=eq." + q(id), { method: "PATCH", body: { active: !!active }, prefer: "return=minimal" });
  }

  function deleteNotice(id) {
    return authed("/rest/v1/notices?id=eq." + q(id), { method: "DELETE", prefer: "return=minimal" });
  }

  /* ---------- بلاغات الأسعار ---------- */

  /* الزائر بيضيف بلاغ بس: مفيش قراءة ومفيش تعديل من غير جلسة المشرف.
     مفيش أي بيانات شخصية هنا: الخط، الوسيلة، الأجرة، وملاحظة اختيارية. */
  function reportFare(p) {
    var body = {
      route_id: String((p && p.routeId) || "").slice(0, 60),
      from_place: String((p && p.from) || "").slice(0, 80),
      to_place: String((p && p.to) || "").slice(0, 80),
      mode: String((p && p.mode) || ""),
      fare: Number(p && p.fare),
      comment: String((p && p.comment) || "").slice(0, 200),
      hp: String((p && p.hp) || "")
    };
    if (p && p.trackReport) {
      var device = reportDevice();
      if (device) body.report_device = device;
    }
    return request("/rest/v1/price_reports", {
      method: "POST",
      body: body,
      prefer: "return=minimal",
      timeout: 12000
    });
  }

  function reportDevice() {
    var key = "egyprices-transport-report-device";
    var id = readLS(key);
    if (typeof id === "string" && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) return id;
    if (!window.crypto || !window.crypto.getRandomValues) return null;
    if (crypto.randomUUID) id = crypto.randomUUID();
    else {
      var b = crypto.getRandomValues(new Uint8Array(16));
      b[6] = (b[6] & 15) | 64;
      b[8] = (b[8] & 63) | 128;
      var hex = [].map.call(b, function (x) { return ("0" + x.toString(16)).slice(-2); }).join("");
      id = hex.slice(0, 8) + "-" + hex.slice(8, 12) + "-" + hex.slice(12, 16) + "-" + hex.slice(16, 20) + "-" + hex.slice(20);
    }
    writeLS(key, id);
    return readLS(key) === id ? id : null;
  }

  /* بلاغات المواصلات العامة: نفس الطلب بيتكرر مع كل رسمة للصفحة، فبنكاشه
     في الجلسة بدل ما يتبعت كل مرة (الرد صغير جدًا وأغلب الوقت فاضي). */
  var transportReportsCache = Object.create(null);
  function publicTransportReports(ids) {
    var key = (ids || []).join(",");
    if (transportReportsCache[key]) return Promise.resolve(transportReportsCache[key]);
    return request("/rest/v1/rpc/public_transport_reports", { method: "POST", body: { ids: ids }, timeout: 5500 })
      .then(function (r) {
        transportReportsCache[key] = r || [];
        return transportReportsCache[key];
      });
  }

  /* الأسعار السوقية المعتمدة — عامة ومفيهاش أي بيانات عن اللي بلّغ. */
  function loadMarketFaresDb() {
    return request("/rest/v1/market_fares?select=route_id,mode,fare,report_count,checked_on&active=is.true&order=checked_on.desc&limit=500", {
      timeout: 12000
    }).then(function (r) { return r || []; });
  }

  function loadMarketFares() {
    if (!staticOn()) return loadMarketFaresDb();
    return staticSnap("prices").then(function (d) {
      if (!d || !d.fares) throw new Error("no fares");
      return d.fares;
    }, loadMarketFaresDb);
  }

  function adminPriceReports() {
    return authed("/rest/v1/rpc/admin_price_reports", { method: "POST", body: {} }).then(function (r) { return r || []; });
  }

  function approveReport(id) {
    return authed("/rest/v1/rpc/approve_price_report", { method: "POST", body: { p_id: String(id) } });
  }

  function rejectReport(id) {
    return authed("/rest/v1/rpc/reject_price_report", { method: "POST", body: { p_id: String(id) } });
  }

  /* ---------- بلاغات أسعار المنتجات («دفعت كام؟») ---------- */

  /* الزائر بيضيف بلاغ بس: مفيش قراءة ولا تعديل من غير جلسة المشرف.
     مفيش أي بيانات شخصية: اسم المنتج، اللي دفعه، محافظة اختيارية، وملاحظة اختيارية. */
  function reportPriceRow(p) {
    var body = {
      price_id: String((p && p.priceId) || "").slice(0, 60),
      paid: Number(p && p.paid),
      gov: String((p && p.gov) || "").slice(0, 40) || null,
      comment: String((p && p.comment) || "").slice(0, 200) || null,
      hp: String((p && p.hp) || "")
    };
    var dev = reportDevice();
    if (dev) body.report_device = dev;
    return request("/rest/v1/price_row_reports", {
      method: "POST",
      body: body,
      prefer: "return=minimal",
      timeout: 12000
    });
  }

  /* الأسعار المعتمدة اللي بيشوفها الزوار كـ«سعر بلغ عنه المستخدم» — عامة ومفيهاش بيانات عن اللي بلّغ. */
  function loadMarketPriceRowsDb() {
    return request("/rest/v1/market_price_rows?select=price_id,paid,report_count,checked_on&active=is.true&order=checked_on.desc&limit=500", {
      timeout: 12000
    }).then(function (r) { return r || []; });
  }

  function loadMarketPriceRows() {
    if (!staticOn()) return loadMarketPriceRowsDb();
    return staticSnap("prices").then(function (d) {
      if (!d || !d.marketRows) throw new Error("no marketRows");
      return d.marketRows;
    }, loadMarketPriceRowsDb);
  }

  function adminPriceRowReports() {
    return authed("/rest/v1/rpc/price_row_admin_reports", { method: "POST", body: {} }).then(function (r) { return r || []; });
  }

  function approvePriceRowReport(id) {
    return authed("/rest/v1/rpc/approve_price_row_report", { method: "POST", body: { p_id: String(id) } });
  }

  function rejectPriceRowReport(id) {
    return authed("/rest/v1/rpc/reject_price_row_report", { method: "POST", body: { p_id: String(id) } });
  }

  /* ---------- الدعم ---------- */

  /* الزائر بيبعت رسالة دعم بس: مفيش قراءة ولا تعديل من غير جلسة المشرف.
     مفيش أي بيانات شخصية إجبارية: نص الرسالة، ووسيلة تواصل اختيارية. */
  var SUP_BUCKET = "support-attachments";
  var SUP_MAX = 5 * 1024 * 1024;

  /* رفع مرفق دعم: الزائر بيرفع على البكت من غير تسجيل دخول.
     السياسة في التخزين بتسمح بالإضافة بس — مفيش قراءة ولا قايمة ولا تعديل للزائر. */
  function uploadSupportFile(file, path) {
    if (!file) return Promise.reject(new Error("ملف فاضي"));
    if (file.size > SUP_MAX) return Promise.reject(new Error("الملف أكبر من 5 ميجا"));
    var headers = {
      apikey: cfg.apiKey,
      "Content-Type": file.type || "application/octet-stream",
      "x-upsert": "false",
      "cache-control": "3600"
    };
    if (ses && ses.token) headers.Authorization = "Bearer " + ses.token;
    return fetch(cfg.apiUrl.replace(/\/+$/, "") + "/storage/v1/object/" + SUP_BUCKET + "/" + path, {
      method: "POST",
      headers: headers,
      body: file,
      cache: "no-store"
    }).then(function (r) {
      if (!r.ok) {
        return r.text().then(function (t) {
          throw new Error("رفع المرفق فشل: " + String(t || ("HTTP " + r.status)).slice(0, 160));
        });
      }
      return { path: path, mime: file.type || "", size: file.size };
    });
  }

  /* رابط موقّع للمشرف بس: الزائر مش قادر يقرا أي ملف في البكت. */
  function signSupportFile(path) {
    var tok = ses && ses.token;
    if (!tok) return Promise.reject(new Error("مش مسجل دخول"));
    return request("/storage/v1/object/sign/" + SUP_BUCKET + "/" + encodeURI(path), {
      method: "POST",
      token: tok,
      body: { expiresIn: 3600 }
    }).then(function (r) {
      var u = (r && (r.signedURL || r.signedUrl)) || "";
      return cfg.apiUrl.replace(/\/+$/, "") + "/storage/v1" + u;
    });
  }

  function sendSupport(p) {
    var atts = Array.isArray(p && p.attachments) ? p.attachments.slice(0, 4) : [];
    return request("/rest/v1/support_messages", {
      method: "POST",
      body: {
        body: String((p && p.body) || "").slice(0, 1000),
        reply_to: String((p && p.replyTo) || "").slice(0, 120),
        hp: String((p && p.hp) || ""),
        attachments: atts
      },
      prefer: "return=minimal",
      timeout: 20000
    });
  }

  function adminSupport() {
    return authed("/rest/v1/rpc/admin_support_messages", { method: "POST", body: {} })
      .then(function (r) { return r || []; });
  }

  function setSupportRead(id, read) {
    return authed("/rest/v1/rpc/set_support_read", { method: "POST", body: { p_id: String(id), p_read: !!read } });
  }

  function deleteSupport(id) {
    return authed("/rest/v1/rpc/delete_support_message", { method: "POST", body: { p_id: String(id) } });
  }

  /* ---------- خطوط المواصلات ---------- */

  /* القراءة العامة: أي حد بيشوف التعديلات اللي المشرف عملها على الخطوط. */
  function transportOverridesDb() {
    return request("/rest/v1/rpc/transport_overrides", { method: "POST", body: {}, timeout: 12000 })
      .then(function (r) { return r || []; });
  }

  function transportOverrides() {
    if (!staticOn()) return transportOverridesDb();
    return staticSnap("prices").then(function (d) {
      if (!d || !d.overrides) throw new Error("no overrides");
      return d.overrides;
    }, transportOverridesDb);
  }

  function saveTransport(id, gov, body) {
    return authed("/rest/v1/rpc/admin_transport_upsert", {
      method: "POST",
      body: { p_id: String(id), p_gov: String(gov || ""), p_body: body }
    });
  }

  function deleteTransport(id) {
    return authed("/rest/v1/rpc/admin_transport_delete", { method: "POST", body: { p_id: String(id) } });
  }

  /* ---------- إعدادات الموقع (أزرار وأقسام) ---------- */

  function loadSiteSettingsDb() {
    return request("/rest/v1/rpc/public_site_settings", { method: "POST", body: {}, timeout: 8000 })
      .then(function (r) {
        var out = {};
        (r || []).forEach(function (row) { if (row && row.key) out[row.key] = row.value; });
        return out;
      });
  }

  function loadSiteSettings() {
    if (!staticOn()) return loadSiteSettingsDb();
    return staticSnap("prices").then(function (d) {
      if (!d || !d.settings) throw new Error("no settings");
      return d.settings;
    }, loadSiteSettingsDb);
  }

  function saveSiteSetting(key, value) {
    return authed("/rest/v1/rpc/admin_site_setting_upsert", {
      method: "POST",
      body: { p_key: String(key), p_value: value == null ? null : String(value) }
    });
  }

  /* تعديلات القطارات: قراءة عامة + كتابة للمشرف */
  function railwayOverridesDb() {
    return request("/rest/v1/rpc/railway_overrides", { method: "POST", body: {}, timeout: 12000 })
      .then(function (r) { return r || []; });
  }

  function railwayOverrides() {
    if (!staticOn()) return railwayOverridesDb();
    return staticSnap("prices").then(function (d) {
      if (!d || !d.railway) throw new Error("no railway");
      return d.railway;
    }, railwayOverridesDb);
  }

  /* تعديل رقم في القطارات: نفس شكل تعديل خطوط المواصلات */
  function saveRailwayOverride(id, gov, body) {
    return authed("/rest/v1/rpc/admin_railway_upsert", {
      method: "POST",
      body: { p_id: String(id), p_gov: String(gov || ""), p_body: body }
    });
  }

  return {
    configured: configured,
    config: config,
    setConfig: setConfig,
    resetConfig: resetConfig,
    signIn: signIn,
    signUp: signUp,
    adoptSession: adoptSession,
    resendConfirmation: resendConfirmation,
    loadArticles: loadArticles,
    loadArticle: loadArticle,
    loadAdminArticles: loadAdminArticles,
    saveArticle: saveArticle,
    deleteArticle: deleteArticle,
    signOut: signOut,
    session: session,
    me: me,
    changePassword: changePassword,
    adminList: adminList,
    adminAdd: adminAdd,
    adminRemove: adminRemove,
    isAdmin: isAdmin,
    refreshAdmin: refreshAdmin,
    adminKnown: adminKnown,
    adminFailed: adminFailed,
    ensure: ensure,
    retriable: retriable,
    loadPublic: loadPublic,
    pricesShared: pricesShared,
    articlesShared: articlesShared,
    forgetPrices: forgetPrices,
    forgetStatic: forgetStatic,
    buildSnapshot: buildSnapshot,
    publishSnapshot: publishSnapshot,
    snapshotInfo: snapshotInfo,
    forgetArticles: forgetArticles,
    loadAdmin: loadAdmin,
    loadAdminCore: loadAdminCore,
    loadPrices: loadPrices,
    loadNotices: loadNotices,
    savePrice: savePrice,
    deletePrice: deletePrice,
    saveCategory: saveCategory,
    deleteCategory: deleteCategory,
    createNotice: createNotice,
    setNoticeActive: setNoticeActive,
    deleteNotice: deleteNotice,
    reportFare: reportFare,
    publicTransportReports: publicTransportReports,
    reportPriceRow: reportPriceRow,
    loadMarketPriceRows: loadMarketPriceRows,
    adminPriceRowReports: adminPriceRowReports,
    approvePriceRowReport: approvePriceRowReport,
    rejectPriceRowReport: rejectPriceRowReport,
    loadMarketFares: loadMarketFares,
    adminPriceReports: adminPriceReports,
    transportOverrides: transportOverrides,
    saveTransport: saveTransport,
    deleteTransport: deleteTransport,
    approveReport: approveReport,
    rejectReport: rejectReport,
    sendSupport: sendSupport,
    uploadSupportFile: uploadSupportFile,
    signSupportFile: signSupportFile,
    adminSupport: adminSupport,
    setSupportRead: setSupportRead,
    deleteSupport: deleteSupport,
    loadSiteSettings: loadSiteSettings,
    saveSiteSetting: saveSiteSetting,
    railwayOverrides: railwayOverrides,
    saveRailwayOverride: saveRailwayOverride
  };
})();
