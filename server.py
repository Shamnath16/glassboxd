#!/usr/bin/env python3
"""
Glassboxd Local Server (Zero external dependencies — Python 3 stdlib only)
Serves the AMOLED Liquid Glass PWA and provides CORS-free local proxies for:
  - /api/letterboxd-rss?username=<user>  (Official public Letterboxd RSS feed)
  - /api/import-zip                      (Official Letterboxd ZIP export parser)
  - /api/artwork?title=...&year=...      (Free Apple iTunes movie poster lookup)
  - /api/tmdb?path=...                   (TMDB API v3/v4 proxy with user key)
"""

import csv
import html
import io
import json
import os
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
import zipfile
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
PUBLIC_DIR = BASE_DIR / "public"
ARTWORK_CACHE: dict[str, dict] = {}

USER_AGENT = "GlassboxdCompanion/1.0 (+https://localhost)"


def json_response(handler: SimpleHTTPRequestHandler, status: int, payload: dict):
    body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    handler.send_response(status)
    handler.send_header("Content-Type", "application/json; charset=utf-8")
    handler.send_header("Content-Length", str(len(body)))
    handler.send_header("Cache-Control", "no-store")
    handler.send_header("Access-Control-Allow-Origin", "*")
    handler.end_headers()
    handler.wfile.write(body)


def fetch_url(url: str, headers: dict | None = None, timeout: int = 12) -> tuple[int, bytes, str]:
    req_headers = {"User-Agent": USER_AGENT}
    if headers:
        req_headers.update(headers)
    req = urllib.request.Request(url, headers=req_headers)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        content_type = resp.headers.get("Content-Type", "")
        return resp.status, resp.read(), content_type


def parse_letterboxd_rss(xml_bytes: bytes, username: str) -> dict:
    root = ET.fromstring(xml_bytes)
    channel = root.find("channel")
    if channel is None:
        raise ValueError("Invalid RSS feed structure")

    ns = {
        "letterboxd": "https://letterboxd.com",
        "tmdb": "https://themoviedb.org",
    }

    title = (channel.findtext("title") or f"{username} on Letterboxd").strip()
    link = (channel.findtext("link") or f"https://letterboxd.com/{username}/").strip()
    items = []

    for item in channel.findall("item"):
        film_title = item.findtext("letterboxd:filmTitle", default="", namespaces=ns)
        film_year_raw = item.findtext("letterboxd:filmYear", default="", namespaces=ns)
        watched_date = item.findtext("letterboxd:watchedDate", default="", namespaces=ns)
        rewatch_raw = item.findtext("letterboxd:rewatch", default="No", namespaces=ns)
        rating_raw = item.findtext("letterboxd:memberRating", default="", namespaces=ns)
        like_raw = item.findtext("letterboxd:memberLike", default="No", namespaces=ns)
        tmdb_id_raw = item.findtext("tmdb:movieId", default="", namespaces=ns)
        item_link = (item.findtext("link") or "").strip()
        pub_date = (item.findtext("pubDate") or "").strip()
        desc_html = item.findtext("description") or ""

        if not film_title:
            # Skip non-film list updates unless they have a filmTitle
            continue

        poster_url = ""
        img_match = re.search(r'<img[^>]+src="([^"]+)"', desc_html)
        if img_match:
            poster_url = html.unescape(img_match.group(1))

        # Extract review paragraphs (strip the first poster paragraph)
        cleaned = re.sub(r"<p>\s*<img[^>]*>\s*</p>", "", desc_html, flags=re.IGNORECASE)
        cleaned = re.sub(r"<br\s*/?>", "\n", cleaned, flags=re.IGNORECASE)
        cleaned = re.sub(r"</p>\s*<p>", "\n\n", cleaned, flags=re.IGNORECASE)
        review_text = html.unescape(re.sub(r"<[^>]+>", "", cleaned)).strip()
        if review_text.lower().startswith("watched on "):
            review_text = ""

        # Extract letterboxd film slug from link
        slug = ""
        slug_match = re.search(r"/film/([^/]+)/?", item_link)
        if slug_match:
            slug = slug_match.group(1)

        try:
            year = int(film_year_raw) if film_year_raw else None
        except ValueError:
            year = None

        try:
            rating = float(rating_raw) if rating_raw else None
        except ValueError:
            rating = None

        try:
            tmdb_id = int(tmdb_id_raw) if tmdb_id_raw else None
        except ValueError:
            tmdb_id = None

        items.append({
            "title": film_title.strip(),
            "year": year,
            "watchedDate": watched_date.strip(),
            "pubDate": pub_date,
            "rewatch": rewatch_raw.strip().lower() == "yes",
            "rating": rating,
            "liked": like_raw.strip().lower() == "yes",
            "tmdbId": tmdb_id,
            "slug": slug,
            "letterboxdUrl": item_link,
            "posterUrl": poster_url,
            "review": review_text,
            "source": "rss",
        })

    return {
        "username": username,
        "channelTitle": title,
        "profileUrl": link,
        "entries": items,
    }


