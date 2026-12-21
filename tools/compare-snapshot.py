#!/usr/bin/env python3
"""يقارن ملف latest.json اللي على الموقع دلوقتي باللي لسه مبني.
لو أسماء ملفات الإصدار (prices/news) اتغيرت يبقى المحتوى اتغير.
بيطبع changed=true أو changed=false، ولو اشتغل على GitHub بيكتبها في $GITHUB_OUTPUT."""
import json, os, sys, urllib.request

def load(p):
    try:
        if p.startswith("http"):
            with urllib.request.urlopen(p, timeout=20) as r:
                return json.loads(r.read().decode())
        with open(p, encoding="utf-8") as f:
            return json.load(f)
    except Exception as e:
        print("compare: مش قادر أقرا %s (%s) — هعتبرها متغيرة" % (p, e))
        return None

def main(live_ref, built_path):
    live = load(live_ref)
    built = load(built_path)
    if not built:
        print("compare: الملف المبني مش موجود")
        sys.exit(1)
    force = str(os.environ.get("FORCE", "")).lower() in ("1", "true", "yes")
    changed = force or (live or {}).get("prices") != built.get("prices") \
              or (live or {}).get("news") != built.get("news")
    print("live :", (live or {}).get("prices"), (live or {}).get("news"))
    print("built:", built.get("prices"), built.get("news"))
    print("changed=%s%s" % (str(changed).lower(), " (force)" if force else ""))
    out = os.environ.get("GITHUB_OUTPUT")
    if out:
        with open(out, "a", encoding="utf-8") as f:
            f.write("changed=%s\n" % str(changed).lower())

if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
