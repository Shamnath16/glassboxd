import sys
import urllib.parse
from http.server import BaseHTTPRequestHandler
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _shared import lookup_letterboxd_rss, send_json


class handler(BaseHTTPRequestHandler):
    def do_OPTIONS(self):
        send_json(self, 200, {"ok": True})

    def do_GET(self):
        qs = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
        username = (qs.get("username") or [""])[0]
        status, data = lookup_letterboxd_rss(username)
        cache = "public, s-maxage=120, stale-while-revalidate=300" if status == 200 else "no-store"
        send_json(self, status, data, cache_control=cache)
