"""Serve the app on localhost and keep a live copy of each open page's text and log.

GET /__look prints the copies. GET /__status sums up the session: connection,
latest value of each reading, errors and recent traffic. The same record is kept
in .debug/ (not in git) so it survives reloads. The VIN is never written there. POST /__run sends one read-only command to the
adapter through the connected page and returns the reply. The script is added while serving, so index.html
and the published site are unchanged. Users and trips are kept in pitcrew.db, see db.py. Usage: python3 tools/serve.py <port>
"""
import json
import queue
import re
import sys
import threading
import time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import config
import db
from scan import PIDS, replies

ROOT = Path(__file__).resolve().parent.parent
PORT = int(sys.argv[1])
HOSTS = {f'localhost:{PORT}', f'127.0.0.1:{PORT}'}
MAX_BODY = 200_000
pages = {}

# Reads only. Clearing codes (04), actuator tests (08) and adapter settings are refused.
READ_ONLY = re.compile(r'01[0-9A-F]{2}|02[0-9A-F]{4}|03|06[0-9A-F]{2}|07|0A|09[0-9A-F]{2}|22[0-9A-F]{4}|ATRV|ATDP|ATDPN|ATI')
commands = queue.Queue()
results = queue.Queue()
run_lock = threading.Lock()

started = time.time()
DEBUG = ROOT / '.debug'
DEBUG.mkdir(exist_ok=True)
for old in sorted(DEBUG.glob('session-*.log'))[:-9]:
    old.unlink()
session = DEBUG / time.strftime('session-%Y%m%d-%H%M%S.log')
record_lock = threading.Lock()
latest = {}  # reading ID -> (name, value, time)
events = []  # connection changes and errors


def write(tab, text):
    with session.open('a') as f:
        f.write(f"{time.strftime('%H:%M:%S')} {tab} {text}\n")


def event(tab, text):
    events.append((time.time(), tab, text))
    del events[:-50]
    write(tab, '* ' + text)


def record(page):
    """Save what changed since this tab's last report."""
    tab, before = page['tab'], pages.get(page['tab'], {})
    if not before:
        event(tab, 'page opened')
    if page['connected'] != before.get('connected', False):
        event(tab, 'connected' if page['connected'] else 'disconnected')
    for error in page['errors'][len(before.get('errors', [])):]:
        event(tab, 'page error: ' + error)
    fresh = page['size'] - before.get('size', 0)
    text = before.get('rest', '') + (page['log'][-fresh:] if fresh > 0 else '')
    *done, page['rest'] = text.split('\n')
    command = before.get('command', '')
    for line in done:
        if line.startswith('> '):
            command = line[2:].strip().upper()
        elif command == '0902' and line.strip():
            line = '< (VIN hidden)' if line.startswith('< ') else '(VIN hidden)'
        line = re.sub(r'\s*\r\s*', ' | ', line)
        if line.startswith('Error'):
            event(tab, line)
        elif line.strip():
            write(tab, line)
        if line.startswith('< ') and re.fullmatch(r'01[0-9A-F]{2}', command):
            pid = int(command[2:], 16)
            name, decode = PIDS.get(pid, ('Not decoded', None))
            got = replies(line[2:].replace(' | ', '\r'), '41' + command[2:])
            if got and decode:
                try:
                    latest[command[2:]] = (name, decode(got[0]), time.time())
                except IndexError:
                    pass
        elif line.startswith('< ') and command == 'ATRV':
            latest['ATRV'] = ('Adapter voltage', line[2:], time.time())
    page['command'] = command


def ago(t):
    s = int(time.time() - t)
    return f'{s}s ago' if s < 120 else f'{s // 60}m ago'


