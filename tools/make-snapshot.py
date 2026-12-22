#!/usr/bin/env python3
"""يبني snapshot الموقع (أسعار + أخبار) من Supabase ويكتب الملفات في مجلد.

سحب incremental: الجداول الكبيرة (prices / articles) بتتقاس ببصمة صغيرة الأول
(max updated_at + عدد الصفوف)، ولو البصمة ما اتغيرتش بنعيد استخدام آخر نسخة
محفوظة في كاش محلي بدل ما نسحب الجدول كله. الجداول الصغيرة (categories،
notices، market_*) بتتسحب كل مرة لأنها أقل من كيلو بايت.
"""
import hashlib, json, sys, os, gzip, urllib.request, datetime

U = os.environ.get("SUPABASE_URL", "https://iygnolpkrfhzixebfqch.supabase.co").rstrip("/")
K = os.environ.get("SUPABASE_KEY", "sb_publishable_bLJFT8wTFXlb4jtBwLPM6w_7qkoAlAj")
STATE = os.environ.get("SNAPSHOT_STATE", os.path.join(os.path.dirname(os.path.abspath(__file__)), ".snapshot-cache.json"))
FORCE = str(os.environ.get("SNAPSHOT_FORCE", "")).lower() in ("1", "true", "yes")

BYTES = {"download": 0, "wire": 0}

def _open(req, timeout=60):
    with urllib.request.urlopen(req, timeout=timeout) as r:
        raw = r.read()
        BYTES["wire"] += len(raw)
        if r.headers.get("Content-Encoding") == "gzip":
            raw = gzip.decompress(raw)
        BYTES["download"] += len(raw)
        return r, raw

def get(path, headers=None):
    h = {"apikey": K, "Accept-Encoding": "gzip"}
    h.update(headers or {})
    r, raw = _open(urllib.request.Request(U + path, headers=h))
    return json.loads(raw.decode())

def get_with_headers(path, headers=None):
    h = {"apikey": K, "Accept-Encoding": "gzip"}
    h.update(headers or {})
    r, raw = _open(urllib.request.Request(U + path, headers=h))
    body = json.loads(raw.decode()) if raw.strip() else None
    return body, dict(r.headers)

def get_rpc(fn, body):
    data = json.dumps(body or {}).encode()
    req = urllib.request.Request(U + "/rest/v1/rpc/" + fn, data=data,
                                 headers={"apikey": K, "Content-Type": "application/json", "Accept-Encoding": "gzip"})
    r, raw = _open(req)
    return json.loads(raw.decode())


def dump(obj):
    return json.dumps(obj, ensure_ascii=False, separators=(",", ":")).encode()

def gz(b):
    return len(gzip.compress(b, 9))

