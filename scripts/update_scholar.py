#!/usr/bin/env python3
"""Fetch Google Scholar profile data into assets/data/scholar.json.

Reads the Scholar user ID from assets/data/site.json ("scholar_id"). If it is
empty the script prints a message and exits 0 without touching anything.

Uses the `scholarly` package (pip install scholarly). Google Scholar
frequently blocks automated clients (captcha / HTTP 429); on ANY error the
existing scholar.json is kept and the script exits 0 with a warning, so the
scheduled GitHub Action never fails because of Scholar. Failures are still
made visible: on GitHub Actions the script emits a ::warning:: annotation and
writes the outcome to the job summary ($GITHUB_STEP_SUMMARY).

Google Scholar often blocks GitHub-hosted runner IPs. To route requests through
a proxy, set the environment variable SCRAPER_API_KEY (a ScraperAPI key; in the
workflow it comes from the repository secret of the same name). Without it the
script connects directly. If the Action keeps getting blocked, run this script
locally and commit assets/data/scholar.json yourself.

Usage:
    python scripts/update_scholar.py                 # update scholar.json
    python scripts/update_scholar.py --add-missing   # also append Scholar papers
                                                     # missing from publications.json
"""
import argparse
import datetime as _dt
import json
import os
import re
import sys
import unicodedata

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "assets", "data")
SITE_JSON = os.path.join(DATA, "site.json")
SCHOLAR_JSON = os.path.join(DATA, "scholar.json")
PUBS_JSON = os.path.join(DATA, "publications.json")


IN_ACTIONS = os.environ.get("GITHUB_ACTIONS") == "true"


def warn(msg):
    print("WARNING: " + msg, file=sys.stderr)
    if IN_ACTIONS:
        # GitHub annotation: shows up on the run page even though the job is green.
        print("::warning title=Google Scholar update::" + msg.replace("\n", " "))


def summary(msg):
    """Append a line to the GitHub Actions job summary (no-op elsewhere)."""
    path = os.environ.get("GITHUB_STEP_SUMMARY")
    if not path:
        return
    try:
        with open(path, "a", encoding="utf-8") as fh:
            fh.write(msg + "\n")
    except OSError:
        pass


def setup_proxy(scholarly):
    """Use ScraperAPI if SCRAPER_API_KEY is set; otherwise connect directly."""
    key = (os.environ.get("SCRAPER_API_KEY") or "").strip()
    if not key:
        print("No SCRAPER_API_KEY set; connecting to Google Scholar directly.")
        return
    from scholarly import ProxyGenerator
    pg = ProxyGenerator()
    if not pg.ScraperAPI(key):
        raise RuntimeError("ScraperAPI proxy could not be initialised (check SCRAPER_API_KEY)")
    scholarly.use_proxy(pg)
    print("Using ScraperAPI proxy for Google Scholar requests.")


def load_json(path, default):
    try:
        with open(path, encoding="utf-8") as fh:
            return json.load(fh)
    except (OSError, ValueError):
        return default


def write_json(path, data):
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8", newline="\n") as fh:
        json.dump(data, fh, indent=2, ensure_ascii=False)
        fh.write("\n")
    os.replace(tmp, path)


def norm_title(s):
    s = unicodedata.normalize("NFKD", str(s or "")).lower()
    return re.sub(r"[^a-z0-9]+", " ", s).strip()


def to_int(v):
    try:
        return int(v)
    except (TypeError, ValueError):
        return None


def to_year(v):
    y = to_int(v)
    return y if y and 1900 < y < 2200 else None