def status():
    live = [t for t, p in pages.items() if p['connected']]
    out = [f"Server started {ago(started)}, log {session.relative_to(ROOT)}",
           f"Pages open: {len(pages)}, connected to the adapter: {', '.join(live) or 'none'}"]
    out += ['WARNING: two connected pages mix up each other\'s replies'] if len(live) > 1 else []
    out += ['', 'Latest readings'] + [f'  {i:<4} {n:<46} {v:<24} {ago(t)}' for i, (n, v, t) in sorted(latest.items())]
    out += ['', 'Events'] + [f"  {time.strftime('%H:%M:%S', time.localtime(t))} {tab} {text}" for t, tab, text in events[-15:]]
    tail = session.read_text().splitlines()[-15:] if session.exists() else []
    return '\n'.join(out + ['', 'Recent traffic'] + ['  ' + l for l in tail]) + '\n'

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
    const body = JSON.stringify({tab, errors, log: log.slice(-20000), size: typeof logTotal === 'number' ? logTotal : log.length,
      connected: !document.getElementById('live').disabled,
      page: document.body.innerText.slice(0, 2000)});
    try { await fetch('/__report', {method: 'POST', body}); } catch (e) {}
    busy = false;
    if (dirty) { dirty = false; report(); }
  }
  addEventListener('error', e => { if (errors.length < 50) errors.push(e.message); report(); });
  addEventListener('unhandledrejection', e => { if (errors.length < 50) errors.push(String(e.reason)); report(); });
  addEventListener('pagehide', () => navigator.sendBeacon('/__report', JSON.stringify({tab, closed: true})));
  new MutationObserver(report).observe(document.body, {childList: true, subtree: true, characterData: true,
    attributes: true, attributeFilter: ['disabled']});
  report();

  // Run commands the server hands out, while the adapter is connected
  (async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    while (true) {
      try {
        if (document.getElementById('live').disabled) { await wait(500); continue; }
        const res = await fetch('/__next');
        if (res.status !== 200) { if (res.status !== 204) await wait(1000); continue; }
        const {id, command} = await res.json();
        let reply, error;
        try { reply = await send(command); } catch (e) { error = String(e); }
        await fetch('/__result', {method: 'POST', body: JSON.stringify({id, reply, error})});
      } catch (e) { await wait(1000); }
    }
  })();
})();
</script>
"""


# What the page may write to the database
SAVES = {
    '/__db/trip': lambda d: db.save_trip(d),
    '/__db/delete-trip': lambda d: db.delete_trip(d['id']),
    '/__db/user': lambda d: db.save_user(d.get('name')),
}


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args):
        super().__init__(*args, directory=str(ROOT))

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def reply(self, status, body=b'', kind='text/plain; charset=utf-8'):
        self.send_response(status)
        self.send_header('Content-Type', kind)
        self.send_header('Content-Length', str(len(body)))
        try:
            self.end_headers()
            self.wfile.write(body)
        except (BrokenPipeError, ConnectionResetError):
            pass  # the page closed while waiting

    def do_GET(self):
        # Refuse other host names so another website cannot read the copies
        if self.headers.get('Host') not in HOSTS:
            return self.reply(403)
        if '/.' in self.path or '/pitcrew.db' in self.path.lower():
            return self.reply(404)
        if self.path == '/__status':
            with record_lock:
                return self.reply(200, status().encode())
        if self.path == '/__db':
            return self.reply(200, json.dumps(db.everything()).encode(), 'application/json')
        if self.path == '/__look':
            return self.reply(200, look().encode())
        if self.path == '/__next':
            try:
                item = commands.get(timeout=10)
            except queue.Empty:
                return self.reply(204)
            return self.reply(200, json.dumps(item).encode(), 'application/json')
        if self.path.split('?')[0] in ('/', '/index.html'):
            html = (ROOT / 'index.html').read_bytes()
            return self.reply(200, html.replace(b'</body>', SCRIPT + b'</body>'), 'text/html; charset=utf-8')
        if self.path.split('?')[0] == '/config.js' and (ROOT / '.env').exists():
            try:
                return self.reply(200, config.script(config.tag()).encode(), 'text/javascript; charset=utf-8')
            except ValueError as e:
                print(e)  # the page falls back to the saved config.js
        super().do_GET()

    def do_POST(self):
        size = int(self.headers.get('Content-Length') or 0)
        origin = (self.headers.get('Origin') or '').removeprefix('http://')
        if self.path == '/__run':
            return self.run_command(size)
        if self.path not in ('/__report', '/__result', *SAVES) or origin not in HOSTS or size > MAX_BODY:
            self.close_connection = True
            return self.reply(403)
        data = json.loads(self.rfile.read(size))
        if self.path in SAVES:
            try:
                saved = SAVES[self.path](data)
            except db.Refused as e:
                return self.reply(400, str(e).encode())
            return self.reply(200, json.dumps(saved).encode(), 'application/json')
        if self.path == '/__result':
            results.put(data)
        elif data.get('closed'):
            with record_lock:
                if pages.pop(data['tab'], None):
                    event(data['tab'], 'page closed or reloaded')
        else:
            with record_lock:
                record(data)
                pages[data['tab']] = data | {'at': time.time()}
        self.reply(204)

    def run_command(self, size):
        # Browsers cannot send this header across sites, so only local tools get through
        if self.headers.get('Host') not in HOSTS or self.headers.get('X-Pit-Crew') != '1' or size > 100:
            self.close_connection = True
            return self.reply(403)
        command = self.rfile.read(size).decode('ascii', 'replace').strip().upper()
        if not READ_ONLY.fullmatch(command):
            return self.reply(400, b'Refused: not a read-only command\n')
        if not any(p['connected'] for p in list(pages.values())):
            return self.reply(503, b'Not connected. Open the app and click Connect.\n')
        with run_lock:
            for q in (commands, results):
                while not q.empty():
                    q.get_nowait()
            item = {'id': str(time.time_ns()), 'command': command}
            commands.put(item)
            end = time.time() + 20
            while (left := end - time.time()) > 0:
                try:
                    data = results.get(timeout=left)
                except queue.Empty:
                    break
                if data['id'] == item['id']:
                    if data.get('error'):
                        return self.reply(502, data['error'].encode())
                    return self.reply(200, (data.get('reply') or '').encode())
        self.reply(504, b'No reply. Is the page open and connected?\n')

    def log_message(self, fmt, *args):
        if not self.path.startswith('/__'):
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
