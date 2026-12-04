import { tmpdir } from 'node:os';
import { mkdtemp } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

export async function browser(root, { fixture = true, remoteStyles = true, baselineRoot } = {}) {
  root = resolve(root);
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/__games_fixture.html') return res.writeHead(200, { 'Content-Type': 'text/html' }).end('<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><base href="/"></head><body style="margin:0;background:#020617;display:grid;place-items:center"></body></html>');
    const baseline = baselineRoot && url.pathname.startsWith('/__baseline/');
    const servingRoot = baseline ? resolve(baselineRoot) : root;
    const relative = decodeURIComponent(baseline ? url.pathname.slice('/__baseline'.length) : url.pathname).replace(/^\/+/, '');
    const name = !extname(relative) ? 'index.html' : relative;
    const file = resolve(servingRoot, name);
    if (!file.startsWith(servingRoot + sep)) return res.writeHead(403).end();
    try {
      let data = await readFile(file);
      if (name === 'index.html' && fixture) data = String(data).replace(/<script\b[^>]*type="module"[^>]*>[\s\S]*?<\/script>/g, '')
        .replace(/<script\b[^>]*src="https?:[^"]+"[^>]*>[\s\S]*?<\/script>/g, '');
      if (name === 'index.html' && fixture && !remoteStyles) data = String(data).replace(/<link\b[^>]*href="https?:[^"]+"[^>]*>/g, '');
      res.writeHead(200, { 'Content-Type': ({ '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.webm':'video/webm', '.mp4':'video/mp4', '.jpg':'image/jpeg' })[extname(name)] || 'application/octet-stream' }).end(data);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  const url = 'http://127.0.0.1:' + server.address().port;
  const debugSocket = createServer(); await new Promise(done => debugSocket.listen(0, '127.0.0.1', done));
  const port = debugSocket.address().port; await new Promise(done => debugSocket.close(done));
  const profile = await mkdtemp(resolve(tmpdir(), 'lootlingua-games-'));
  const chrome = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const child = spawn(chrome, [
    '--headless=new', '--no-first-run', '--disable-extensions', '--disable-background-networking',
    '--remote-debugging-port=' + port, '--user-data-dir=' + profile, 'about:blank',
  ], { windowsHide: true, stdio: 'ignore' });
  let socket;
  for (let i = 0; i < 80 && !socket; i++) {
    try {
      const tabs = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json();
      socket = new WebSocket(tabs.find(tab => tab.type === 'page').webSocketDebuggerUrl);
    } catch { await delay(100); }
  }
  if (!socket) throw Error('Chrome failed to start');
  await new Promise(done => socket.addEventListener('open', done, { once: true }));
  let id = 0;
  const pending = new Map(), errors = [];
  socket.addEventListener('message', event => {
    const data = JSON.parse(event.data);
    if (data.method === 'Runtime.exceptionThrown') errors.push(data.params.exceptionDetails.exception?.description || data.params.exceptionDetails.text);
    pending.get(data.id)?.(data);
    pending.delete(data.id);
  });
  const send = (method, params = {}) => new Promise((done, fail) => {
    const next = ++id;
    const timer = setTimeout(() => { pending.delete(next); fail(Error(method + ' timed out')); }, 30000);
    pending.set(next, data => { clearTimeout(timer); data.error ? fail(Error(data.error.message)) : done(data.result); });
    socket.send(JSON.stringify({ id: next, method, params }));
  });
  const run = async (fn, ...args) => {
    const result = await send('Runtime.evaluate', { expression: '(' + fn.toString() + ')(...' + JSON.stringify(args) + ')', awaitPromise: true, returnByValue: true, userGesture: true });
    if (result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
    return result.result.value;
  };
  await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
  const api = {
    send, run, url, errors,
    viewport: (width, height, mobile = false) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile }),
    async until(fn, ...args) {
      for (let i = 0; i < 300; i++) { try { if (await run(fn, ...args)) return; } catch {} await delay(100); }
      throw Error('Timed out ' + fn.toString());
    },
    async open(path = '/app/dictionary') {
      await send('Page.navigate', { url: url + path });
      await api.until(() => document.readyState !== 'loading' && typeof render === 'function');
      await run(() => {
        window.finishInitialFeatureLoad();
        window.SmartLoadingOverlay?.forceHide();
        window.LootLinguaEntryExperienceController?.close?.({ silent: true });
        document.documentElement.classList.remove('startup-pending');
        document.body.style.overflow = '';
      });
      await delay(300);
      await run(() => window.LootLinguaEntryExperienceController?.close?.({ silent: true }));
    },
    async shot(file) {
      const data = await send('Page.captureScreenshot', { format: 'png' });
      await mkdir(resolve(file, '..'), { recursive: true });
      await writeFile(file, Buffer.from(data.data, 'base64'));
    },
    close() { socket.close(); child.kill(); server.closeAllConnections(); server.close(); },
  };
  return api;
}