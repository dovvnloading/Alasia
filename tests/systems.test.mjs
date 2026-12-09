import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import {
  createProgress, objectives, interact, recordDefeat,
  serializeProgress, loadProgress, resolveMovement,
  createEnemy, advanceEnemy, attackHits, damageForAttack,
  resolveEnemyHit, staggerEnemy, evaluateBrace,
} from '../game/systems.js';

function simulate(enemy, player, seconds, options = {}, hz = 60) {
  const events = [];
  const frames = Math.round(seconds * hz);
  for (let i = 0; i < frames; i++) {
    for (const event of advanceEnemy(enemy, player, 1 / hz, options)) events.push({ ...event, time: (i + 1) / hz });
  }
  return events;
}

test('Marlbank can be completed through the intended work sequence and survives a reload', () => {
  const progress = createProgress();
  assert.equal(objectives(progress).target, 'siv');
  assert.equal(interact('siv', progress).changed, true);
  assert.equal(objectives(progress).target, 'gauge');
  interact('gauge', progress);
  interact('supply', progress);
  recordDefeat(progress, 'held-1', { fitting: true });
  interact('salvage:broken-cart', progress);
  assert.equal(progress.fittings, 3);
  assert.equal(objectives(progress).target, 'sluice');
  recordDefeat(progress, 'cut-keeper', { boss: true });
  assert.equal(interact('sluice', progress).changed, true);
  assert.equal(objectives(progress).target, 'siv');
  const restored = loadProgress(serializeProgress(progress));
  interact('siv', restored);
  assert.equal(restored.completed, true);
  assert.equal(objectives(restored).complete, true);
  assert.equal(restored.health, 100);
  assert.equal(restored.flasks, 3);
});

test('exploration out of order remains completable, while a premature repair is blocked', () => {
  const progress = createProgress();
  interact('gauge', progress);
  interact('supply', progress);
  recordDefeat(progress, 'a', { fitting: true });
  recordDefeat(progress, 'b', { fitting: true });
  recordDefeat(progress, 'keeper', { boss: true });
  assert.equal(interact('sluice', progress).changed, false);
  assert.equal(progress.sluiceRepaired, false);
  interact('siv', progress);
  assert.equal(interact('sluice', progress, { dangerNearby: true }).changed, false);
  assert.equal(interact('sluice', progress).changed, true);
  interact('siv', progress);
  assert.equal(progress.completed, true);
});

test('repeated pickups, enemy deaths and conversations cannot duplicate progression', () => {
  const progress = createProgress();
  assert.equal(interact('supply', progress).changed, true);
  assert.equal(interact('supply', progress).changed, false);
  assert.equal(recordDefeat(progress, 'one-held', { fitting: true }), true);
  assert.equal(recordDefeat(progress, 'one-held', { fitting: true }), false);
  assert.equal(progress.fittings, 2);
  assert.deepEqual(progress.enemiesDefeated, ['one-held']);
  assert.equal(interact('gauge', progress).changed, true);
  assert.equal(interact('gauge', progress).changed, false);
});

test('saves reject corruption, unknown versions and impossible completion states', () => {
  for (const raw of [null, '', '{broken', 'null', '[]', '{"version":2}', { ...createProgress(), started: 'yes' },
    { ...createProgress(), health: NaN }, { ...createProgress(), checkpoint: { x: Infinity, z: 0 } },
    { ...createProgress(), enemiesDefeated: [22] }, { ...createProgress(), completed: true },
    { ...createProgress(), sluiceRepaired: true }]) {
    assert.equal(loadProgress(raw), null);
  }
  assert.throws(() => serializeProgress({ version: 99 }), /invalid/);
});

test('save serialization owns its data and bounds resource values', () => {
  const original = createProgress();
  original.enemiesDefeated.push('held-2');
  original.health = 900;
  original.flasks = -2;
  const loaded = loadProgress(original);
  assert.equal(loaded.health, 100);
  assert.equal(loaded.flasks, 0);
  loaded.enemiesDefeated.push('held-3');
  loaded.checkpoint.x = 10;
  assert.deepEqual(original.enemiesDefeated, ['held-2']);
  assert.equal(original.checkpoint.x, 0);
});

