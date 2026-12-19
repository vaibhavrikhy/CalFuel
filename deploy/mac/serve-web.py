import functools
import http.server
import sys

NO_CACHE = {'/', '/index.html', '/sw.js', '/registerSW.js', '/manifest.webmanifest'}


class Handler(http.server.SimpleHTTPRequestHandler):
    server_version = 'web'
    sys_version = ''
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        '.js': 'text/javascript',
        '.svg': 'image/svg+xml',
        '.webmanifest': 'application/manifest+json',
    }

    def end_headers(self):
        if self.path.split('?')[0] in NO_CACHE:
            self.send_header('Cache-Control', 'no-cache')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Referrer-Policy', 'no-referrer')
        super().end_headers()

    def list_directory(self, path):
        self.send_error(404)
        return None

    def log_message(self, *args):
        pass


root = sys.argv[1]
http.server.ThreadingHTTPServer(('127.0.0.1', 8070), functools.partial(Handler, directory=root)).serve_forever()
