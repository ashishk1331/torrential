// The layout test: serves the built web app with recorded answers and checks every page at every size
// in headless Chromium. It needs no engine and no internet. Build the app or pass `--web <dir>`.
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { apiReply, eventStream, hash, PNG } from './fixtures.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '../../..');
const args = process.argv.slice(2);
const option = (name, fallback) => {
  const at = args.indexOf(`--${name}`);
  return at >= 0 && at + 1 < args.length ? args[at + 1] : fallback;
};
const recordBaseline = args.includes('--record-baseline');
const outDir = path.resolve(option('out', 'layout-out'));
const baselineFile = path.join(here, 'baseline.json');
const onlySize = option('size', '');
const onlyPage = option('page', '');

const SIZES = [
  { name: 'portrait-320', width: 320, height: 568, touch: true },
  { name: 'portrait-412', width: 412, height: 892, touch: true },
  { name: 'landscape-640', width: 640, height: 360, touch: true },
  { name: 'landscape-892', width: 892, height: 412, touch: true },
  { name: 'tablet-800x1280', width: 800, height: 1280, touch: true },
  { name: 'tablet-1280x800', width: 1280, height: 800, touch: true },
  { name: 'desktop-1440', width: 1440, height: 900, touch: false },
  { name: 'tv-1920', width: 1920, height: 1080, touch: false, tv: true },
];

const PAGES = [
  {
    name: 'home',
    path: '/',
    ready: () => document.body.innerText.includes('Continue watching') && document.body.innerText.includes('Trending this week'),
  },
  {
    name: 'home-search',
    path: '/?q=night',
    ready: () => document.body.innerText.includes('Night of the Living Dead') && !!document.querySelector('input[type=search]'),
  },
  {
    name: 'title-film',
    path: '/title/tt0063350',
    ready: () => document.body.innerText.includes('Horror, Thriller') && !!document.querySelector('a[href*="/play/"]'),
  },
  {
    name: 'title-series',
    path: '/title/tt0903747',
    ready: () => document.body.innerText.includes('Episodes') && document.querySelectorAll('main ol li').length >= 7,
  },
  {
    name: 'torrents',
    path: '/torrents?q=sintel',
    ready: () => document.querySelectorAll('main ol li').length >= 12,
  },
  {
    name: 'downloads',
    path: '/downloads',
    ready: () => document.body.innerText.includes('Breaking Bad') && document.body.innerText.includes('Night of the Living Dead'),
  },
  {
    name: 'devices',
    path: '/devices',
    ready: () => document.body.innerText.includes('482 913') && document.body.innerText.includes('Paired'),
  },
  {
    name: 'settings',
    path: '/settings',
    ready: () => !!document.querySelector('#tmdb-key') && document.body.innerText.includes('Connected as ashish'),
  },
  {
    name: 'player',
    path: `/watch/${hash(33)}`,
    ready: () => !!document.querySelector('button[aria-label="Settings"]'),
    noTouchControls: true,
  },
];

const failures = [];
const fail = (where, message, detail = '') => {
  failures.push(`${where}: ${message}${detail ? ` — ${detail}` : ''}`);
  console.log(`FAIL ${where}: ${message}${detail ? ` — ${detail}` : ''}`);
};

function buildWeb() {
  const given = option('web', '');
  if (given) return path.resolve(given);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'torrential-web-'));
  console.log('layout-test: building the web app');
  execFileSync(path.join(repoRoot, 'pkg/wasm/build.sh'), [dir], { stdio: 'inherit', cwd: repoRoot });
  return dir;
}

