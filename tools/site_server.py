"""Serve a built game on a free loopback port."""
from contextlib import contextmanager
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import threading
import time


class Files(SimpleHTTPRequestHandler):
    extensions_map = {'.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary',
                      '.woff2': 'font/woff2', **SimpleHTTPRequestHandler.extensions_map}

    late = None                      # (prefix, seconds): files whose name starts so come that much later

    def log_message(self, *_):
        pass

    def do_GET(self):
        # The wait is the server's own thread: the browser and its driver go on as with a slow network.
        if self.late and self.path.lstrip('/').startswith(self.late[0]):
            time.sleep(self.late[1])
        super().do_GET()

    def list_directory(self, _):
        self.send_error(404)


class Server(ThreadingHTTPServer):
    # A page that starts dozens of fetches at once (sounds, music pieces, models) must not find the door shut:
    # the default backlog of 5 refuses some of them on Windows.
    request_queue_size = 128


@contextmanager
def site(directory, late=None):
    factory = partial(type('LateFiles', (Files,), {'late': late}) if late else Files, directory=str(directory))
    with Server(('127.0.0.1', 0), factory) as server:
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            yield f'http://127.0.0.1:{server.server_port}/'
        finally:
            server.shutdown()
            thread.join(timeout=2)
