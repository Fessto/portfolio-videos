#!/usr/bin/env node
// Снимает мобильные (390x844) и десктоп (1366x950) скриншоты через headless Chrome + CDP.
// Запуск: node tools/mobile-shot.mjs <outDir>
import { spawn } from 'node:child_process';
import { mkdir, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';

const outDir = path.resolve(process.argv[2] || path.join(os.tmpdir(), 'prf-shots'));
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9333;
const profile = path.join(os.tmpdir(), 'prf-cdp-' + Date.now());
await mkdir(outDir, { recursive: true });
await mkdir(profile, { recursive: true });

const chrome = spawn(CHROME, [
  `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, '--headless=new', '--disable-gpu',
  '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', 'about:blank',
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitWs() {
  for (let i = 0; i < 40; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      const page = list.find((t) => t.type === 'page');
      if (page) return page.webSocketDebuggerUrl;
    } catch { /* not ready */ }
    await sleep(300);
  }
  throw new Error('CDP not available');
}

const ws = new WebSocket(await waitWs());
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let seq = 0;
const pending = new Map();
ws.onmessage = (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
};
const send = (method, params = {}) => new Promise((res) => { const id = ++seq; pending.set(id, res); ws.send(JSON.stringify({ id, method, params })); });

await send('Page.enable');
await send('Runtime.enable');

async function shot(name, url, { width, height, mobile, dsf = 1, waitMs = 9000, inspect }) {
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: dsf, mobile });
  if (mobile) {
    await send('Emulation.setTouchEmulationEnabled', { enabled: true });
    await send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1' });
  } else {
    await send('Emulation.setTouchEmulationEnabled', { enabled: false });
    await send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36' });
  }
  await send('Page.navigate', { url });
  await sleep(waitMs);
  const evalRes = await send('Runtime.evaluate', { returnByValue: true, awaitPromise: true, expression: `(() => { try { return (${inspect.toString()})(); } catch (e) { return { error: String(e) }; } })()` });
  const shotRes = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  const file = path.join(outDir, name + '.png');
  await writeFile(file, Buffer.from(shotRes.result.data, 'base64'));
  console.log(name, JSON.stringify(evalRes.result && evalRes.result.value));
  return file;
}

const ts = Date.now();
const mobileInspect = () => {
  const vw = innerWidth;
  const de = document.documentElement;
  const over = [...document.querySelectorAll('body *')].filter((el) => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.right > vw + 2 && getComputedStyle(el).position !== 'fixed';
  }).slice(0, 6).map((el) => (el.tagName + (el.id ? '#' + el.id : '') + (typeof el.className === 'string' ? '.' + el.className.split(' ').slice(0, 2).join('.') : '')) + ':' + Math.round(el.getBoundingClientRect().right));
  const cta = document.querySelector('.dk-hero-cta');
  const btns = cta ? [...cta.querySelectorAll('.dk-cta')] : [];
  const out = {
    vw, sw: de.scrollWidth, overflow: de.scrollWidth > vw + 2, overflowing: over,
    heroRows: btns.length ? new Set(btns.map((b) => Math.round(b.getBoundingClientRect().top))).size : null,
    heroWrap: cta ? getComputedStyle(cta).flexWrap : null,
    tabs: [...document.querySelectorAll('.prf-videos__langtab')].map((t) => t.textContent),
    cards: document.querySelectorAll('.prf-videos__card').length,
    gridCols: (() => { const g = document.querySelector('.prf-videos__grid'); return g ? getComputedStyle(g).gridTemplateColumns.split(' ').length : null; })(),
    gearVisible: (() => { const g = document.querySelector('.prf-videos__gear'); return g ? getComputedStyle(g).display !== 'none' : null; })(),
    panelVisible: (() => { const p = document.querySelector('.prf-videos__panel'); return p ? !p.hidden : null; })(),
  };
  return out;
};

const desktopInspect = mobileInspect;

await shot('m-home', `https://portfoliorf.ru/?t=${ts}`, { width: 390, height: 844, mobile: true, dsf: 2, inspect: mobileInspect });
await shot('m-videos', `https://portfoliorf.ru/poleznoe/?t=${ts}`, { width: 390, height: 844, mobile: true, dsf: 2, inspect: mobileInspect });
await shot('m-en-home', `https://portfoliorf.ru/en/home-2/?t=${ts}`, { width: 390, height: 844, mobile: true, dsf: 2, inspect: mobileInspect });
await shot('d-en-home', `https://portfoliorf.ru/en/home-2/?t=${ts}`, { width: 1366, height: 900, mobile: false, inspect: desktopInspect });
await shot('m-videos-en', `https://portfoliorf.ru/en/videos/?t=${ts}`, { width: 390, height: 844, mobile: true, dsf: 2, inspect: mobileInspect });

ws.close();
chrome.kill();
await sleep(500);
try { await rm(profile, { recursive: true, force: true }); } catch {}
process.exit(0);
