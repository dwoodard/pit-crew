// Print the page text, adapter log and console from the `just debug` Chrome window, and save a screenshot.
// Usage: node tools/look.mjs <debug port> <app port> <screenshot path>
import { writeFileSync } from 'node:fs';

const [debugPort, appPort, shot] = process.argv.slice(2);
const targets = await (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json();
const page = targets.find(t => t.type === 'page' && t.url.startsWith(`http://localhost:${appPort}/`));
if (!page) throw new Error('App page is not open in the debug window. Run: just debug');

const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });

let id = 0;
const waiting = new Map();
const consoleLines = [];
ws.onmessage = ({ data }) => {
  const m = JSON.parse(data);
  if (m.id) {
    const { ok, no } = waiting.get(m.id);
    m.error ? no(new Error(m.error.message)) : ok(m.result);
  } else if (m.method === 'Runtime.consoleAPICalled') {
    consoleLines.push(`${m.params.type}: ${m.params.args.map(a => a.value ?? a.description).join(' ')}`);
  } else if (m.method === 'Runtime.exceptionThrown') {
    const e = m.params.exceptionDetails;
    consoleLines.push(`exception: ${e.exception?.description ?? e.text}`);
  } else if (m.method === 'Log.entryAdded') {
    consoleLines.push(`${m.params.entry.level}: ${m.params.entry.text} ${m.params.entry.url ?? ''}`);
  }
};
const call = (method, params = {}) => new Promise((ok, no) => {
  waiting.set(++id, { ok, no });
  ws.send(JSON.stringify({ id, method, params }));
});

// Chrome replays earlier console messages when these are enabled
await call('Runtime.enable');
await call('Log.enable');
const read = async expression => (await call('Runtime.evaluate', { expression, returnByValue: true })).result.value;
console.log('--- page\n' + await read('document.body.innerText'));
console.log('--- adapter log\n' + await read("document.getElementById('log').textContent"));
console.log('--- bluetooth available: ' + await read('!!navigator.bluetooth'));
console.log('--- console\n' + (consoleLines.join('\n') || '(empty)'));

const { data } = await call('Page.captureScreenshot', { format: 'png' });
writeFileSync(shot, Buffer.from(data, 'base64'));
console.log('--- screenshot: ' + shot);
ws.close();
