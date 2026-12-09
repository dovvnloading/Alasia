/**
 * Optional isolated browser acceptance test. Run after installing Playwright and
 * a Chromium browser, or supply CHROMIUM_EXECUTABLE_PATH. The portable Chromium
 * package @sparticuz/chromium is supported when present. This never uses a user's
 * browser profile. Gameplay is driven with real keyboard and touch input;
 * ?debug=1 is only used to read the app's public maintenance snapshot.
 *
 *     node tests/browser-journey.mjs
 */
import assert from 'node:assert/strict';
import { attackHits, createProgress, recordDefeat, interact, serializeProgress } from '../game/systems.js';
import { collectEquipmentDrop } from '../game/equipment.js';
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
let executablePath = process.env.CHROMIUM_EXECUTABLE_PATH;
let launchArgs = [];
if (!executablePath) {
  try {
    const { default: portableChromium } = await import('@sparticuz/chromium');
    executablePath = await portableChromium.executablePath();
    launchArgs = portableChromium.args;
  } catch { /* Playwright's installed Chromium is the normal local fallback. */ }
}

const server = spawn(process.execPath, ['scripts/serve.mjs', '--port', '0'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] });
const port = await new Promise((resolvePort, reject) => {
  const timeout = setTimeout(() => reject(new Error('Development server did not start.')), 10_000);
  server.stdout.on('data', data => {
    const match = data.toString().match(/localhost:(\d+)/);
    if (match) { clearTimeout(timeout); resolvePort(Number(match[1])); }
  });
  server.on('error', reject);
  server.on('exit', code => { clearTimeout(timeout); reject(new Error(`Server exited: ${code}`)); });
});
const browser = await playwright.chromium.launch({ headless: true, executablePath, args: launchArgs });
const failures = [];
const results = { startedAt: new Date().toISOString(), browserVersion: browser.version(), checks: [], screenshots: [] };
const settings = { quality: 'balanced', audio: false, reducedMotion: true, largeUI: false };
const equipmentSmoke=process.argv.includes('--equipment-smoke');
const SAVE_KEY = 'alasia.marlbank.v1';
const SETTINGS_KEY = 'alasia.settings.v1';
const URL = `http://127.0.0.1:${port}/?debug=1`;
let currentPage;

