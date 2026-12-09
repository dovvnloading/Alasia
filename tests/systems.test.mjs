import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createProgress, objectives, interact, recordDefeat,
  serializeProgress, loadProgress, resolveMovement,
  createEnemy, advanceEnemy, attackHits, damageForAttack,
} from '../game/systems.js';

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
  for (let i = 0; i < 40; i++) events.push(...advanceEnemy(enemy, player, 1 / 60));
  const strikes = events.filter(event => event.type === 'strike');
  assert.equal(strikes.length, 1);
  assert.equal(strikes[0].angle, lockedFacing);
  assert.equal(attackHits(strikes[0], { x: 0, z: 1.4 }), true);
  assert.equal(attackHits(strikes[0], player), false);
  assert.equal(enemy.state, 'recover');
});

test('boss attack includes the close rear arc but permits a dodge out of range', () => {
  const enemy = createEnemy('warden', 0, 0, 'keeper');
  const player = { x: 0, z: 2, hp: 100 };
  const events = [];
  for (let i = 0; i < 90; i++) events.push(...advanceEnemy(enemy, player, 1 / 60));
  const strike = events.find(event => event.type === 'strike');
  assert.ok(strike);
  assert.equal(attackHits(strike, { x: 0, z: -2 }), true);
  assert.equal(attackHits(strike, { x: 0, z: 4 }), false);
  assert.ok(strike.damage > damageForAttack('drowned'));
});

test('enemy chase is consistent at 30 and 60 Hz and dead actors never strike', () => {
  const player = { x: 0, z: 7, hp: 100 };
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
