import os
import sys
from http.server import BaseHTTPRequestHandler
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _shared import send_json


class handler(BaseHTTPRequestHandler):
    def do_GET(self):
        send_json(self, 200, {
            "ok": True,
            "app": "Glassboxd",
            "runtime": "vercel-python",
            "serverTmdbEnabled": bool(os.environ.get("TMDB_API_KEY", "").strip()),
        })