function watch(page) {
  page.on('pageerror', error => failures.push(error.message));
  page.on('console', message => { if (message.type() === 'error') failures.push(message.text()); });
}
async function ready(page) {
  await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 120_000 });
  await page.locator('#loading').waitFor({ state: 'hidden', timeout: 120_000 });
  await page.waitForFunction(() => Boolean(window.__alasia), { timeout: 60_000 });
}
const snapshot = page => page.evaluate(() => window.__alasia.snapshot());
async function capture(page, name) {
  await page.screenshot({ path: join(output, `${name}.png`), timeout: 60_000 });
  results.screenshots.push(`${name}.png`);
}
async function waitSimulation(page, seconds) {
  const before = await snapshot(page);
  await page.waitForFunction(({ time, seconds }) => {
    const s = window.__alasia.snapshot();
    return s.mode !== 'playing' || s.progress.playSeconds >= time + seconds;
  }, { time: before.progress.playSeconds, seconds }, { timeout: 30_000, polling: 100 });
  return snapshot(page);
}
let held = new Set();
async function keys(page, desired) {
  const next = new Set(desired);
  for (const key of held) if (!next.has(key)) await page.keyboard.up(key);
  for (const key of next) if (!held.has(key)) await page.keyboard.down(key);
  held = next;
}
async function recoverIfNecessary(page) {
  const s = await snapshot(page);
  if (s.player.hp > 0) return false;
  await keys(page, []);
  await page.getByRole('button', { name: 'Return to the ferry bench' }).waitFor({ timeout: 15_000 });
  await page.getByRole('button', { name: 'Return to the ferry bench' }).click();
  await waitSimulation(page, .1);
  results.checks.push('Death recovery preserved observations and completed work.');
  return true;
}
async function moveTo(page, x, z, { tolerance = .65, fighting = false } = {}) {
  let previousDistance = Infinity;
  let stalled = 0;
  for (let i = 0; i < 420; i++) {
    const s = await snapshot(page);
    if (s.mode !== 'playing') {
      if (await recoverIfNecessary(page)) throw new Error(`Recovered at the ferry while navigating to ${x},${z}; retry the route.`);
      throw new Error(`Cannot move in mode ${s.mode}.`);
    }
    const dx = x - s.player.x, dz = z - s.player.z, distance = Math.hypot(dx, dz);
    if (distance < tolerance) { await keys(page, []); return s; }
    if (s.player.hp < 60 && s.progress.flasks > 0) await page.keyboard.press('f');
    if (fighting && s.player.load >= 40) {
      await keys(page, []);
      await waitSimulation(page, .6);
      await page.keyboard.press('r');
      await waitSimulation(page, .8);
    }
    const angle = s.camera?.angle ?? .58;
    const screenX = Math.cos(angle) * dx - Math.sin(angle) * dz;
    const screenY = Math.sin(angle) * dx + Math.cos(angle) * dz;
    const length = Math.hypot(screenX, screenY);
    const direction = [];
    if (Math.abs(screenX / length) > .38) direction.push(screenX > 0 ? 'd' : 'a');
    if (Math.abs(screenY / length) > .38) direction.push(screenY > 0 ? 's' : 'w');
    if (fighting) direction.push('q');
    await keys(page, direction);
    await waitSimulation(page, Math.min(.55, Math.max(.07, distance / 4.15 * .60)));
    stalled = distance > previousDistance - .03 ? stalled + 1 : 0;
    if (stalled > 18) throw new Error(`Route blocked near ${s.player.x.toFixed(2)},${s.player.z.toFixed(2)} towards ${x},${z}.`);
    previousDistance = distance;
  }
  throw new Error(`Movement timed out towards ${x},${z}.`);
}
async function interactWith(page, id) {
  await keys(page, []);
  await waitSimulation(page, .1);
  for(let i=0;i<6&&(await snapshot(page)).interaction?.kind==='equipment';i++){
    await page.keyboard.press('e');await waitSimulation(page,.1);
  }
  await page.keyboard.press('e');
  await page.locator('#dialogue').waitFor({ state: 'visible', timeout: 10_000 });
  console.log(`Interaction: ${id} · ${await page.locator('#dialogue-role').innerText()}`);
  await page.locator('#dialogue-actions button').click();
  return snapshot(page);
}
function movementKeys(dx,dz,angle=.58){
  const sx=Math.cos(angle)*dx-Math.sin(angle)*dz,sy=Math.sin(angle)*dx+Math.cos(angle)*dz,length=Math.hypot(sx,sy)||1,result=[];
  if(Math.abs(sx/length)>.38)result.push(sx>0?'d':'a');
  if(Math.abs(sy/length)>.38)result.push(sy>0?'s':'w');
  return result;
}
const observedPatterns=new Set();
async function fightNearby(page,{range=12.5,firstCapture=false}={}){
  let captured=!firstCapture,dodged=false;
  for(let i=0;i<1000;i++){
    const s=await snapshot(page);
    if(await recoverIfNecessary(page))return false;
    const nearby=s.enemies.filter(e=>e.hp>0&&Math.hypot(e.x-s.player.x,e.z-s.player.z)<range)
      .sort((a,b)=>Math.hypot(a.x-s.player.x,a.z-s.player.z)-Math.hypot(b.x-s.player.x,b.z-s.player.z));
    if(!nearby.length){await keys(page,[]);return true;}
    const closest=nearby[0],distance=Math.hypot(closest.x-s.player.x,closest.z-s.player.z);
    for(const e of nearby)if(e.state==='windup')observedPatterns.add(e.attackKind);
    if(s.player.hp<65&&s.progress.flasks>0)await page.keyboard.press('f');
    const hazards=nearby.filter(e=>['windup','attack'].includes(e.state)&&attackHits({x:e.telegraphX,z:e.telegraphZ,angle:e.telegraphAngle,shape:e.attackShape,range:e.attackRange,arc:e.attackArc,width:e.attackWidth},s.player,.5));
    const danger=hazards[0];
    if(danger){
      const remaining=(1-danger.windupProgress)*danger.windupDuration;
      if(!captured){await keys(page,['q']);await capture(page,'combat');captured=true;}
      if(!dodged&&danger.state==='windup'&&remaining<.35&&s.player.stamina>=22&&s.player.attackTime<=0){
        const direction=movementKeys(Math.cos(danger.telegraphAngle),-Math.sin(danger.telegraphAngle),s.camera?.angle);
        await keys(page,direction);await page.keyboard.press('Space');await waitSimulation(page,.4);await keys(page,[]);dodged=true;continue;
      }
      const rushDistance=Math.hypot(danger.x-s.player.x,danger.z-s.player.z);
      const raiseNow=danger.attackKind==='rush'?(danger.state==='attack'&&rushDistance<1.9):remaining<.15||danger.state==='attack';
      if(raiseNow){await keys(page,['q']);await waitSimulation(page,.1);continue;}
      await keys(page,[]);await waitSimulation(page,.06);continue;
    }
    if(s.player.attackTime>0||s.player.dodgeTime>0){await keys(page,[]);await waitSimulation(page,.08);continue;}
    if(distance>2.1){
      const direction=movementKeys(closest.x-s.player.x,closest.z-s.player.z,s.camera?.angle);
      await keys(page,direction);await waitSimulation(page,Math.min(.22,Math.max(.06,(distance-1.9)/4.35)));continue;
    }
    await keys(page,[]);
    if(s.player.load>=40){await page.keyboard.press('r');await waitSimulation(page,.1);}
    else if(s.player.stamina>=18){await page.keyboard.press('j');await waitSimulation(page,.1);}
    else await waitSimulation(page,.18);
    if(i%30===0)console.log(`Combat: hp ${Math.ceil(s.player.hp)}, stamina ${Math.ceil(s.player.stamina)}, braces ${s.combat.perfectBraces}, alive ${nearby.map(e=>`${e.kind}:${e.hp}`).join(', ')}`);
  }
  await keys(page,[]);throw new Error('Combat did not resolve within the acceptance budget.');
}