def load_state():
    try:
        with open(STATE, encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return {}

def save_state(st):
    try:
        os.makedirs(os.path.dirname(STATE) or ".", exist_ok=True)
        with open(STATE, "w", encoding="utf-8") as f:
            json.dump(st, f, ensure_ascii=False)
    except Exception as e:
        print("state: مش قادر أكتب الكاش (%s)" % e)

def count_rows(table):
    try:
        _, hd = get_with_headers("/rest/v1/%s?select=id&limit=0" % table,
                                 {"Prefer": "count=exact", "Range-Unit": "items", "Range": "0-0"})
        cr = hd.get("Content-Range") or ""
        return cr.split("/")[-1] if "/" in cr else None
    except Exception:
        return None

def probe_updated_at(table, col="updated_at"):
    """بصمة للأجد الجداول اللي فيها updated_at بتتحدث بمشغّل: آخر قيمة + عدد الصفوف."""
    try:
        last = get("/rest/v1/%s?select=%s&order=%s.desc.nullslast&limit=1" % (table, col, col))
        mx = (last[0].get(col) if last else None)
    except Exception:
        return None
    return {"max": mx, "count": count_rows(table)}

def probe_fingerprint(table, cols):
    """بصمة للجداول اللي updated_at فيها مش بيتحدث (زي prices):
    بنسحب أعمدة صغيرة بس ونعمل hash — أقل من 2 كيلو مضغوط بدل الجدول كله."""
    try:
        rows = get("/rest/v1/%s?select=%s&order=id.asc" % (table, cols))
    except Exception:
        return None
    fp = hashlib.sha256(dump(rows)).hexdigest()[:16]
    return {"fp": fp, "count": len(rows)}

def fetch_cached(state, table, path, probe_fn):
    """لو البصمة زي آخر مرة، نرجع الصفوف المحفوظة؛ غير كده نسحب الجدول كله."""
    if FORCE:
        rows = get(path)
        print("%-18s سحب كامل (force من التنبيه): %d صف" % (table, len(rows)))
        state[table] = {"probe": probe_fn(), "rows": rows}
        return rows
    p = probe_fn()
    cached = state.get(table) or {}
    if p and cached.get("probe") == p and isinstance(cached.get("rows"), list):
        print("%-18s probe unchanged (%s) — من الكاش" % (table, p))
        return cached["rows"]
    rows = get(path)
    print("%-18s سحب كامل: %d صف (probe=%s)" % (table, len(rows), p))
    state[table] = {"probe": p, "rows": rows}
    return rows

def main(outdir):
    state = load_state()
    cats = get("/rest/v1/categories?select=id,name,sort&order=sort.asc")
    prices = fetch_cached(state, "prices", "/rest/v1/prices?select=*&order=category.asc,sort.asc",
                          lambda: probe_fingerprint("prices", "id,value"))
    notices = get("/rest/v1/notices?select=id,body,active,created_at&order=created_at.desc&limit=20&active=eq.true")
    arts = fetch_cached(state, "articles", "/rest/v1/articles?select=id,slug,title,summary,body,image_url,source_name,source_url,kind,tags,status,published_at&status=eq.published&order=published_at.desc&limit=100",
                        lambda: probe_updated_at("articles"))
    rows = get("/rest/v1/market_price_rows?select=price_id,paid,report_count,checked_on&active=is.true&order=checked_on.desc&limit=500")
    fares = get("/rest/v1/market_fares?select=route_id,mode,fare,report_count,checked_on&active=is.true&order=checked_on.desc&limit=500")
    overrides = get_rpc("transport_overrides", {})
    railway = get_rpc("railway_overrides", {})
    settings = get_rpc("public_site_settings", {})
    settings_obj = {}
    for row in (settings or []):
        if row and row.get("key"):
            settings_obj[row["key"]] = row.get("value")

    built = datetime.datetime.now(datetime.timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")

    files = {}
    index = []
    for a in arts:
        body = a.get("body") or ""
        entry = {k: v for k, v in a.items() if k != "body"}
        if body:
            ab = dump({"slug": a.get("slug"), "body": body})
            ah = hashlib.sha256(ab).hexdigest()[:16]
            name = "a-%s.json" % ah
            files[name] = ab
            entry["file"] = name
        index.append(entry)

    site_body = {"categories": cats, "prices": prices, "notices": notices,
                 "marketRows": rows, "settings": settings_obj,
                 "fares": fares, "overrides": overrides, "railway": railway}
    news_body = {"articles": index}
    sh = hashlib.sha256(dump(site_body)).hexdigest()[:16]
    nh = hashlib.sha256(dump(news_body)).hexdigest()[:16]

    site = {"meta": {"v": 1, "builtAt": built, "prices": len(prices), "categories": len(cats),
                     "notices": len(notices), "marketRows": len(rows)}}
    site.update(site_body)
    news = {"meta": {"v": 1, "builtAt": built, "articles": len(index)}}
    news.update(news_body)

    sb, nb = dump(site), dump(news)
    files["prices-%s.json" % sh] = sb
    files["news-%s.json" % nh] = nb
    latest = {"v": 1, "builtAt": built, "prices": "prices-%s.json" % sh, "news": "news-%s.json" % nh,
              "counts": {"prices": len(prices), "categories": len(cats), "notices": len(notices), "articles": len(index)}}
    lb = dump(latest)

    os.makedirs(outdir, exist_ok=True)
    for name, body in files.items():
        with open(os.path.join(outdir, name), "wb") as f:
            f.write(body)
    with open(os.path.join(outdir, "latest.json"), "wb") as f:
        f.write(lb)
    save_state(state)
    print("prices-%s.json  raw=%d  gz=%d" % (sh, len(sb), gz(sb)))
    print("news-%s.json    raw=%d  gz=%d" % (nh, len(nb), gz(nb)))
    print("latest.json      raw=%d  gz=%d" % (len(lb), gz(lb)))
    arts_gz = [gz(v) for k, v in files.items() if k.startswith("a-")]
    if arts_gz:
        print("article files: %d files, gz each avg=%d max=%d" % (len(arts_gz), sum(arts_gz)//len(arts_gz), max(arts_gz)))
    print("FIRST VISIT gz (pointer+prices+news) = %d bytes" % (gz(sb) + gz(nb) + gz(lb)))
    print("ONE ARTICLE gz extra = %d bytes" % (sum(arts_gz)//len(arts_gz) if arts_gz else 0))
    print("DOWNLOAD bytes = %d (%.1f KB) — wire (gzip) = %d (%.1f KB)" % (BYTES["download"], BYTES["download"] / 1024.0, BYTES["wire"], BYTES["wire"] / 1024.0))

if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "data")
