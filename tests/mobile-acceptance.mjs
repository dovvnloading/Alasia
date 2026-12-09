/** Optional isolated touch acceptance test: node tests/mobile-acceptance.mjs. */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const output = join(root, 'test-results');
await mkdir(output, { recursive: true });
const require = createRequire(import.meta.url);
let playwright;
try { playwright = await import('playwright'); }
catch (error) {
  if (!process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES) throw error;
  playwright = require(join(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES, 'playwright'));
}
let executablePath = process.env.CHROMIUM_EXECUTABLE_PATH, args = [];
if (!executablePath) {
  try {
    const { default: chromium } = await import('@sparticuz/chromium');
    executablePath = await chromium.executablePath(); args = chromium.args;
  } catch { /* Use the browser installed by Playwright. */ }
}

let browser, server, page;
const errors = [];
const results = { startedAt: new Date().toISOString(), checks: [], screenshots: [] };
const settings = { quality: 'balanced', audio: false, reducedMotion: true, largeUI: false };
const snapshot = () => page.evaluate(() => window.__alasia.snapshot());
async function advance(seconds = .15) {
  const s = await snapshot();
  await page.waitForFunction(({ before, seconds }) => {
    const state = window.__alasia.snapshot();
    return state.mode !== 'playing' || state.progress.playSeconds >= before + seconds;
  }, { before: s.progress.playSeconds, seconds }, { polling: 100, timeout: 30_000 });
}
async function capture(name) {
  await page.screenshot({ path: join(output, `${name}.png`), timeout: 60_000 });
  results.screenshots.push(`${name}.png`);
}
async function boxes(names) {
  const result = {};
  for (const name of names) result[name] = await page.locator(name).boundingBox();
  return result;
}
function fullyInViewport(box, viewport) {
  return box && box.x >= 0 && box.y >= 0 && box.x + box.width <= viewport.width + .5 && box.y + box.height <= viewport.height + .5;
}

