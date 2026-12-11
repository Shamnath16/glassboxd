"""Shared zero-dependency backend helpers for both local server.py and Vercel /api/* functions."""

import csv
import html
import io
import json
import os
import re
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path

USER_AGENT = "GlassboxdCompanion/1.0 (+https://glassboxd.app)"


def fetch_url(url: str, headers: dict | None = None, timeout: int = 12) -> tuple[int, bytes, str]:
    req_headers = {"User-Agent": USER_AGENT}
    if headers:
        req_headers.update(headers)
    req = urllib.request.Request(url, headers=req_headers)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.status, resp.read(), resp.headers.get("Content-Type", "")


def send_json(handler, status: int, payload: dict, cache_control: str = "no-store"):
    body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    handler.send_response(status)
    handler.send_header("Content-Type", "application/json; charset=utf-8")
    handler.send_header("Content-Length", str(len(body)))
    handler.send_header("Cache-Control", cache_control)
    handler.send_header("Access-Control-Allow-Origin", "*")
    handler.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
    handler.send_header("Access-Control-Allow-Headers", "Content-Type, X-TMDB-Key")
    handler.end_headers()
    handler.wfile.write(body)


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
            continue

        poster_url = ""
        img_match = re.search(r'<img[^>]+src="([^"]+)"', desc_html)
        if img_match:
            poster_url = html.unescape(img_match.group(1))

        cleaned = re.sub(r"<p>\s*<img[^>]*>\s*</p>", "", desc_html, flags=re.IGNORECASE)
        cleaned = re.sub(r"<br\s*/?>", "\n", cleaned, flags=re.IGNORECASE)
        cleaned = re.sub(r"</p>\s*<p>", "\n\n", cleaned, flags=re.IGNORECASE)
        review_text = html.unescape(re.sub(r"<[^>]+>", "", cleaned)).strip()
        if review_text.lower().startswith("watched on "):
            review_text = ""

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


def lookup_letterboxd_rss(username: str) -> tuple[int, dict]:
    raw_user = str(username or "").strip().lstrip("@")
    if not raw_user or not re.match(r"^[A-Za-z0-9_.-]{1,40}$", raw_user):
        return 400, {"error": "Please enter a valid Letterboxd username."}

    rss_url = f"https://letterboxd.com/{urllib.parse.quote(raw_user)}/rss/"
    try:
        _, xml_bytes, _ = fetch_url(rss_url, headers={"Accept": "application/rss+xml, application/xml"})
        return 200, parse_letterboxd_rss(xml_bytes, raw_user)
    except urllib.error.HTTPError as e:
        if e.code == 404:
            return 404, {"error": f"Letterboxd user '{raw_user}' was not found."}
        return 502, {"error": f"Letterboxd returned HTTP {e.code}."}
    except Exception as e:
        return 502, {"error": f"Could not reach Letterboxd RSS: {e}"}


def lookup_itunes_artwork(title: str, year: str = "") -> tuple[int, dict]:
    clean_title = str(title or "").strip()
    clean_year = str(year or "").strip()
    if not clean_title:
        return 400, {"error": "Missing title"}

    query = urllib.parse.urlencode({"media": "movie", "entity": "movie", "limit": "5", "term": clean_title})
    url = f"https://itunes.apple.com/search?{query}"
    try:
        _, body, _ = fetch_url(url, timeout=8)
        payload = json.loads(body.decode("utf-8"))
        results = payload.get("results") or []
        best = None
        for item in results:
            rel = (item.get("releaseDate") or "")[:4]
            if clean_year and rel == clean_year:
                best = item
                break
        if not best and results:
            best = results[0]

        if best and best.get("artworkUrl100"):
            art = best["artworkUrl100"]
            return 200, {
                "found": True,
                "posterUrl": re.sub(r"\d+x\d+bb\.", "600x900bb.", art),
                "backdropUrl": re.sub(r"\d+x\d+bb\.", "1200x1200bb.", art),
                "appleUrl": best.get("trackViewUrl", ""),
            }
        return 200, {"found": False}
    except Exception as e:
        return 200, {"found": False, "note": str(e)}


def search_itunes_movies(query_str: str, limit: int = 16) -> tuple[int, dict]:
    term = str(query_str or "").strip()
    if len(term) < 2:
        return 200, {"results": []}

    params = urllib.parse.urlencode({
        "media": "movie",
        "entity": "movie",
        "limit": str(min(max(limit, 1), 25)),
        "term": term,
    })
    url = f"https://itunes.apple.com/search?{params}"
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
            dedup = f"{title.lower()}::{year}"
            if dedup in seen:
                continue
            seen.add(dedup)
            art = item.get("artworkUrl100") or ""
            runtime_ms = item.get("trackTimeMillis") or 0
            runtime = round(runtime_ms / 60000) if runtime_ms else None
            genre = (item.get("primaryGenreName") or "").strip()
            movies.append({
                "title": title,
                "year": year,
                "director": (item.get("artistName") or "").strip(),
                "runtime": runtime,
                "genres": [genre] if genre else [],
                "overview": (item.get("longDescription") or item.get("shortDescription") or "").strip(),
                "posterUrl": re.sub(r"\d+x\d+bb\.", "600x900bb.", art) if art else "",
                "backdropUrl": re.sub(r"\d+x\d+bb\.", "1200x1200bb.", art) if art else "",
                "appleUrl": item.get("trackViewUrl") or "",
            })
        return 200, {"results": movies}
    except Exception as e:
        return 200, {"results": [], "note": str(e)}


def proxy_tmdb(tmdb_path: str, params: dict, api_key: str) -> tuple[int, dict]:
    if not tmdb_path.startswith("/") or ".." in tmdb_path or "://" in tmdb_path:
        return 400, {"error": "Invalid TMDB path"}
    resolved_key = str(api_key or "").strip() or os.environ.get("TMDB_API_KEY", "").strip()
    if not resolved_key:
        return 400, {"error": "Missing TMDB API key"}

    forward = dict(params)
    headers = {"Accept": "application/json"}
    if len(resolved_key) > 45:
        headers["Authorization"] = f"Bearer {resolved_key}"
    else:
        forward["api_key"] = resolved_key

    query_str = urllib.parse.urlencode(forward)
    url = f"https://api.themoviedb.org/3{tmdb_path}" + (f"?{query_str}" if query_str else "")
    try:
        _, body, _ = fetch_url(url, headers=headers, timeout=12)
        return 200, json.loads(body.decode("utf-8"))
    except urllib.error.HTTPError as e:
        return e.code, {"error": f"TMDB returned HTTP {e.code}"}
    except Exception as e:
        return 502, {"error": f"TMDB request failed: {e}"}
