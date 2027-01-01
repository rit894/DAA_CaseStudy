"""Local BEAM DUEL preview, served from the repository root."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


class PreviewServer(ThreadingHTTPServer):
    # Several tabs can request the complete Three.js module graph at once.
    request_queue_size = 128


class PreviewHandler(SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    timeout = 30
    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".js": "text/javascript",
        ".mjs": "text/javascript",
    }


if __name__ == "__main__":
    handler = partial(PreviewHandler, directory=str(Path(__file__).resolve().parents[1]))
    with PreviewServer(("127.0.0.1", 8094), handler) as server:
        print("BEAM DUEL preview at http://127.0.0.1:8094/", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