try {
  server = spawn(process.execPath, ['scripts/serve.mjs', '--port', '0'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] });
  const port = await new Promise((resolvePort, reject) => {
    const timer = setTimeout(() => reject(new Error('Server did not start.')), 10_000);
    server.stdout.on('data', value => {
      const m = value.toString().match(/localhost:(\d+)/);
      if (m) { clearTimeout(timer); resolvePort(Number(m[1])); }
    });
    server.on('error', reject);
    server.on('exit', code => { clearTimeout(timer); reject(new Error(`Server exited ${code}`)); });
  });
  browser = await playwright.chromium.launch({ headless: true, executablePath, args });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  await context.addInitScript(settings => { try { localStorage.setItem('alasia.settings.v1', JSON.stringify(settings)); } catch {} }, settings);
  await context.addInitScript(() => {
    window.__mobilePointerEvents = [];
    for (const type of ['pointerdown', 'pointerup', 'pointercancel', 'gotpointercapture', 'lostpointercapture']) {
      addEventListener(type, event => window.__mobilePointerEvents.push({ type, id: event.pointerId, pointerType: event.pointerType, target: event.target.id, buttons: event.buttons }));
    }
  });
  page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto(`http://127.0.0.1:${port}/?debug=1`, { waitUntil: 'domcontentloaded', timeout: 120_000 });
  await page.locator('#loading').waitFor({ state: 'hidden', timeout: 120_000 });
  await capture('mobile-title');
  await page.locator('#play-button').tap();
  await advance();
  assert.equal(await page.locator('#joystick').isVisible(), true);
  const portraitBoxes = await boxes(['#joystick', '.skill-bar', '.player-panel', '.quest-tracker', '.map-cluster', '.pocket-panel']);
  for (const [name, box] of Object.entries(portraitBoxes)) assert.ok(fullyInViewport(box, { width: 390, height: 844 }), `${name} must fit the portrait viewport.`);
  results.portraitBoxes = portraitBoxes;
  console.log('Mobile: loaded, entered Marlbank, and all primary HUD blocks fit 390×844.');

  const joystick = await page.locator('#joystick').boundingBox();
  const brace = await page.locator('#brace-button').boundingBox();
  const cdp = await context.newCDPSession(page);
  const joy = { id: 1, x: joystick.x + joystick.width / 2, y: joystick.y + joystick.height / 2 };
  const hold = { id: 2, x: brace.x + brace.width / 2, y: brace.y + brace.height / 2 };
  const before = await snapshot();
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [joy] });
  joy.x += 30;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [joy] });
  await advance(.30);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [joy, hold] });
  await advance(.20);
  assert.equal(await page.locator('#brace-button').evaluate(el => el.classList.contains('active')), true);
  // The point list describes active contacts. Removing one contact through a
  // move preserves the other; touchEnd([]) ends the remaining contact below.
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [hold] });
  await advance(.20);
  assert.equal(await page.locator('#brace-button').evaluate(el => el.classList.contains('active')), true, 'The other thumb must remain braced after joystick release.');
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await advance(.15);
  assert.equal(await page.locator('#brace-button').evaluate(el => el.classList.contains('active')), false);
  const after = await snapshot();
  results.touchMovement = { before: before.player, after: after.player };
  assert.ok(Math.hypot(after.player.x - before.player.x, after.player.z - before.player.z) > .25);
  results.checks.push('Trusted multi-touch joystick movement, simultaneous brace, independent joystick release, and brace release.');
  results.pointerEvents = await page.evaluate(() => window.__mobilePointerEvents);
  console.log('Mobile: simultaneous joystick/brace and independent finger release passed.');
  await capture('mobile-gameplay');

  if (await page.locator('#interact-button').isVisible()) {
    await page.locator('#interact-button').tap();
    await page.locator('#dialogue').waitFor({ state: 'visible' });
    await capture('mobile-dialogue');
    assert.ok(fullyInViewport(await page.locator('#dialogue').boundingBox(), { width: 390, height: 844 }));
    await page.locator('#dialogue-actions button').tap();
    assert.equal((await snapshot()).progress.started, true);
    results.checks.push('Siv conversation accepted by touch and fitted the portrait viewport.');
  }
  await page.locator('#journal-button').tap();
  await page.locator('#modal-title').filter({ hasText: 'The field folio' }).waitFor();
  await capture('mobile-journal');
  const paused = await snapshot();
  await page.waitForTimeout(400);
  assert.equal((await snapshot()).progress.playSeconds, paused.progress.playSeconds);
  await page.locator('#modal-close').tap();
  await page.locator('#mini-map-button').tap();
  await page.locator('#large-map').waitFor({ state: 'visible' });
  await capture('mobile-chart');
  await page.locator('#modal-close').tap();
  await page.locator('#pause-button').tap();
  await capture('mobile-pause');
  await page.getByRole('button', { name: 'Return to Marlbank' }).tap();
  results.checks.push('Touch journal, shore chart and pause/resume; simulation remained stopped while a panel was open.');

  await page.setViewportSize({ width: 844, height: 390 });
  await advance(.8);
  await advance(.15);
  const landscapeBoxes = await boxes(['#joystick', '.skill-bar', '.player-panel', '.quest-tracker', '.map-cluster', '.pocket-panel']);
  for (const [name, box] of Object.entries(landscapeBoxes)) assert.ok(fullyInViewport(box, { width: 844, height: 390 }), `${name} must fit the landscape viewport.`);
  results.landscapeBoxes = landscapeBoxes;
  await capture('mobile-landscape');
  results.checks.push('844×390 landscape keeps primary control/HUD bounds in the viewport.');
  assert.deepEqual(errors, [], 'No browser/application errors expected.');
  results.consoleErrors = errors;
  results.finishedAt = new Date().toISOString();
  await writeFile(join(output, 'mobile-acceptance-results.json'), JSON.stringify(results, null, 2));
  console.log(JSON.stringify(results, null, 2));
} catch (error) {
  results.error = error.stack;
  results.consoleErrors = errors;
  if (page) { try { results.failedSnapshot = await snapshot(); results.pointerEvents = await page.evaluate(() => window.__mobilePointerEvents); await capture('mobile-failure'); } catch {} }
  await writeFile(join(output, 'mobile-acceptance-results.json'), JSON.stringify(results, null, 2));
  throw error;
} finally {
  if (browser) await browser.close();
  if (server) server.kill('SIGTERM');
}
