/**
 * Short acceptance check of the deployed GitHub Pages game. It uses an isolated
 * browser and real controls; only presentation settings are initialized.
 *
 * Local: npm install --no-save playwright && npx playwright install chromium
 * CI pins playwright@1.62.1 and @sparticuz/chromium@158.0.1 in the Pages workflow.
 * CHROMIUM_EXECUTABLE_PATH may select an already installed browser locally.
 */
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const output = join(root, 'test-results');
const require = createRequire(import.meta.url);
const url = 'https://dovvnloading.github.io/Alasia/?debug=1';
const viewport = { width: 960, height: 640 };
const settings = { quality: 'balanced', audio: false, reducedMotion: true, largeUI: false };
const requiredModules = [
  'main.js', 'player-combat.js', 'world.js', 'world-art.js', 'characters.js', 'bridleshell.js',
  'systems.js', 'ui.js', 'effects.js', 'audio.js',
  'equipment.js', 'equipment-comparison.js', 'encounters.js', 'salvage-art.js',
  'vendor/three.module.js', 'vendor/three.core.min.js',
];
const report = {
  url, startedAt: new Date().toISOString(), viewport, settings,
  commit: process.env.GITHUB_SHA ?? null,
  workflowRun: process.env.GITHUB_RUN_ID ?? null,
  inputMethod: 'Real keyboard and UI controls; settings initialization only; read-only diagnostics.',
  checks: [], screenshots: [], resources: [], consoleErrors: [], pageErrors: [],
  failedRequests: [], httpErrors: [], pass: false,
};
let browser, page, deadline;
await mkdir(output, { recursive: true });