test('a fast dodge cannot tunnel through a thin wall', () => {
  const moved = resolveMovement({ x: -3, z: 0 }, { x: 7, z: 0 }, [{ x: 0, z: 0, w: 0.15, d: 5 }]);
  assert.equal(moved.blocked, true);
  assert.ok(moved.x < -0.4);
  assert.ok(moved.x > -0.6);
});

test('a diagonal move slides along a wall without sticking or entering it', () => {
  const moved = resolveMovement({ x: -0.8, z: -2 }, { x: 2, z: 3 }, [{ x: 0, z: 0, w: 0.2, d: 12 }]);
  assert.equal(moved.blocked, true);
  assert.ok(moved.x < -0.44);
  assert.ok(Math.abs(moved.z - 1) < 0.00001);
});

test('collision respects the full body at shore edges and narrow passages', () => {
  const coast = resolveMovement({ x: 0, z: 0 }, { x: 3, z: 0 }, [], (x) => x < 1);
  assert.ok(coast.x < 0.65);
  const pillars = [{ x: -0.5, z: 0, w: 0.45, d: 2 }, { x: 0.5, z: 0, w: 0.45, d: 2 }];
  const gap = resolveMovement({ x: 0, z: -2 }, { x: 0, z: 4 }, pillars);
  assert.equal(gap.blocked, true);
  assert.ok(gap.z < -1);
  assert.throws(() => resolveMovement({ x: 0, z: 0 }, { x: NaN, z: 0 }), /finite/);
});

test('enemy attacks have a readable windup, lock facing, and strike only once per swing', () => {
  const enemy = createEnemy('drowned', 0, 0, 'held');
  const player = { x: 0, z: 1.4, hp: 100 };
  let events = [];
  for (let i = 0; i < 25; i++) events.push(...advanceEnemy(enemy, player, 1 / 60));
  assert.equal(enemy.state, 'windup');
  assert.equal(events.filter(event => event.type === 'telegraph').length, 1);
  assert.equal(events.filter(event => event.type === 'strike').length, 0);
  const lockedFacing = enemy.facing;
  player.x = 1.4;
  player.z = 0;
  for (let i = 0; i < 50; i++) events.push(...advanceEnemy(enemy, player, 1 / 60));
  const strikes = events.filter(event => event.type === 'strike');
  assert.equal(strikes.length, 1);
  assert.equal(strikes[0].angle, lockedFacing);
  assert.equal(attackHits(strikes[0], { x: 0, z: 1.4 }), true);
  assert.equal(attackHits(strikes[0], player), false);
  assert.equal(enemy.state, 'recover');
  assert.equal(enemy.exposed, true);
  assert.ok(enemy.timer > 0.9);
});

test('keeper alternates a sidestepable overhead lane and a broad sweep with a real recovery between them', () => {
  const enemy = createEnemy('warden', 0, 0, 'keeper');
  const player = { x: 0, z: 2, hp: 100 };
  const events = simulate(enemy, player, 4);
  const [overhead, sweep] = events.filter(event => event.type === 'strike');
  assert.equal(overhead.attackKind, 'overhead');
  assert.equal(overhead.shape, 'lane');
  assert.equal(attackHits(overhead, { x: 0, z: 2 }), true);
  assert.equal(attackHits(overhead, { x: 1.6, z: 2 }), false);
  assert.equal(attackHits(overhead, { x: 0, z: -2 }), false);
  assert.equal(attackHits(overhead, { x: 0, z: 4 }), false);
  assert.equal(sweep.attackKind, 'sweep');
  assert.equal(attackHits(sweep, { x: 2, z: 0 }), true);
  assert.equal(attackHits(sweep, { x: 0, z: -2 }), false);
  assert.ok(sweep.time - overhead.time > 2.4);
  assert.ok(overhead.damage > damageForAttack('drowned'));
  const tell = events.find(event => event.type === 'telegraph');
  assert.equal(tell.range, overhead.range);
  assert.equal(tell.width, overhead.width);
  assert.equal(tell.angle, overhead.angle);
});

