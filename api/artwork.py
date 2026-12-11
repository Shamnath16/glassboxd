import sys
import urllib.parse
from http.server import BaseHTTPRequestHandler
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _shared import lookup_itunes_artwork, send_json


class handler(BaseHTTPRequestHandler):
    def do_OPTIONS(self):
        send_json(self, 200, {"ok": True})

    def do_GET(self):
        qs = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
        title = (qs.get("title") or [""])[0]
        year = (qs.get("year") or [""])[0]
        status, data = lookup_itunes_artwork(title, year)
        cache = "public, s-maxage=86400, stale-while-revalidate=604800" if status == 200 else "no-store"
        send_json(self, status, data, cache_control=cache)