function findChrome() {
  const candidates = [process.env.CHROME_PATH, process.env.PUPPETEER_EXECUTABLE_PATH];
  const cache = path.join(os.homedir(), '.cache/ms-playwright');
  if (fs.existsSync(cache)) {
    for (const entry of fs.readdirSync(cache).filter((n) => n.startsWith('chromium-')).sort().reverse()) {
      candidates.push(path.join(cache, entry, 'chrome-linux64/chrome'));
      candidates.push(path.join(cache, entry, 'chrome-linux/chrome'));
    }
  }
  candidates.push(
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/microsoft-edge',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  );
  for (const candidate of candidates) {
    if (candidate && fs.existsSync(candidate)) return candidate;
  }
  throw new Error('No Chrome or Chromium found. Set CHROME_PATH.');
}

function mimeOf(file) {
  if (file.endsWith('.html')) return 'text/html; charset=utf-8';
  if (file.endsWith('.css')) return 'text/css; charset=utf-8';
  if (file.endsWith('.js')) return 'text/javascript; charset=utf-8';
  if (file.endsWith('.wasm')) return 'application/wasm';
  if (file.endsWith('.woff2')) return 'font/woff2';
  if (file.endsWith('.webm')) return 'video/webm';
  return 'application/octet-stream';
}

function startServer(webDir) {
  const sample = fs.readFileSync(path.join(here, 'sample.webm'));
  const sockets = new Set();
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    const pathname = url.pathname;
    if (pathname === '/api/events') {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      });
      res.write(eventStream());
      sockets.add(res);
      res.on('close', () => sockets.delete(res));
      return;
    }
    if (pathname.startsWith('/api/')) {
      let body = '';
      req.on('data', (chunk) => { body += chunk; });
      req.on('end', () => {
        const reply = apiReply(pathname, url.searchParams, body);
        if (!reply) {
          res.writeHead(404, { 'Content-Type': 'application/json' });
          res.end('{"error":{"code":"internal","message":"No recorded answer"}}');
          return;
        }
        res.writeHead(reply.status, {
          'Content-Type': reply.type,
          'Cache-Control': 'no-store',
          'Content-Length': Buffer.byteLength(reply.body),
        });
        res.end(reply.body);
      });
      return;
    }
    if (pathname === '/sample.webm') {
      const range = req.headers.range;
      if (range) {
        const match = /bytes=(\d*)-(\d*)/.exec(range);
        const start = match && match[1] ? Number(match[1]) : 0;
        const end = match && match[2] ? Math.min(Number(match[2]), sample.length - 1) : sample.length - 1;
        res.writeHead(206, {
          'Content-Type': 'video/webm',
          'Accept-Ranges': 'bytes',
          'Content-Range': `bytes ${start}-${end}/${sample.length}`,
          'Content-Length': end - start + 1,
          'Cache-Control': 'no-store',
        });
        res.end(sample.subarray(start, end + 1));
      } else {
        res.writeHead(200, {
          'Content-Type': 'video/webm',
          'Accept-Ranges': 'bytes',
          'Content-Length': sample.length,
          'Cache-Control': 'no-store',
        });
        res.end(sample);
      }
      return;
    }
    if (pathname === '/api/tmdb/image' || pathname === '/api/title/art') {
      res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'no-store' });
      res.end(PNG);
      return;
    }
    let file;
    if (pathname.startsWith('/assets/')) {
      file = path.join(webDir, pathname);
    } else if (/\.[a-z0-9]+$/i.test(pathname)) {
      file = path.join(webDir, pathname);
    } else {
      file = path.join(webDir, 'index.html');
    }
    if (!file.startsWith(webDir) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('Not found');
      return;
    }
    let body = fs.readFileSync(file);
    if (url.searchParams.has('app') && file.endsWith('index.html')) {
      let html = body.toString();
      if (url.searchParams.get('app') === '1') {
        html = html
          .replace('<html lang="en" class="scheme-only-dark">', '<html lang="en" class="scheme-only-dark" data-torrential-app="starting">')
          .replace('    <meta name="theme-color" content="#14120f" />', '    <meta name="theme-color" content="#14120f" />\n    <meta name="torrential-app" content="1" />');
      } else {
        html = html
          .replace(' data-torrential-app="starting"', '')
          .replace('    <meta name="torrential-app" content="1" />\n', '');
      }
      body = Buffer.from(html);
    }
    res.writeHead(200, {
      'Content-Type': mimeOf(file),
      'Content-Length': body.length,
      'Cache-Control': pathname.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-store',
    });
    res.end(body);
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      resolve({
        url: `http://127.0.0.1:${server.address().port}`,
        close: () => {
          for (const socket of sockets) socket.destroy();
          server.close();
        },
      });
    });
  });
}