test('bridleshell commits to the telegraphed lane, misses a sidestep, then exposes its hinge', () => {
  const enemy = createEnemy('bridleshell', 0, 0, 'shell');
  const player = { x: 0, z: 3, hp: 100 };
  const initial = simulate(enemy, player, 0.4);
  const tell = initial.find(event => event.type === 'telegraph');
  assert.equal(enemy.state, 'windup');
  assert.equal(enemy.z, 0);
  assert.equal(tell.shape, 'lane');
  player.x = 3;
  player.z = 0;
  const events = simulate(enemy, player, 1.1);
  assert.equal(events.filter(event => event.type === 'attack').length, 1);
  assert.equal(events.filter(event => event.type === 'strike').length, 0);
  assert.equal(enemy.x, 0);
  assert.ok(enemy.z > 2.9 && enemy.z <= tell.range);
  assert.equal(enemy.facing, tell.angle);
  assert.equal(enemy.telegraphX, tell.x);
  assert.equal(enemy.telegraphZ, tell.z);
  assert.equal(enemy.state, 'recover');
  assert.equal(enemy.exposed, true);
  assert.ok(enemy.timer > 1);
  assert.equal(simulate(enemy, player, 0.8).some(event => event.type === 'attack'), false);
});

test('a rushing shell resolves every move against the world and stops at a thin wall before striking', () => {
  const enemy = createEnemy('bridleshell', 0, 0, 'shell');
  const player = { x: 0, z: 3, hp: 100 };
  const wall = [{ x: 0, z: 1.6, w: 8, d: 0.12 }];
  let calls = 0;
  let furthest = 0;
  const events = simulate(enemy, player, 1.6, {
    move(position, delta, radius) {
      calls++;
      assert.equal(radius, enemy.radius);
      const resolved = resolveMovement(position, delta, wall, () => true, radius);
      furthest = Math.max(furthest, resolved.z);
      return resolved;
    },
  });
  assert.ok(calls > 1);
  assert.ok(furthest <= 1.6 - 0.06 - enemy.radius);
  assert.equal(events.filter(event => event.type === 'strike').length, 0);
  assert.equal(events.filter(event => event.type === 'impact').length, 1);
  assert.equal(enemy.state, 'recover');
  assert.equal(enemy.exposed, true);
});

test('a rush attempts contact once, even when the player remains in its path', () => {
  const enemy = createEnemy('bridleshell', 0, 0, 'shell');
  const player = { x: 0, z: 2.5, hp: 100 };
  const events = simulate(enemy, player, 1.5);
  const starts = events.filter(event => event.type === 'attack');
  const strikes = events.filter(event => event.type === 'strike');
  assert.equal(starts.length, 1);
  assert.equal(strikes.length, 1);
  assert.ok(strikes[0].time > starts[0].time);
  assert.ok(strikes[0].z > 1);
  assert.equal(attackHits(strikes[0], player), true);
  assert.equal(strikes[0].attackId, starts[0].attackId);
});

test('keeper phase change interrupts safely, grants an opening, and introduces a slower radial slam', () => {
  const enemy = createEnemy('warden', 0, 0, 'keeper');
  const player = { x: 0, z: 2, hp: 100 };
  simulate(enemy, player, 0.5);
  assert.equal(enemy.state, 'windup');
  enemy.hp = enemy.maxHp / 2;
  const changed = advanceEnemy(enemy, player, 1 / 60);
  assert.equal(changed.filter(event => event.type === 'phase').length, 1);
  assert.equal(changed.some(event => event.type === 'strike'), false);
  assert.equal(enemy.phase, 2);
  assert.equal(enemy.state, 'stagger');
  assert.ok(enemy.timer > 1.4);
  assert.equal(enemy.exposed, true);
  const opening = simulate(enemy, player, 1.3);
  assert.equal(opening.some(event => event.type === 'telegraph' || event.type === 'strike'), false);
  const after = simulate(enemy, player, 2);
  assert.equal(after.some(event => event.type === 'phase'), false);
  const tell = after.find(event => event.type === 'telegraph');
  const slam = after.find(event => event.type === 'strike');
  assert.equal(tell.attackKind, 'slam');
  assert.ok(tell.duration >= 1.45);
  assert.ok(slam.time - tell.time >= 1.45);
  assert.equal(attackHits(slam, { x: 0, z: -2 }), true);
  assert.equal(attackHits(slam, { x: 0, z: 4.1 }), false);
  assert.equal(enemy.state, 'recover');
  assert.ok(enemy.recoverDuration >= 1.6);
});

