import sys
import urllib.parse
from http.server import BaseHTTPRequestHandler
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _shared import proxy_tmdb, send_json


class handler(BaseHTTPRequestHandler):
    def do_OPTIONS(self):
        send_json(self, 200, {"ok": True})

    def do_GET(self):
        qs = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
        tmdb_path = (qs.get("path") or [""])[0].strip()
        api_key = (self.headers.get("X-TMDB-Key") or "").strip()
        forward = {k: v[0] for k, v in qs.items() if k != "path" and v}
        status, data = proxy_tmdb(tmdb_path, forward, api_key)
        send_json(self, status, data)