async function settle(page) {
  await page.evaluate(async () => {
    const nap = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    if (document.fonts?.ready) await Promise.race([document.fonts.ready, nap(1000)]);
    await Promise.race([
      Promise.all([...document.images].filter((img) => !img.complete && !img.loading?.length).map((img) => new Promise((resolve) => {
        img.addEventListener('load', resolve, { once: true });
        img.addEventListener('error', resolve, { once: true });
      }))),
      nap(1000),
    ]);
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
}

async function openPage(browser, baseUrl, spec, size, pageSpec) {
  const context = await browser.createBrowserContext();
  if (process.env.LAYOUT_DEBUG) console.log('  context');
  const page = await context.newPage();
  await page.setViewport({
    width: size.width,
    height: size.height,
    isMobile: size.touch,
    hasTouch: size.touch,
    deviceScaleFactor: 1,
  });
  if (size.tv) await page.setExtraHTTPHeaders({});
  const sep = pageSpec.path.includes('?') ? '&' : '?';
  const address = `${baseUrl}${pageSpec.path}${size.tv ? `${sep}tv=on` : ''}`;
  if (process.env.LAYOUT_DEBUG) console.log('  goto', address);
  await page.goto(address, { waitUntil: 'domcontentloaded' });
  if (process.env.LAYOUT_DEBUG) console.log('  wait ready');
  await page.waitForFunction(pageSpec.ready, { timeout: 15000 });
  if (process.env.LAYOUT_DEBUG) console.log('  settle');
  await settle(page);
  await new Promise((resolve) => setTimeout(resolve, 250));
  if (process.env.LAYOUT_DEBUG) console.log('  opened');
  return { context, page };
}

const MEASURE_SCRIPT = () => {
  const bounds = (el) => {
    const r = el.getBoundingClientRect();
    return { x: Math.round(r.x * 10) / 10, y: Math.round(r.y * 10) / 10, w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10 };
  };
  const inScroller = (el) => {
    for (let node = el.parentElement; node; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (style.overflowX === 'auto' || style.overflowX === 'scroll') return true;
    }
    return false;
  };
  const visible = (el) => {
    const style = getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  const controls = [...document.querySelectorAll('a[href], button, input:not([type=hidden]), select, textarea, label, [role=button], [role=menuitem], [role=menuitemradio]')];
  const vw = window.innerWidth;
  const sideways = Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) > vw + 1;
  const outside = [];
  for (const el of controls) {
    if (!visible(el)) continue;
    if (el.closest('[aria-hidden="true"]')) continue;
    if (inScroller(el)) continue;
    const r = el.getBoundingClientRect();
    if (r.left < -1 || r.right > vw + 1) {
      outside.push({ tag: el.tagName, text: (el.innerText || el.getAttribute('aria-label') || '').trim().slice(0, 40), rect: bounds(el) });
    }
  }
  const small = [];
  for (const el of controls) {
    if (!visible(el)) continue;
    if (el.closest('[aria-hidden="true"]')) continue;
    if (el.matches('input[type=radio], input[type=checkbox]') && el.closest('label')) continue;
    if (el.tagName === 'LABEL' && el.hasAttribute('for')) continue;
    const p = el.closest('p');
    if (el.tagName === 'A' && p && p.innerText.trim() !== el.innerText.trim()) continue;
    if (el.disabled) continue;
    const r = el.getBoundingClientRect();
    let w = r.width;
    let h = r.height;
    if (el.classList.contains('hit-area')) {
      const after = getComputedStyle(el, '::after');
      w = Math.max(w, parseFloat(after.width) || 0);
      h = Math.max(h, parseFloat(after.height) || 0);
    }
    if (w < 43.5 || h < 43.5) {
      small.push({ tag: el.tagName, text: (el.innerText || el.getAttribute('aria-label') || el.getAttribute('placeholder') || '').trim().slice(0, 40), w: Math.round(w * 10) / 10, h: Math.round(h * 10) / 10, cls: el.className?.toString().slice(0, 80) });
    }
  }
  return { sideways, outside, small, scrollWidth: document.documentElement.scrollWidth, innerWidth: vw };
};

async function checkLayout(page, where, size) {
  const measured = await page.evaluate(MEASURE_SCRIPT);
  if (measured.sideways) fail(where, `page scrolls sideways (${measured.scrollWidth}px > ${measured.innerWidth}px)`);
  if (measured.outside.length) fail(where, 'controls outside the screen', JSON.stringify(measured.outside.slice(0, 4)));
  if (size.touch && measured.small.length) fail(where, 'tap areas smaller than 44 by 44', JSON.stringify(measured.small.slice(0, 8)));
}

async function checkPlayVisible(page, where) {
  const play = await page.evaluate(() => {
    const links = [...document.querySelectorAll('a[href*="/play/"]')];
    const found = links.find((a) => /^(Play|Resume)\b/.test(a.innerText.trim()));
    if (!found) return { ok: false, reason: 'no Play link' };
    const r = found.getBoundingClientRect();
    return {
      ok: r.top >= 0 && r.bottom <= window.innerHeight + 0.5 && r.left >= 0 && r.right <= window.innerWidth + 0.5,
      rect: { top: r.top, bottom: r.bottom, left: r.left, right: r.right },
      viewport: { width: window.innerWidth, height: window.innerHeight },
    };
  });
  if (!play.ok) fail(where, 'Play is not visible without scrolling', JSON.stringify(play));
}

async function checkBottomClearance(page, where) {
  const clearance = await page.evaluate(async () => {
    window.scrollTo(0, document.documentElement.scrollHeight);
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const nav = document.querySelector('nav[aria-label="Main"]');
    if (!nav) return { ok: true, nav: false };
    const navRect = nav.getBoundingClientRect();
    const main = document.querySelector('main');
    if (!main) return { ok: true, nav: true };
    let lowest = -Infinity;
    let what = '';
    for (const el of main.querySelectorAll('*')) {
      if (nav.contains(el)) continue;
      if (el.closest('[aria-hidden="true"]')) continue;
      const style = getComputedStyle(el);
      if (style.position === 'fixed' || style.display === 'none' || style.visibility === 'hidden') continue;
      if (el.children.length > 0 && !el.matches('a,button,input,select,textarea,img')) {
        // Only leaf content matters for what is hidden behind the bar.
        if (el.textContent.trim() === '') continue;
      }
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if (r.bottom > lowest) { lowest = r.bottom; what = `${el.tagName}.${el.className?.toString().slice(0, 40)}`; }
    }
    return { ok: lowest <= navRect.top + 1, nav: true, navTop: navRect.top, lowest, what };
  });
  if (!clearance.ok) fail(where, 'content is behind the bottom navigation at the end of the page', JSON.stringify(clearance));
}

function geometrySnapshot(page) {
  return page.evaluate(() => {
    const pick = (selector) => {
      const el = document.querySelector(selector);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)];
    };
    return {
      width: document.documentElement.scrollWidth,
      anchors: {
        header: pick('header'),
        nav: pick('nav[aria-label="Main"]'),
        main: pick('main'),
        search: pick('input[type=search]'),
        heading: pick('main h1'),
        season: pick('select[name="season"]'),
        token: pick('#tmdb-key'),
        video: pick('video'),
        settingsButton: pick('button[aria-label="Settings"]'),
      },
    };
  });
}

