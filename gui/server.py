"""
Local HTTP server for the SocialSatisficing2023 interactive Web GUI.
Uses Python standard library only (+ NumPy via engine.py).
"""

import json
import os
import mimetypes
import threading
import urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from engine import SimulationEngine

GUI_DIR = os.path.dirname(os.path.abspath(__file__))

_engine_lock = threading.Lock()
_engine = SimulationEngine(algorithm="social_satisficing")


class GUIRequestHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, format, *args):
        # Keep console output clean unless debugging
        pass

    def _send_json(self, data, status=200):
        body = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def _send_file(self, rel_path):
        safe_path = os.path.normpath(os.path.join(GUI_DIR, rel_path.lstrip("/")))
        if not safe_path.startswith(GUI_DIR) or not os.path.isfile(safe_path):
            self.send_error(404, "File not found")
            return
        mime, _ = mimetypes.guess_type(safe_path)
        if not mime:
            mime = "application/octet-stream"
        if mime.startswith("text/") or mime in ("application/javascript", "application/json"):
            mime += "; charset=utf-8"
        with open(safe_path, "rb") as f:
            content = f.read()
        self.send_response(200)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(content)))
        self.send_header("Cache-Control", "no-cache")
        self.end_headers()
        self.wfile.write(content)

    def _read_json_body(self):
        length = int(self.headers.get("Content-Length", 0))
        if length == 0:
            return {}
        raw = self.rfile.read(length)
        return json.loads(raw.decode("utf-8"))

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        qs = urllib.parse.parse_qs(parsed.query)

        if path == "/favicon.ico":
            self.send_response(204)
            self.send_header("Content-Length", "0")
            self.end_headers()
            return

        if path == "/" or path == "/index.html":
            self._send_file("index.html")
            return
        if path in ("/style.css", "/app.js", "/charts.js", "/formulas.js"):
            self._send_file(path)
            return

        if path == "/api/state":
            inspect_agent = int(qs.get("inspect_agent", ["0"])[0])
            cell_param = qs.get("inspect_cell", [None])[0]
            inspect_cell = int(cell_param) if cell_param not in (None, "", "null") else None
            with _engine_lock:
                state = _engine.get_state(inspect_agent=inspect_agent, inspect_cell=inspect_cell)
            self._send_json(state)
            return

        self.send_error(404, "Not found")

    def do_POST(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        try:
            body = self._read_json_body()
        except Exception as e:
            self._send_json({"error": f"Invalid JSON: {e}"}, status=400)
            return

        inspect_agent = int(body.get("inspect_agent", 0) or 0)
        cell_param = body.get("inspect_cell", None)
        inspect_cell = int(cell_param) if cell_param not in (None, "", "null") else None

        try:
            with _engine_lock:
                if path == "/api/reset":
                    _engine.reset(
                        algorithm=body.get("algorithm"),
                        params=body.get("params"),
                        seed=body.get("seed"),
                        keep_comparisons=bool(body.get("keep_comparisons", True)),
                    )
                    state = _engine.get_state(inspect_agent=0, inspect_cell=None)
                    self._send_json(state)
                    return

                if path == "/api/step":
                    steps = max(1, min(50, int(body.get("steps", 1))))
                    for _ in range(steps):
                        moved = _engine.step_tick()
                        if not moved or not _engine.episode_in_progress:
                            break
                    state = _engine.get_state(inspect_agent=inspect_agent, inspect_cell=inspect_cell)
                    self._send_json(state)
                    return

                if path == "/api/episode":
                    count = max(1, min(1000, int(body.get("count", 1))))
                    _engine.run_episodes(count=count)
                    state = _engine.get_state(inspect_agent=inspect_agent, inspect_cell=inspect_cell)
                    self._send_json(state)
                    return

                if path == "/api/compare/save":
                    entry = _engine.save_current_to_comparison(label=body.get("label"))
                    state = _engine.get_state(inspect_agent=inspect_agent, inspect_cell=inspect_cell)
                    self._send_json({"saved": entry is not None, "state": state})
                    return

                if path == "/api/compare/batch":
                    entry = _engine.run_multi_sim_batch(
                        algorithm=body.get("algorithm"),
                        params=body.get("params"),
                        n_sims=int(body.get("n_sims", 10)),
                        n_episodes=int(body.get("n_episodes", 300)),
                        label=body.get("label"),
                    )
                    state = _engine.get_state(inspect_agent=inspect_agent, inspect_cell=inspect_cell)
                    self._send_json({"entry": entry, "state": state})
                    return

                if path == "/api/compare/clear":
                    _engine.clear_comparisons()
                    state = _engine.get_state(inspect_agent=inspect_agent, inspect_cell=inspect_cell)
                    self._send_json(state)
                    return

            self.send_error(404, "Endpoint not found")
        except Exception as e:
            self._send_json({"error": str(e)}, status=500)


def run_server(host="127.0.0.1", port=8765, open_browser=True):
    server = None
    chosen_port = port
    for p in range(port, port + 20):
        try:
            server = ThreadingHTTPServer((host, p), GUIRequestHandler)
            chosen_port = p
            break
        except OSError:
            continue
    if server is None:
        raise RuntimeError(f"Could not bind any port in range {port}-{port + 19}")

    url = f"http://{host}:{chosen_port}"
    print("=" * 64)
    print("  SocialSatisficing2023 Interactive Web GUI")
    print(f"  Running at: {url}")
    print("  Press Ctrl+C to stop the server.")
    print("=" * 64)

    if open_browser:
        import webbrowser
        threading.Timer(0.6, lambda: webbrowser.open(url)).start()

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nServer stopped.")
    finally:
        server.server_close()
