#!/usr/bin/env python3
"""theBag dev server.

Serves the app folder, plus local repo sync endpoints:

    GET  /api/status        -> {"ok": true, "writable": ["lyrics", "custom-songs", "setlists"], "import-ug": true}
    POST /api/lyrics        -> atomically writes lyrics.js + rebuilds theBag-offline.html
    POST /api/custom-songs  -> atomically writes songs-custom.js + rebuilds theBag-offline.html
    POST /api/setlists      -> atomically writes setlists.js + rebuilds theBag-offline.html
    POST /api/build-offline -> rebuilds theBag-offline.html
    POST /api/import-ug     -> fetches a public Ultimate Guitar URL & converts to ChordPro

Only these files in the app folder are ever writable. Note this is a
LAN dev server with no auth: while it's running, anything on your wifi can
write those git-tracked files. Don't run it on untrusted networks.
"""
import json
import os
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)
from build_offline import build_offline
from ug_import import fetch_ug_url

APP_DIR = os.path.dirname(HERE)
MAX_BODY = 4 * 1024 * 1024   # generous for text, small enough to not be a DoS

WRITABLE = {
    "/api/lyrics": (os.path.join(APP_DIR, "lyrics.js"), "window.THEBAG_LYRICS"),
    "/api/custom-songs": (os.path.join(APP_DIR, "songs-custom.js"), "window.THEBAG_CUSTOM_SONGS"),
    "/api/setlists": (os.path.join(APP_DIR, "setlists.js"), "window.THEBAG_SETLISTS"),
}


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=APP_DIR, **kw)

    def end_headers(self):
        # the iPad caches aggressively; never serve a stale chart mid-show
        self.send_header("Cache-Control", "no-store, max-age=0")
        super().end_headers()

    def _send_json(self, code, obj):
        payload = json.dumps(obj).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def do_GET(self):
        path = self.path.split("?", 1)[0].rstrip("/")
        if path == "/api/status":
            self._send_json(200, {
                "ok": True,
                "writable": ["lyrics", "custom-songs", "setlists"],
                "import-ug": True,
            })
            return
        super().do_GET()

    def do_POST(self):
        path = self.path.split("?", 1)[0].rstrip("/")
        if path == "/api/build-offline":
            out_path, size = build_offline()
            self._send_json(200, {"ok": True, "file": os.path.basename(out_path), "bytes": size})
            sys.stderr.write("rebuilt %s (%d bytes)\n" % (os.path.basename(out_path), size))
            return
        if path == "/api/import-ug":
            try:
                n = int(self.headers.get("Content-Length") or 0)
            except ValueError:
                self.send_error(400, "bad Content-Length")
                return
            if n <= 0 or n > 4096:
                self.send_error(400, "body must be 1..4096 bytes")
                return
            try:
                payload = json.loads(self.rfile.read(n).decode("utf-8"))
            except Exception:
                self.send_error(400, "invalid JSON")
                return
            url = (payload or {}).get("url") if isinstance(payload, dict) else None
            if not url:
                self._send_json(400, {"ok": False, "error": "missing url"})
                return
            res = fetch_ug_url(url)
            code = 200 if res.get("ok") else 400
            self._send_json(code, res)
            return
        target = WRITABLE.get(path)
        if not target:
            self.send_error(404, "no such endpoint")
            return
        dest_path, marker = target
        try:
            n = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            self.send_error(400, "bad Content-Length")
            return
        if n <= 0 or n > MAX_BODY:
            self.send_error(413, "body must be 1..%d bytes" % MAX_BODY)
            return
        try:
            body = self.rfile.read(n).decode("utf-8")
        except UnicodeDecodeError:
            self.send_error(400, "body must be UTF-8")
            return
        if marker not in body:
            self.send_error(400, "body is missing expected marker %s" % marker)
            return
        tmp = dest_path + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            f.write(body)
        os.replace(tmp, dest_path)          # atomic; never leaves a half file
        try:
            build_offline()
        except Exception as exc:
            sys.stderr.write("warning: build_offline failed: %s\n" % exc)
        self._send_json(200, {"ok": True, "file": os.path.basename(dest_path)})
        sys.stderr.write("wrote %s (%d bytes)\n" % (os.path.basename(dest_path), len(body.encode("utf-8"))))


if __name__ == "__main__":
    port = int(os.environ.get("PORT", 8241))
    ThreadingHTTPServer(("", port), Handler).serve_forever()