async function packageVersion(name) {
  let directory = dirname(require.resolve(name));
  for (let i = 0; i < 7; i++) {
    try {
      const info = JSON.parse(await readFile(join(directory, 'package.json'), 'utf8'));
      if (info.name === name) return info.version;
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
    const parent = dirname(directory);
    if (parent === directory) break;
    directory = parent;
  }
  return 'unavailable';
}

const snapshot = () => page.evaluate(() => window.__alasia?.snapshot());
async function advance(seconds) {
  const before = await snapshot();
  await page.waitForFunction(({ start, seconds }) => {
    const state = window.__alasia.snapshot();
    return state.mode !== 'playing' || state.progress.playSeconds >= start + seconds;
  }, { start: before.progress.playSeconds, seconds }, { timeout: 20_000, polling: 100 });
}
async function capture(name) {
  await page.screenshot({ path: join(output, `${name}.png`), timeout: 20_000 });
  report.screenshots.push(`${name}.png`);
}

async function smoke() {
  let playwright;
  try { playwright = await import('playwright'); }
  catch (error) {
    if (!process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES) {
      throw new Error('Playwright is not installed. Run npm install --no-save playwright, then npx playwright install chromium.', { cause: error });
    }
    playwright = require(join(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES, 'playwright'));
  }
  report.playwrightVersion = await packageVersion('playwright').catch(() => 'runtime-provided');
  let executablePath = process.env.CHROMIUM_EXECUTABLE_PATH;
  let args = [];
  report.browserSource = executablePath ? 'CHROMIUM_EXECUTABLE_PATH' : 'Playwright-installed Chromium';
  if (!executablePath) {
    let portable;
    try { ({ default: portable } = await import('@sparticuz/chromium')); }
    catch (error) {
      if (!['ERR_MODULE_NOT_FOUND', 'MODULE_NOT_FOUND'].includes(error.code)) throw error;
    }
    if (portable) {
      report.portableChromiumVersion = await packageVersion('@sparticuz/chromium');
      executablePath = await portable.executablePath();
      args = portable.args;
      report.browserSource = '@sparticuz/chromium';
    }
  }
  if (process.env.GITHUB_ACTIONS === 'true') {
    assert.equal(report.playwrightVersion, '1.62.1', 'CI must install the pinned Playwright package.');
    assert.equal(report.portableChromiumVersion, '158.0.1', 'CI must install the pinned portable Chromium package.');
    assert.equal(report.browserSource, '@sparticuz/chromium', 'CI must use the pinned portable browser.');
  }
  browser = await playwright.chromium.launch({ executablePath, args, headless: true, timeout: 30_000 });
  report.browserVersion = browser.version();
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
  await context.addInitScript(settings => {
    // Failed-navigation documents can disallow storage. That must not turn a
    // network error into a misleading application error in this acceptance log.
    try { localStorage.setItem('alasia.settings.v1', JSON.stringify(settings)); } catch {}
  }, settings);
  page = await context.newPage();
  page.setDefaultTimeout(15_000);
  page.on('pageerror', error => report.pageErrors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') report.consoleErrors.push(message.text()); });
  page.on('requestfailed', request => report.failedRequests.push({ url: request.url(), error: request.failure()?.errorText }));
  page.on('response', response => {
    const resource = { url: response.url(), status: response.status(), type: response.request().resourceType() };
    report.resources.push(resource);
    if (resource.status >= 400) report.httpErrors.push(resource);
  });

  const response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45_000 });
  report.documentStatus = response?.status();
  assert.ok(response?.ok(), `Published document must return HTTP success; received ${report.documentStatus}.`);
  await page.locator('#loading').waitFor({ state: 'hidden', timeout: 45_000 });
  await page.waitForFunction(() => {
    const state = window.__alasia?.snapshot();
    return state?.mode === 'menu' && state.render.calls > 0;
  }, undefined, { timeout: 20_000 });
  for (const module of requiredModules) {
    const pathname = `/Alasia/game/${module}`;
    assert.ok(report.resources.some(resource => new URL(resource.url).pathname === pathname && resource.status >= 200 && resource.status < 300), `Required module did not load successfully: ${pathname}`);
  }
  report.readyRender = (await snapshot()).render;
  report.checks.push('Published HTTPS document and all required game modules loaded successfully.');
  report.checks.push('The renderer reached the main menu and issued draw calls.');

  await page.locator('#play-button').click();
  await advance(.1);
  const before = await snapshot();
  assert.equal(before.mode, 'playing');
  await page.keyboard.down('d');
  try { await advance(.65); }
  finally { await page.keyboard.up('d'); }
  await advance(.1);
  const moved = await snapshot();
  assert.ok(Math.hypot(moved.player.x - before.player.x, moved.player.z - before.player.z) > .5, 'Keyboard movement must change the actual player position.');
  report.movement = { before: before.player, after: moved.player };
  report.checks.push('Entered Marlbank and moved using actual keyboard input.');

  await page.keyboard.press('e');
  await page.locator('#dialogue').waitFor({ state: 'visible' });
  report.dialogueSpeaker = await page.locator('#dialogue-name').innerText();
  assert.equal(report.dialogueSpeaker, 'Siv');
  await page.locator('#dialogue-actions button').click();
  report.afterInteraction = await snapshot();
  assert.equal(report.afterInteraction.progress.started, true, 'Siv’s conversation must start the work order.');
  report.checks.push('Spoke with Siv and accepted the work order.');
  await capture('published-gameplay');

  await page.keyboard.press('Escape');
  await page.locator('#modal-backdrop').waitFor({ state: 'visible' });
  const paused = await snapshot();
  await page.waitForTimeout(600);
  const stillPaused = await snapshot();
  assert.equal(paused.mode, 'paused');
  assert.equal(stillPaused.progress.playSeconds, paused.progress.playSeconds, 'Pause must stop simulation time.');
  assert.deepEqual(stillPaused.player, paused.player, 'Pause must preserve player state.');
  report.checks.push('Pause opened and stopped simulation advancement.');
  await capture('published-pause');
  assert.deepEqual(report.pageErrors, [], 'Application errors were reported.');
  assert.deepEqual(report.consoleErrors, [], 'Browser console errors were reported.');
  assert.deepEqual(report.failedRequests, [], 'Resource requests failed.');
  assert.deepEqual(report.httpErrors, [], 'Resources returned HTTP errors.');
  report.pass = true;
}

try {
  await Promise.race([
    smoke(),
    new Promise((_, reject) => { deadline = setTimeout(() => reject(new Error('Published smoke exceeded its three-minute execution limit.')), 180_000); }),
  ]);
} catch (error) {
  report.pass = false;
  report.error = error.stack;
  if (page && !page.isClosed()) {
    try {
      report.visibleText = (await page.locator('body').innerText({ timeout: 3_000 })).slice(0, 12_000);
      await capture('published-smoke-failure');
    } catch { /* Preserve the original failure even if the page or GPU is lost. */ }
  }
  process.exitCode = 1;
} finally {
  clearTimeout(deadline);
  report.finishedAt = new Date().toISOString();
  await writeFile(join(output, 'published-smoke-results.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(report, null, 2));
  if (browser) await browser.close();
}