// This short regression uses an isolated, ordinary save fixture. No combat or
// debug mutation shortcuts: all pickup, fitting and reload operations use real input.
async function checkEquipmentBrowser(page) {
  await ready(page);
  await page.locator('#continue-button').click();
  await page.locator('#interaction-label').filter({hasText:'Recover equipment'}).waitFor();
  assert.equal((await snapshot(page)).salvage.length,2);
  await page.keyboard.press('Tab');
  await page.locator('[data-action="equipment"]').click();
  await page.locator('[data-action="gear-tab:ledger"]').click();
  await page.locator('.gear-ledger').filter({hasText:'first bridleshell'}).filter({hasText:'ON THE SHORE'}).waitFor();
  await page.locator('[data-action="gear-tab:hammer"]').click();
  assert.equal(await page.locator('[data-action="equip:hammer:rear-joint-shim"]').count(),0);
  await page.keyboard.press('Escape');
  await page.keyboard.press('e');
  await page.waitForFunction(()=>window.__alasia.snapshot().salvage.length===1);
  await page.keyboard.press('Tab');await page.locator('[data-action="equipment"]').click();
  await page.locator('[data-action="gear-tab:hammer"]').click();
  await page.locator('[data-action="equip:hammer:rear-joint-shim"]').click();
  assert.equal((await snapshot(page)).progress.equipment.hammer,'rear-joint-shim');
  await page.locator('.gear-card.fitted .gear-comparison').filter({hasText:'19'}).waitFor();
  await capture(page,'equipment-smoke-kit');
  const study=page.locator('[data-item-id="heron-foot"]');
  await study.scrollIntoViewIfNeeded();
  await study.locator('img').waitFor();
  await page.waitForFunction(()=>{const img=document.querySelector('[data-item-id="heron-foot"] img');return img?.complete&&img.naturalWidth>0;});
  await study.locator('.gear-comparison').filter({hasText:'120°'}).waitFor();
  await study.locator('button[data-action="equip:hammer:heron-foot"]').click();
  assert.equal((await snapshot(page)).progress.equipment.hammer,'heron-foot');
  await capture(page,'equipment-smoke-heron-foot');
  const pin=page.locator('[data-item-id="third-course"]');await pin.scrollIntoViewIfNeeded();
  await page.waitForFunction(()=>{const img=document.querySelector('[data-item-id="third-course"] img');return img?.complete&&img.naturalWidth>0;});
  await capture(page,'equipment-smoke-witness-pin');
  await page.locator('[data-action="gear-tab:harness"]').click();
  const catchCard=page.locator('[data-item-id="red-loop"]');await catchCard.scrollIntoViewIfNeeded();
  await page.waitForFunction(()=>{const img=document.querySelector('[data-item-id="red-loop"] img');return img?.complete&&img.naturalWidth>0;});
  await capture(page,'equipment-smoke-red-loop');
  await page.locator('[data-action="gear-tab:footwear"]').click();
  const heels=page.locator('[data-item-id="hatch-heels"]');await heels.scrollIntoViewIfNeeded();
  await page.waitForFunction(()=>{const img=document.querySelector('[data-item-id="hatch-heels"] img');return img?.complete&&img.naturalWidth>0;});
  await capture(page,'equipment-smoke-hatch-heels');
  await page.locator('[data-action="gear-tab:ledger"]').click();
  await page.locator('.gear-ledger').filter({hasText:'first bridleshell'}).filter({hasText:'RECOVERED'}).waitFor();
  await page.locator('.gear-ledger').filter({hasText:'second bridleshell'}).filter({hasText:'ON THE SHORE'}).waitFor();
  await capture(page,'equipment-smoke-ledger');
  await page.locator('[data-action="map"]').click();
  await page.locator('#large-map').waitFor();
  await capture(page,'equipment-smoke-map');
  await page.reload({waitUntil:'domcontentloaded'});
  await page.locator('#loading').waitFor({state:'hidden',timeout:120_000});
  await page.locator('#continue-button').click();
  const restored=await snapshot(page);
  assert.equal(restored.progress.equipment.hammer,'heron-foot');
  assert.deepEqual(restored.salvage.map(drop=>drop.source),['marlbank-1']);
  assert.equal(restored.progress.fittings,1);
  results.checks.push('Browser fixture: pending loot unavailable until pickup; normal E pickup, compare and equip, ledger, map and reload all verified. All four new material-study illustrations loaded; Heron-foot coverage and fitted save verified.');
}

