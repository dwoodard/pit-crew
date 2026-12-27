"""Serve the app on localhost and keep a live copy of each open page's text and log.

GET /__look prints the copies. The script is added while serving, so index.html
and the published site are unchanged. Usage: python3 tools/serve.py <port>
"""
import json
import sys
import time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PORT = int(sys.argv[1])
HOSTS = {f'localhost:{PORT}', f'127.0.0.1:{PORT}'}
MAX_BODY = 200_000
pages = {}

SCRIPT = b"""
<script>
(() => {
  const tab = Math.random().toString(36).slice(2, 6);
  const errors = [];
  let busy = false, dirty = false;
  async function report(){
    if (busy) { dirty = true; return; }
    busy = true;
    const log = document.getElementById('log').textContent;
    const body = JSON.stringify({tab, errors: errors.slice(-20), log: log.slice(-20000),
      page: document.body.innerText.slice(0, 2000)});
    try { await fetch('/__report', {method: 'POST', body}); } catch (e) {}
    busy = false;
    if (dirty) { dirty = false; report(); }
  }
  addEventListener('error', e => { errors.push(e.message); report(); });
  addEventListener('unhandledrejection', e => { errors.push(String(e.reason)); report(); });
  addEventListener('pagehide', () => navigator.sendBeacon('/__report', JSON.stringify({tab, closed: true})));
  new MutationObserver(report).observe(document.body, {childList: true, subtree: true, characterData: true});
  report();
})();
</script>
"""


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args):
        super().__init__(*args, directory=str(ROOT))

    def reply(self, status, body=b'', kind='text/plain; charset=utf-8'):
        self.send_response(status)
        self.send_header('Content-Type', kind)
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        # Refuse other host names so another website cannot read the copies
        if self.headers.get('Host') not in HOSTS:
            return self.reply(403)
        if self.path == '/__look':
            return self.reply(200, look().encode())
        if self.path.split('?')[0] in ('/', '/index.html'):
            html = (ROOT / 'index.html').read_bytes()
            return self.reply(200, html.replace(b'</body>', SCRIPT + b'</body>'), 'text/html; charset=utf-8')
        super().do_GET()

    def do_POST(self):
        size = int(self.headers.get('Content-Length') or 0)
        origin = (self.headers.get('Origin') or '').removeprefix('http://')
        if self.path != '/__report' or origin not in HOSTS or size > MAX_BODY:
            self.close_connection = True
            return self.reply(403)
        data = json.loads(self.rfile.read(size))
        if data.get('closed'):
            pages.pop(data['tab'], None)
        else:
            pages[data['tab']] = data | {'at': time.time()}
        self.reply(204)

    def log_message(self, fmt, *args):
        if self.path not in ('/__report', '/__look'):
            super().log_message(fmt, *args)


def look():
    if not pages:
        return 'No open page has reported. Open or reload the app.\n'
    out = []
    for p in sorted(pages.values(), key=lambda p: p['at']):
        out.append(f"=== tab {p['tab']}, last change {time.time() - p['at']:.0f}s ago\n{p['page']}\n"
                   f"--- log\n{p['log']}\n--- errors\n" + ('\n'.join(p['errors']) or '(none)') + '\n')
    return '\n'.join(out)


try:
    ThreadingHTTPServer(('127.0.0.1', PORT), Handler).serve_forever()
except KeyboardInterrupt:
    pass