test('shell armor rewards flanking and recovery instead of extra health', () => {
  const front = createEnemy('bridleshell');
  const rear = createEnemy('bridleshell');
  const open = createEnemy('bridleshell');
  open.state = 'recover';
  const frontal = resolveEnemyHit(front, { x: 0, z: 1, damage: 20 });
  const flanking = resolveEnemyHit(rear, { x: 0, z: -1, damage: 20 });
  const punish = resolveEnemyHit(open, { x: 0, z: 1, damage: 20 });
  assert.equal(frontal.armored, true);
  assert.equal(flanking.armored, false);
  assert.equal(flanking.exposed, true);
  assert.equal(punish.exposed, true);
  assert.ok(flanking.damage > frontal.damage * 2);
  assert.equal(punish.damage, flanking.damage);
  assert.equal(front.maxHp, createEnemy('drowned').maxHp);
  const release = resolveEnemyHit(front, { x: 0, z: 1, damage: 20, heavy: true });
  assert.equal(release.armored, false);
  assert.ok(release.damage >= 20);
  assert.equal(release.staggered, true);
});

test('poise breaks reset the budget and cannot be extended into an endless stagger chain', () => {
  const enemy = createEnemy('warden');
  const player = { x: 0, z: 7, hp: 100 };
  enemy.state = 'windup';
  enemy.timer = 1;
  const resisted = resolveEnemyHit(enemy, { x: 0, z: 2, damage: 1, impact: 110 });
  assert.equal(resisted.staggered, false);
  assert.ok(enemy.poise > 0);
  const broken = resolveEnemyHit(enemy, { x: 0, z: 2, damage: 1, impact: 110, heavy: true });
  assert.equal(broken.staggered, true);
  assert.equal(enemy.poise, enemy.maxPoise);
  const opening = enemy.timer;
  assert.equal(resolveEnemyHit(enemy, { damage: 1, impact: 999, heavy: true }).staggered, false);
  assert.equal(enemy.timer, opening);
  assert.equal(enemy.poise, enemy.maxPoise);
  assert.equal(staggerEnemy(enemy, 2), false);
  simulate(enemy, player, 1);
  assert.notEqual(enemy.state, 'stagger');
  assert.equal(enemy.poise, enemy.maxPoise);
  assert.ok(enemy.poiseLock > 0);
  assert.equal(resolveEnemyHit(enemy, { damage: 1, impact: 999, heavy: true }).staggered, false);
  simulate(enemy, player, 0.8);
  assert.equal(resolveEnemyHit(enemy, { damage: 1, impact: 999, heavy: true }).staggered, true);
});

test('a timed brace rewards the input window; wrong-facing and exhausted guards fail honestly', () => {
  const attack = { x: 0, z: 2, kind: 'warden', guardDamage: 24 };
  const player = { x: 0, z: 0, facing: 0, stamina: 24, bracing: true };
  const perfect = evaluateBrace(attack, player, 0.18);
  const held = evaluateBrace(attack, player, 0.181);
  assert.equal(perfect.blocked, true);
  assert.equal(perfect.perfect, true);
  assert.ok(perfect.staminaCost < held.staminaCost);
  assert.ok(perfect.loadGain > held.loadGain);
  assert.ok(perfect.staggerTime > 0);
  assert.equal(held.blocked, true);
  assert.equal(held.perfect, false);
  assert.equal(held.staggerTime, 0);
  player.stamina = 4;
  assert.equal(evaluateBrace(attack, player, 0.1).blocked, true);
  assert.equal(evaluateBrace(attack, player, 0.5).guardBroken, true);
  player.facing = Math.PI;
  const rear = evaluateBrace(attack, player, 0.1);
  assert.equal(rear.blocked, false);
  assert.equal(rear.guardBroken, false);
  assert.equal(rear.staminaCost, 0);
  player.facing = 0;
  player.stamina = 24;
  assert.equal(evaluateBrace(attack, player, -0.1).perfect, false);
  player.bracing = false;
  assert.equal(evaluateBrace(attack, player, 0.1).blocked, false);
});