function compareGeometry(where, current, expected) {
  if (!expected) {
    fail(where, 'missing baseline for TV or desktop');
    return;
  }
  if (current.width !== expected.width) {
    fail(where, 'desktop/TV page width changed', `${current.width} != ${expected.width}`);
    return;
  }
  for (const [name, rect] of Object.entries(current.anchors)) {
    const before = expected.anchors[name];
    if (!before && !rect) continue;
    if (!before || !rect || rect.some((v, i) => Math.abs(v - before[i]) > 2)) {
      fail(where, `desktop/TV ${name} changed`, `${JSON.stringify(rect)} != ${JSON.stringify(before)}`);
    }
  }
  console.log(`ok   ${where}`);
}

async function openAt(browser, baseUrl, size, pageSpec, width = size.width, height = size.height) {
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  await page.setViewport({ width, height, isMobile: size.touch, hasTouch: size.touch, deviceScaleFactor: 1 });
  const sep = pageSpec.path.includes('?') ? '&' : '?';
  await page.goto(`${baseUrl}${pageSpec.path}${size.tv ? `${sep}tv=on` : ''}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(pageSpec.ready, { timeout: 15000 });
  await settle(page);
  return { context, page };
}

async function bottomNavKeyboardChecks(browser, baseUrl) {
  const size = { touch: true, tv: false };
  const spec = PAGES.find((p) => p.name === 'torrents');
  const { context, page } = await openAt(browser, baseUrl, size, spec, 412, 892);
  const visible = () => page.evaluate(() => {
    const nav = document.querySelector('nav[aria-label="Main"]');
    return !!nav && getComputedStyle(nav).display !== 'none';
  });
  try {
    if (!(await visible())) fail('bottom-nav:keyboard', 'bottom navigation is not visible on a portrait phone');
    await page.focus('input[type=search]');
    await settle(page);
    if (await visible()) fail('bottom-nav:keyboard', 'bottom navigation stays visible while a text field has focus');
    await page.evaluate(() => document.activeElement?.blur());
    await settle(page);
    if (!(await visible())) fail('bottom-nav:keyboard', 'bottom navigation did not come back after the text field lost focus');

    const label = await page.evaluate(() => {
      const found = [...document.querySelectorAll('label')].find((el) => el.innerText.trim() === 'Everything');
      if (!found) return null;
      const r = found.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });
    if (!label) fail('bottom-nav:keyboard', 'the Everything radio label was not found');
    else {
      await page.mouse.click(label.x, label.y);
      await settle(page);
      const state = await page.evaluate(() => ({
        radioFocused: document.activeElement?.matches('input[type=radio]') ?? false,
        checked: [...document.querySelectorAll('input[name=scope]')].some((el) => el.checked && el.closest('label')?.innerText.trim() === 'Everything'),
      }));
      if (!state.checked) fail('bottom-nav:keyboard', 'the Everything radio did not get selected');
      if (!(await visible())) fail('bottom-nav:keyboard', 'pressing the Video/Everything radio button hid the bottom navigation');
      else if (state.radioFocused && (await visible())) console.log('ok   bottom-nav:keyboard');
    }
  } finally {
    await context.close().catch(() => {});
  }
}

async function appHeaderChecks(browser, baseUrl) {
  {
    const context = await browser.createBrowserContext();
    const page = await context.newPage();
    await page.setViewport({ width: 412, height: 892, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
    await page.goto(`${baseUrl}/?app=1`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => !!document.querySelector('#torrential-starting'), { timeout: 15000 });
    await settle(page);
    const state = await page.evaluate(() => ({
      meta: !!document.querySelector('meta[name=torrential-app]'),
      visible: getComputedStyle(document.querySelector('#torrential-starting')).visibility,
    }));
    if (!state.meta || state.visible !== 'visible') fail('app-header', 'the app starting circle is not visible while starting', JSON.stringify(state));
    else console.log('ok   app-header');
    await page.evaluate(() => { document.documentElement.dataset.torrentialApp = 'ready'; });
    await settle(page);
    const hidden = await page.evaluate(() => getComputedStyle(document.querySelector('#torrential-starting')).visibility);
    if (hidden !== 'hidden') fail('app-header-ready', 'the starting circle stayed visible once ready');
    else console.log('ok   app-header-ready');
    await context.close();
  }
  {
    const context = await browser.createBrowserContext();
    const page = await context.newPage();
    await page.setViewport({ width: 412, height: 892, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
    await page.goto(baseUrl + '/?app=0', { waitUntil: 'domcontentloaded' });
    await settle(page);
    const absent = await page.evaluate(() => !document.querySelector('#torrential-starting') && !document.querySelector('meta[name=torrential-app]'));
    if (!absent) fail('app-header-absent', 'the desktop page contains the Android starting circle');
    else console.log('ok   app-header-absent');
    await context.close();
  }
}

async function rotationChecks(browser, baseUrl) {
  const phone = { touch: true, tv: false };
  const home = PAGES.find((p) => p.name === 'home');
  const player = PAGES.find((p) => p.name === 'player');

  // Typed text survives rotation.
  {
    const { context, page } = await openAt(browser, baseUrl, phone, home, 412, 892);
    await page.evaluate(() => { window.__layoutMarker = 1; });
    await page.focus('input[type=search]');
    await page.type('input[type=search]', 'night of');
    await page.setViewport({ width: 892, height: 412, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
    await settle(page);
    const result = await page.evaluate(() => ({ value: document.querySelector('input[type=search]')?.value, marker: window.__layoutMarker }));
    if (result.value !== 'night of' || result.marker !== 1) fail('rotate:typed', 'typed text was not kept', JSON.stringify(result));
    else console.log('ok   rotate:typed');
    await context.close();
  }

  // An open menu survives rotation.
  {
    const { context, page } = await openAt(browser, baseUrl, phone, player, 412, 892);
    await page.evaluate(() => { window.__layoutMarker = 1; });
    await page.hover('video');
    await page.waitForFunction(() => !!document.querySelector('button[aria-label="Settings"]'), { timeout: 8000 });
    await page.click('button[aria-label="Settings"]');
    await page.waitForFunction(() => !!document.querySelector('[role=menu]'), { timeout: 3000 });
    await page.setViewport({ width: 892, height: 412, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
    await settle(page);
    const open = await page.evaluate(() => ({ menu: !!document.querySelector('[role=menu]'), marker: window.__layoutMarker }));
    if (!open.menu || open.marker !== 1) fail('rotate:menu', 'open menu was not kept', JSON.stringify(open));
    else console.log('ok   rotate:menu');
    await context.close();
  }

  // A playing video survives rotation.
  {
    const { context, page } = await openAt(browser, baseUrl, phone, player, 412, 892);
    await page.waitForFunction(() => {
      const video = document.querySelector('video');
      return video && video.readyState >= 2 && video.currentTime > 0.2;
    }, { timeout: 12000 });
    const before = await page.evaluate(() => {
      window.__layoutVideo = document.querySelector('video');
      return { time: document.querySelector('video').currentTime, src: document.querySelector('video').currentSrc };
    });
    await page.setViewport({ width: 892, height: 412, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
    await page.waitForFunction(() => {
      const video = document.querySelector('video');
      return video && video === window.__layoutVideo && video.currentTime >= 0.1;
    }, { timeout: 5000 });
    const after = await page.evaluate(() => ({
      same: document.querySelector('video') === window.__layoutVideo,
      time: document.querySelector('video').currentTime,
      src: document.querySelector('video').currentSrc,
    }));
    if (!after.same || after.src !== before.src || after.time < before.time - 0.5) {
      fail('rotate:video', 'playing video was not kept', JSON.stringify({ before, after }));
    } else console.log('ok   rotate:video');
    await context.close();
  }
}

async function main() {
  const webDir = buildWeb();
  const server = await startServer(webDir);
  const browser = await puppeteer.launch({
    executablePath: findChrome(),
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--autoplay-policy=no-user-gesture-required',
      '--hide-scrollbars',
    ],
  });
  fs.mkdirSync(outDir, { recursive: true });
  const baseline = recordBaseline ? {} : fs.existsSync(baselineFile) ? JSON.parse(fs.readFileSync(baselineFile, 'utf8')) : null;

  let checks = 0;
  for (const size of SIZES) {
    if (onlySize && size.name !== onlySize) continue;
    const sizeDir = path.join(outDir, size.name);
    fs.mkdirSync(sizeDir, { recursive: true });
    for (const spec of PAGES) {
      if (onlyPage && spec.name !== onlyPage) continue;
      const where = `${size.name} ${spec.name}`;
      console.log(`...  ${where}`);
      const { context, page } = await openPage(browser, server.url, spec, size, spec);
      try {
        await checkLayout(page, where, size);
        if (size.name.startsWith('landscape-') && (spec.name === 'title-film' || spec.name === 'title-series')) {
          await checkPlayVisible(page, where);
        }
        if (size.name.startsWith('portrait-') && spec.name !== 'player') {
          await checkBottomClearance(page, where);
        }
        if (size.name.startsWith('desktop-') || size.name.startsWith('tv-')) {
          const snapshot = await geometrySnapshot(page);
          if (recordBaseline) baseline[where] = snapshot;
          else compareGeometry(where, snapshot, baseline?.[where]);
        }
        await page.screenshot({ path: path.join(sizeDir, `${spec.name}.png`) });
        checks++;
      } catch (error) {
        fail(where, 'test step threw', error.message);
      } finally {
        await context.close().catch(() => {});
      }
    }
  }

  await bottomNavKeyboardChecks(browser, server.url);
  await rotationChecks(browser, server.url);
  await appHeaderChecks(browser, server.url);

  if (recordBaseline) {
    fs.writeFileSync(baselineFile, JSON.stringify(baseline, null, 1));
    console.log(`layout-test: recorded desktop and TV baseline in ${baselineFile}`);
  }

  await browser.close();
  server.close();
  console.log(`layout-test: ${checks} page checks, ${failures.length} failures, screenshots in ${outDir}`);
  if (failures.length) process.exit(1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
