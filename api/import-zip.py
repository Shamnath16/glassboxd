import sys
import zipfile
from http.server import BaseHTTPRequestHandler
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _shared import parse_letterboxd_zip, send_json


class handler(BaseHTTPRequestHandler):
    def do_OPTIONS(self):
        send_json(self, 200, {"ok": True})

    def do_POST(self):
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if length <= 0 or length > 20 * 1024 * 1024:
                return send_json(self, 400, {"error": "ZIP file must be between 1 byte and 20 MB."})
            raw = self.rfile.read(length)
            parsed = parse_letterboxd_zip(raw)
            return send_json(self, 200, parsed)
        except zipfile.BadZipFile:
            return send_json(self, 400, {"error": "File is not a valid Letterboxd ZIP export."})
        except Exception as e:
            return send_json(self, 500, {"error": f"Failed to import ZIP: {e}"})