def parse_letterboxd_zip(raw_bytes: bytes) -> dict:
    result = {
        "profile": {},
        "watched": [],
        "ratings": [],
        "diary": [],
        "watchlist": [],
        "reviews": [],
    }

    with zipfile.ZipFile(io.BytesIO(raw_bytes)) as zf:
        names = {Path(n).name.lower(): n for n in zf.namelist() if not n.endswith("/")}

        def read_csv_rows(filename: str) -> list[dict]:
            if filename not in names:
                return []
            with zf.open(names[filename]) as f:
                text = io.TextIOWrapper(f, encoding="utf-8-sig", errors="replace")
                return list(csv.DictReader(text))

        profile_rows = read_csv_rows("profile.csv")
        if profile_rows:
            p = profile_rows[0]
            result["profile"] = {
                "username": p.get("Username", "").strip(),
                "givenName": p.get("Given Name", "").strip(),
                "familyName": p.get("Family Name", "").strip(),
                "bio": p.get("Bio", "").strip(),
                "favoriteFilms": [x.strip() for x in (p.get("Favorite Films", "") or "").split(",") if x.strip()],
            }

        for row in read_csv_rows("watched.csv"):
            if row.get("Name"):
                result["watched"].append({
                    "title": row.get("Name", "").strip(),
                    "year": int(row["Year"]) if (row.get("Year") or "").isdigit() else None,
                    "date": (row.get("Date") or "").strip(),
                    "uri": (row.get("Letterboxd URI") or "").strip(),
                })

        for row in read_csv_rows("ratings.csv"):
            if row.get("Name"):
                try:
                    rating = float(row.get("Rating") or 0)
                except ValueError:
                    rating = None
                result["ratings"].append({
                    "title": row.get("Name", "").strip(),
                    "year": int(row["Year"]) if (row.get("Year") or "").isdigit() else None,
                    "date": (row.get("Date") or "").strip(),
                    "rating": rating,
                    "uri": (row.get("Letterboxd URI") or "").strip(),
                })

        for row in read_csv_rows("diary.csv"):
            if row.get("Name"):
                try:
                    rating = float(row["Rating"]) if row.get("Rating") else None
                except ValueError:
                    rating = None
                result["diary"].append({
                    "title": row.get("Name", "").strip(),
                    "year": int(row["Year"]) if (row.get("Year") or "").isdigit() else None,
                    "watchedDate": (row.get("Watched Date") or row.get("Date") or "").strip(),
                    "rating": rating,
                    "rewatch": (row.get("Rewatch") or "").strip().lower() == "yes",
                    "tags": [t.strip() for t in (row.get("Tags") or "").split(",") if t.strip()],
                    "uri": (row.get("Letterboxd URI") or "").strip(),
                })

        for row in read_csv_rows("watchlist.csv"):
            if row.get("Name"):
                result["watchlist"].append({
                    "title": row.get("Name", "").strip(),
                    "year": int(row["Year"]) if (row.get("Year") or "").isdigit() else None,
                    "date": (row.get("Date") or "").strip(),
                    "uri": (row.get("Letterboxd URI") or "").strip(),
                })

        for row in read_csv_rows("reviews.csv"):
            if row.get("Name"):
                result["reviews"].append({
                    "title": row.get("Name", "").strip(),
                    "year": int(row["Year"]) if (row.get("Year") or "").isdigit() else None,
                    "watchedDate": (row.get("Watched Date") or row.get("Date") or "").strip(),
                    "review": (row.get("Review") or "").strip(),
                    "uri": (row.get("Letterboxd URI") or "").strip(),
                })

    return result


class GlassboxdHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(PUBLIC_DIR), **kwargs)

    def end_headers(self):
        # Helpful headers for ES modules and PWA assets
        if self.path.endswith(".js"):
            self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, X-TMDB-Key")
        self.end_headers()

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path == "/api/health":
            return json_response(self, 200, {
                "ok": True,
                "app": "Glassboxd",
                "version": "1.1.0",
                "serverTmdbEnabled": bool(os.environ.get("TMDB_API_KEY", "").strip()),
            })

        if parsed.path == "/api/search":
            return self.handle_search(parsed)

        if parsed.path == "/api/letterboxd-rss":
            return self.handle_letterboxd_rss(parsed)

        if parsed.path == "/api/artwork":
            return self.handle_artwork(parsed)

        if parsed.path == "/api/tmdb":
            return self.handle_tmdb(parsed)

        # SPA fallback for non-file routes
        target = PUBLIC_DIR / parsed.path.lstrip("/")
        if parsed.path == "/" or (not target.exists() and "." not in Path(parsed.path).name):
            self.path = "/index.html"
        return super().do_GET()

    def do_POST(self):
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path == "/api/import-zip":
            return self.handle_import_zip()
        return json_response(self, 404, {"error": "Endpoint not found"})

    def handle_letterboxd_rss(self, parsed):
        qs = urllib.parse.parse_qs(parsed.query)
        raw_user = (qs.get("username") or [""])[0].strip().lstrip("@")
        if not raw_user or not re.match(r"^[A-Za-z0-9_.-]{1,40}$", raw_user):
            return json_response(self, 400, {"error": "Please enter a valid Letterboxd username."})

        rss_url = f"https://letterboxd.com/{urllib.parse.quote(raw_user)}/rss/"
        try:
            _, xml_bytes, _ = fetch_url(rss_url, headers={"Accept": "application/rss+xml, application/xml"})
            data = parse_letterboxd_rss(xml_bytes, raw_user)
            return json_response(self, 200, data)
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return json_response(self, 404, {"error": f"Letterboxd user '{raw_user}' was not found."})
            return json_response(self, 502, {"error": f"Letterboxd returned HTTP {e.code}."})
        except Exception as e:
            return json_response(self, 502, {"error": f"Could not reach Letterboxd RSS: {e}"})

    def handle_artwork(self, parsed):
        qs = urllib.parse.parse_qs(parsed.query)
        title = (qs.get("title") or [""])[0].strip()
        year = (qs.get("year") or [""])[0].strip()
        if not title:
            return json_response(self, 400, {"error": "Missing title"})

        cache_key = f"{title.lower()}::{year}"
        if cache_key in ARTWORK_CACHE:
            return json_response(self, 200, ARTWORK_CACHE[cache_key])

        query = urllib.parse.urlencode({"media": "movie", "entity": "movie", "limit": "5", "term": title})
        url = f"https://itunes.apple.com/search?{query}"
        try:
            _, body, _ = fetch_url(url, timeout=8)
            payload = json.loads(body.decode("utf-8"))
            results = payload.get("results") or []
            best = None
            for item in results:
                rel = (item.get("releaseDate") or "")[:4]
                if year and rel == year:
                    best = item
                    break
            if not best and results:
                best = results[0]

            if best and best.get("artworkUrl100"):
                art = best["artworkUrl100"]
                poster = re.sub(r"\d+x\d+bb\.", "600x900bb.", art)
                backdrop = re.sub(r"\d+x\d+bb\.", "1200x1200bb.", art)
                data = {
                    "found": True,
                    "posterUrl": poster,
                    "backdropUrl": backdrop,
                    "appleUrl": best.get("trackViewUrl", ""),
                    "previewUrl": best.get("previewUrl", ""),
                }
                ARTWORK_CACHE[cache_key] = data
                return json_response(self, 200, data)

            data = {"found": False}
            ARTWORK_CACHE[cache_key] = data
            return json_response(self, 200, data)
        except Exception as e:
            return json_response(self, 200, {"found": False, "note": str(e)})

    def handle_search(self, parsed):
        qs = urllib.parse.parse_qs(parsed.query)
        term = (qs.get("q") or [""])[0].strip()
        if len(term) < 2:
            return json_response(self, 200, {"results": []})
        query = urllib.parse.urlencode({"media": "movie", "entity": "movie", "limit": "16", "term": term})
        url = f"https://itunes.apple.com/search?{query}"
        try:
            _, body, _ = fetch_url(url, timeout=8)
            payload = json.loads(body.decode("utf-8"))
            movies = []
            seen = set()
            for item in payload.get("results") or []:
                title = (item.get("trackName") or "").strip()
                if not title:
                    continue
                rel = (item.get("releaseDate") or "")[:4]
                year = int(rel) if rel.isdigit() else None
                key = f"{title.lower()}::{year}"
                if key in seen:
                    continue
                seen.add(key)
                art = item.get("artworkUrl100") or ""
                runtime_ms = item.get("trackTimeMillis") or 0
                genre = (item.get("primaryGenreName") or "").strip()
                movies.append({
                    "title": title,
                    "year": year,
                    "director": (item.get("artistName") or "").strip(),
                    "runtime": round(runtime_ms / 60000) if runtime_ms else None,
                    "genres": [genre] if genre else [],
                    "overview": (item.get("longDescription") or item.get("shortDescription") or "").strip(),
                    "posterUrl": re.sub(r"\d+x\d+bb\.", "600x900bb.", art) if art else "",
                    "backdropUrl": re.sub(r"\d+x\d+bb\.", "1200x1200bb.", art) if art else "",
                    "appleUrl": item.get("trackViewUrl") or "",
                })
            return json_response(self, 200, {"results": movies})
        except Exception as e:
            return json_response(self, 200, {"results": [], "note": str(e)})

    def handle_tmdb(self, parsed):
        qs = urllib.parse.parse_qs(parsed.query)
        tmdb_path = (qs.get("path") or [""])[0].strip()
        if not tmdb_path.startswith("/") or ".." in tmdb_path or "://" in tmdb_path:
            return json_response(self, 400, {"error": "Invalid TMDB path"})

        api_key = (self.headers.get("X-TMDB-Key") or "").strip()
        if not api_key:
            return json_response(self, 400, {"error": "Missing TMDB API key"})

        forward_params = {}
        for k, vals in qs.items():
            if k != "path" and vals:
                forward_params[k] = vals[0]

        headers = {"Accept": "application/json"}
        # Support either v4 Bearer token (long JWT) or v3 API key
        if len(api_key) > 45:
            headers["Authorization"] = f"Bearer {api_key}"
        else:
            forward_params["api_key"] = api_key

        query_str = urllib.parse.urlencode(forward_params)
        url = f"https://api.themoviedb.org/3{tmdb_path}" + (f"?{query_str}" if query_str else "")
        try:
            _, body, _ = fetch_url(url, headers=headers, timeout=12)
            return json_response(self, 200, json.loads(body.decode("utf-8")))
        except urllib.error.HTTPError as e:
            return json_response(self, e.code, {"error": f"TMDB returned HTTP {e.code}"})
        except Exception as e:
            return json_response(self, 502, {"error": f"TMDB request failed: {e}"})

    def handle_import_zip(self):
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if length <= 0 or length > 25 * 1024 * 1024:
                return json_response(self, 400, {"error": "ZIP file must be between 1 byte and 25 MB."})
            raw = self.rfile.read(length)
            parsed = parse_letterboxd_zip(raw)
            return json_response(self, 200, parsed)
        except zipfile.BadZipFile:
            return json_response(self, 400, {"error": "File is not a valid Letterboxd ZIP export."})
        except Exception as e:
            return json_response(self, 500, {"error": f"Failed to import ZIP: {e}"})

    def log_message(self, format, *args):
        sys.stderr.write(f"[Glassboxd] {format % args}\n")


def main():
    port = int(os.environ.get("PORT", sys.argv[1] if len(sys.argv) > 1 else 8765))
    host = os.environ.get("HOST", "0.0.0.0")
    server = ThreadingHTTPServer((host, port), GlassboxdHandler)
    print(f"\n  Glassboxd running at http://localhost:{port}\n  Open on your iPhone over LAN using your PC IP on port {port} and tap 'Add to Home Screen'.\n")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down Glassboxd...")
        server.server_close()


if __name__ == "__main__":
    main()