test('enemy chase is consistent at 30 and 60 Hz and dead actors never strike', () => {
  const player = { x: 0, z: 5, hp: 100 };
  const a = createEnemy('drowned', 0, 0);
  const b = createEnemy('drowned', 0, 0);
  for (let i = 0; i < 60; i++) advanceEnemy(a, player, 1 / 60);
  for (let i = 0; i < 30; i++) advanceEnemy(b, player, 1 / 30);
  assert.ok(Math.abs(a.z - b.z) < 0.001);
  b.hp = 0;
  b.state = 'windup';
  b.timer = 0.001;
  assert.deepEqual(advanceEnemy(b, player, 0.2), []);
  assert.equal(b.state, 'dead');
  player.hp = 0;
  a.state = 'windup';
  a.timer = 0.001;
  assert.equal(advanceEnemy(a, player, 0.2).some(event => event.type === 'strike'), false);
});

test('authored Marlbank approaches introduce one shell, a mixed pair, then the keeper', () => {
  // Read the actual authored lists without constructing the renderer or duplicating
  // spawn coordinates. These arrays are presently literals in createWorld's result.
  const source = readFileSync(new URL('../game/world.js', import.meta.url), 'utf8');
  const mapList = name => {
    const literal = source.match(new RegExp(`${name}\\s*:\\s*(\\[[^\\]]*\\])`))?.[1];
    assert.ok(literal, `world.js must expose the authored ${name} list`);
    return Array.from(runInNewContext(literal, Object.create(null), { timeout: 100 }));
  };
  const spawns = mapList('enemySpawns');
  const gauge = mapList('interactables').find(point => point.id === 'gauge');
  assert.ok(gauge);
  const activatedAt = point => spawns.flatMap((spawn, i) => {
    // main.js presents the first two authored fauna positions as Bridleshells.
    const enemy = createEnemy(i < 2 ? 'bridleshell' : spawn.kind, spawn.x, spawn.z, `marlbank-${i}`);
    return advanceEnemy(enemy, { ...point, hp: 100 }, 1 / 60).some(event => event.type === 'aggro') ? [enemy.id] : [];
  });
  assert.deepEqual(activatedAt(gauge), ['marlbank-0']);
  assert.deepEqual(activatedAt({ x: 0, z: -12 }), ['marlbank-1', 'marlbank-2']);
  assert.deepEqual(activatedAt({ x: 5, z: -17 }), ['marlbank-2', 'marlbank-3']);
  assert.deepEqual(activatedAt({ x: 0, z: -20 }), ['marlbank-5']);
});

test('resting at the ferry is blocked by danger and restores resources at a safe point', () => {
  const progress = createProgress();
  progress.health = 23;
  progress.flasks = 0;
  interact('ferry', progress, { dangerNearby: true });
  assert.equal(progress.health, 23);
  interact('ferry', progress, { x: -8, z: 14 });
  assert.equal(progress.health, 100);
  assert.equal(progress.flasks, 3);
  assert.deepEqual(progress.checkpoint, { x: -8, z: 14 });
});


test('pre-rename saves migrate defeated actors and collected fittings without duplication', () => {
  const prior = { ...createProgress(), fittings: 1, enemiesDefeated: ['orren-2', 'marlbank-2'], collected: ['enemy:orren-2', 'enemy:marlbank-2'] };
  const restored = loadProgress(JSON.stringify(prior));
  assert.deepEqual(restored.enemiesDefeated, ['marlbank-2']);
  assert.deepEqual(restored.collected, ['enemy:marlbank-2']);
  assert.equal(restored.fittings, 1);
  assert.equal(recordDefeat(restored, 'marlbank-2', { fitting: true }), false);
  assert.equal(restored.fittings, 1);
  assert.deepEqual(loadProgress(serializeProgress(restored)), restored);
});