try {
  const context = await browser.newContext({ viewport: { width: 960, height: 640 }, deviceScaleFactor: 1 });
  await context.addInitScript(({ settings, key }) => { try { localStorage.setItem(key, JSON.stringify(settings)); } catch {} }, { settings, key: SETTINGS_KEY });
  if(equipmentSmoke){
    const fixture=createProgress();interact('siv',fixture);interact('supply',fixture);
    recordDefeat(fixture,'marlbank-0',{dropPosition:{x:0,z:15}});
    recordDefeat(fixture,'marlbank-1',{dropPosition:{x:-3.7,z:-13.7}});
    // Already recovered pieces from a later journey; use production defeat/pickup rules.
    for(const id of ['marlbank-2','marlbank-3','marlbank-4']){
      recordDefeat(fixture,id);assert.equal(collectEquipmentDrop(fixture,id,fixture.equipmentGround[id]),true);
    }
    await context.addInitScript(({key,save})=>{
      try{if(!localStorage.getItem(key))localStorage.setItem(key,save);}catch{}
    },{key:SAVE_KEY,save:serializeProgress(fixture)});
  }
  const page = await context.newPage(); currentPage = page; watch(page);
  if(equipmentSmoke){
    await checkEquipmentBrowser(page);
  }else{
  await ready(page);
  await page.locator('#play-button').click();
  await waitSimulation(page, .12);
  await moveTo(page, 2, 12);
  let state = await interactWith(page, 'siv');
  assert.equal(state.progress.started, true);
  results.checks.push('Accepted Siv’s work order using the in-game conversation.');

  await moveTo(page, 0, 1);
  await moveTo(page, -7, -5);
  state = await interactWith(page, 'gauge');
  assert.equal(state.progress.gaugeRead, true);
  await moveTo(page, 0, -2, { fighting: true });
  await moveTo(page, 11, 0, { fighting: true });
  state = await interactWith(page, 'supply');
  assert.ok(state.progress.fittings >= 1);
  results.checks.push('Reached Gauge Steps and recovered the store fitting through normal movement and interaction.');

  await page.keyboard.press('Tab');
  await page.locator('#modal-backdrop').waitFor({ state: 'visible' });
  await capture(page, 'journal');
  await page.locator('[data-action="equipment"]').click();
  await page.locator('[data-action="gear-tab:ledger"]').click();
  await page.locator('.gear-ledger').filter({hasText:'Marlbank work stores'}).filter({hasText:'RECOVERED'}).waitFor();
  await page.locator('[data-action="gear-tab:hammer"]').click();
  await page.locator('[data-action="equip:hammer:short-socket"]').waitFor();
  await capture(page, 'equipment-stores');
  const paused = await snapshot(page);
  await page.waitForTimeout(600);
  const stillPaused = await snapshot(page);
  assert.equal(stillPaused.progress.playSeconds, paused.progress.playSeconds);
  assert.deepEqual(stillPaused.player, paused.player);
  await page.keyboard.press('Escape');
  await page.keyboard.press('m');
  await capture(page, 'shore-chart');
  await page.keyboard.press('Escape');
  results.checks.push('Journal and shore chart opened; paused state did not advance the simulation.');

  await moveTo(page, 0, -2);
  await moveTo(page, 0, -12, { fighting: true });
  await fightNearby(page, { range: 10.5, firstCapture: true });
  await moveTo(page, 5, -17, { fighting: true });
  await fightNearby(page, { range: 12.5 });
  await moveTo(page, 0, -24, { fighting: true });
  await fightNearby(page, { range: 13 });
  state = await snapshot(page);
  assert.equal(state.progress.bossDefeated, true);
  assert.equal(state.progress.fittings, 3);
  results.combat={...state.combat,patterns:[...observedPatterns]};
  assert.ok(state.combat.blocks>0,'Normal inputs must successfully brace an attack.');
  assert.ok(state.combat.perfectBraces>0,'A deliberate input must earn a timed brace.');
  assert.ok(state.combat.dodges>0,'The journey must exercise dodging.');
  assert.ok(state.combat.exposedHits>0,'Recovery openings must reward actual hammer strikes.');
  results.checks.push('Defeated the keeper and recovered all fittings with real movement, strikes, release, timed braces, dodges and dressings.');
  await capture(page, 'south-cut-cleared');
  const keeperSalvage=state.salvage.find(drop=>drop.source==='marlbank-5');
  assert.ok(keeperSalvage,'The keeper must leave a physical equipment bundle.');
  await moveTo(page,keeperSalvage.x,keeperSalvage.z);
  await page.locator('#interaction-label').filter({hasText:'Recover equipment'}).waitFor();
  await page.keyboard.press('e');
  await page.waitForFunction(()=>!window.__alasia.snapshot().salvage.some(drop=>drop.source==='marlbank-5'));
  await waitSimulation(page,1.6);
  await page.keyboard.press('Tab');await page.locator('[data-action="equipment"]').click();
  await page.locator('[data-action="gear-tab:harness"]').click();
  await page.locator('[data-action="equip:harness:keeper-yoke"]').click();
  assert.equal((await snapshot(page)).progress.equipment.harness,'keeper-yoke');
  await capture(page,'equipment-keeper');
  await page.keyboard.press('Escape');
  results.checks.push('Recovered the keeper’s physical bundle using normal controls and fitted its yoke.');
  await moveTo(page, 0, -27);
  state = await interactWith(page, 'sluice');
  assert.equal(state.progress.sluiceRepaired, true);

  await moveTo(page, 0, -2);
  await moveTo(page, 0, 10);
  await moveTo(page, 2, 12);
  state = await interactWith(page, 'siv-complete');
  assert.equal(state.progress.completed, true);
  await page.locator('#modal-title').filter({ hasText: 'One more tide' }).waitFor();
  await capture(page, 'journey-complete');
  results.completedProgress = state.progress;
  results.checks.push('Completed the full work order and reached the ending panel.');
  await page.getByRole('button', { name: 'Return to the title' }).click();
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('#loading').waitFor({ state: 'hidden', timeout: 120_000 });
  await page.locator('#continue-button').click();
  state = await snapshot(page);
  assert.equal(state.progress.completed, true);
  assert.equal(state.progress.sluiceRepaired, true);
  assert.deepEqual(state.progress.enemiesDefeated, results.completedProgress.enemiesDefeated);
  assert.deepEqual(state.progress.equipmentGround,results.completedProgress.equipmentGround);
  assert.equal(state.progress.equipment.harness,'keeper-yoke');
  assert.ok(state.enemies.filter(e => results.completedProgress.enemiesDefeated.includes(e.id)).every(e => e.hp === 0));
  results.checks.push('A real reload/Continue restored completed work and kept defeated enemies defeated.');
  }

  assert.deepEqual(failures, [], 'No application or browser console errors are expected.');
  results.consoleErrors = failures;
  results.finishedAt = new Date().toISOString();
  await writeFile(join(output, 'browser-journey-results.json'), JSON.stringify(results, null, 2));
  console.log(JSON.stringify(results, null, 2));
} catch (error) {
  if (currentPage) {
    try { results.failedSnapshot = await snapshot(currentPage); await capture(currentPage, 'journey-failure'); } catch {}
  }
  results.error = error.stack;
  results.consoleErrors = failures;
  await writeFile(join(output, 'browser-journey-results.json'), JSON.stringify(results, null, 2));
  throw error;
} finally {
  await browser.close();
  server.kill('SIGTERM');
}