def fetch(scholar_id):
    """Return the scholar.json payload (dict). Raises on any failure."""
    from scholarly import scholarly  # imported lazily so the no-op path needs no deps

    setup_proxy(scholarly)
    author = scholarly.search_author_id(scholar_id)
    author = scholarly.fill(author, sections=["basics", "indices", "counts", "publications"])

    cites_per_year = author.get("cites_per_year") or {}
    profile = {
        "name": author.get("name") or "",
        "affiliation": author.get("affiliation") or "",
        "citedby": to_int(author.get("citedby")),
        "hindex": to_int(author.get("hindex")),
        "i10index": to_int(author.get("i10index")),
        "cites_per_year": {str(k): to_int(v) for k, v in sorted(cites_per_year.items(), key=lambda kv: int(kv[0]))},
    }

    pubs = []
    for p in author.get("publications") or []:
        bib = p.get("bib") or {}
        title = (bib.get("title") or "").strip()
        if not title:
            continue
        pubs.append({
            "title": title,
            "year": to_year(bib.get("pub_year")),
            "venue": (bib.get("citation") or bib.get("venue") or bib.get("journal") or "").strip(),
            "num_citations": to_int(p.get("num_citations")) or 0,
            "author_pub_id": p.get("author_pub_id") or "",
            "pub_url": p.get("pub_url") or "",
        })
    pubs.sort(key=lambda x: (-(x["year"] or 0), x["title"].lower()))

    if not pubs and profile["citedby"] is None:
        raise RuntimeError("Scholar returned an empty profile (possibly blocked)")

    return {
        "scholar_id": scholar_id,
        "fetched_at": _dt.datetime.now(_dt.timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z"),
        "profile": profile,
        "publications": pubs,
    }


def guess_type(venue):
    v = (venue or "").lower()
    if "arxiv" in v or "preprint" in v or "biorxiv" in v or "ssrn" in v:
        return "preprint"
    if re.search(r"conference|proceedings|symposium|workshop|congress|\bconf\b|miccai|ijcnn|isbi|icassp|cvpr|iccv|eccv|neurips|icml|iclr|aaai|ijcai|acl|emnlp|naacl", v):
        return "conference"
    return "journal"


def add_missing(payload):
    pubs = load_json(PUBS_JSON, None)
    if not isinstance(pubs, list):
        warn("publications.json missing or invalid; skipping --add-missing")
        return 0
    known = {norm_title(p.get("title")) for p in pubs}
    ids = {p.get("id") for p in pubs}
    added = 0
    for sp in payload.get("publications", []):
        key = norm_title(sp["title"])
        if not key or key in known:
            continue
        n = 1
        while "scholar%d" % n in ids:
            n += 1
        new_id = "scholar%d" % n
        ids.add(new_id)
        known.add(key)
        item = {
            "id": new_id,
            "title": sp["title"],
            "authors": [],
            "venue": sp.get("venue") or "",
            "venue_short": "",
            "year": sp.get("year"),
            "type": guess_type(sp.get("venue")),
            "status": "published",
            "links": {"paper": sp["pub_url"]} if sp.get("pub_url") else {},
            "tags": [],
        }
        pubs.append(item)
        added += 1
        print("  + added: %s" % sp["title"])
    if added:
        write_json(PUBS_JSON, pubs)
    print("--add-missing: %d paper(s) appended to publications.json" % added)
    return added


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--add-missing", action="store_true",
                    help="append Scholar papers not already in publications.json (default: off)")
    args = ap.parse_args(argv)

    site = load_json(SITE_JSON, {})
    scholar_id = str((site or {}).get("scholar_id") or "").strip()
    if not scholar_id:
        print("No scholar_id set in assets/data/site.json - nothing to do.")
        summary("Google Scholar update skipped: no `scholar_id` set in `assets/data/site.json`.")
        return 0

    print("Fetching Google Scholar profile %s ..." % scholar_id)
    try:
        payload = fetch(scholar_id)
    except Exception as exc:  # captcha, network, parse errors, missing package ...
        warn("could not fetch Google Scholar data (%s: %s); keeping existing scholar.json"
             % (type(exc).__name__, exc))
        summary("**Google Scholar fetch FAILED** (`%s`): %s. Existing `scholar.json` kept. "
                "Scholar may be blocking the runner; set the `SCRAPER_API_KEY` secret or run "
                "`python scripts/update_scholar.py` locally and commit the result." % (type(exc).__name__, exc))
        return 0

    old = load_json(SCHOLAR_JSON, {})
    strip = lambda d: {k: v for k, v in d.items() if k != "fetched_at"}
    if isinstance(old, dict) and strip(old) == strip(payload):
        # Keep the file (and its fetched_at) untouched so the Action does not
        # create an empty weekly commit when nothing on Scholar changed.
        print("Scholar data unchanged; not rewriting scholar.json.")
        summary("Google Scholar fetched OK; data unchanged.")
    else:
        try:
            write_json(SCHOLAR_JSON, payload)
        except OSError as exc:
            warn("could not write scholar.json (%s)" % exc)
            return 0
        prof = payload["profile"]
        line = ("Wrote scholar.json: %d publications, %s citations, h-index %s, i10 %s"
                % (len(payload["publications"]), prof["citedby"], prof["hindex"], prof["i10index"]))
        print(line)
        summary("Google Scholar fetched OK. " + line)

    if args.add_missing:
        try:
            add_missing(payload)
        except Exception as exc:
            warn("--add-missing failed (%s); publications.json left unchanged" % exc)
    return 0


if __name__ == "__main__":
    sys.exit(main())
