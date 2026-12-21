#!/usr/bin/env python3
"""يبني snapshot الموقع (أسعار + أخبار) من Supabase ويكتب الملفات في مجلد."""
import hashlib, json, sys, os, gzip, urllib.request, datetime

U = os.environ.get("SUPABASE_URL", "https://iygnolpkrfhzixebfqch.supabase.co").rstrip("/")
K = os.environ.get("SUPABASE_KEY", "sb_publishable_bLJFT8wTFXlb4jtBwLPM6w_7qkoAlAj")

def get(path):
    req = urllib.request.Request(U + path, headers={"apikey": K, "Accept-Encoding": "gzip"})
    with urllib.request.urlopen(req, timeout=60) as r:
        raw = r.read()
        if r.headers.get("Content-Encoding") == "gzip":
            raw = gzip.decompress(raw)
        return json.loads(raw.decode())

def get_rpc(fn, body):
    data = json.dumps(body or {}).encode()
    req = urllib.request.Request(U + "/rest/v1/rpc/" + fn, data=data,
                                 headers={"apikey": K, "Content-Type": "application/json", "Accept-Encoding": "gzip"})
    with urllib.request.urlopen(req, timeout=60) as r:
        raw = r.read()
        if r.headers.get("Content-Encoding") == "gzip":
            raw = gzip.decompress(raw)
        return json.loads(raw.decode())


def dump(obj):
    return json.dumps(obj, ensure_ascii=False, separators=(",", ":")).encode()

def gz(b):
    return len(gzip.compress(b, 9))

def main(outdir):
    cats = get("/rest/v1/categories?select=id,name,sort&order=sort.asc")
    prices = get("/rest/v1/prices?select=*&order=category.asc,sort.asc")
    notices = get("/rest/v1/notices?select=id,body,active,created_at&order=created_at.desc&limit=20&active=eq.true")
    arts = get("/rest/v1/articles?select=id,slug,title,summary,body,image_url,source_name,source_url,kind,tags,status,published_at&status=eq.published&order=published_at.desc&limit=100")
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

    # كل مقال لوحده: القايمة بتنزل من غير نص المقال، والنص بيتنزّل لما حد يفتح المقال بس.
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

    # الـhash بيتحسب على المحتوى بس (من غير builtAt)، عشان لو المحتوى ما اتغيرش
    # يبقى نفس اسم الملف ومفيش أي تنزيل جديد على الأجهزة.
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
    print("prices-%s.json  raw=%d  gz=%d" % (sh, len(sb), gz(sb)))
    print("news-%s.json    raw=%d  gz=%d" % (nh, len(nb), gz(nb)))
    print("latest.json      raw=%d  gz=%d" % (len(lb), gz(lb)))
    arts_gz = [gz(v) for k, v in files.items() if k.startswith("a-")]
    if arts_gz:
        print("article files: %d files, gz each avg=%d max=%d" % (len(arts_gz), sum(arts_gz)//len(arts_gz), max(arts_gz)))
    print("FIRST VISIT gz (pointer+prices+news) = %d bytes" % (gz(sb) + gz(nb) + gz(lb)))
    print("ONE ARTICLE gz extra = %d bytes" % (sum(arts_gz)//len(arts_gz) if arts_gz else 0))

if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "data")
