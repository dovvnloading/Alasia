import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STRIKES, RELEASE, DODGE_DURATION,
  startStrike, canDodge, startDodge, spendStamina, recoverStamina,
} from '../game/player-combat.js';

function shorer(overrides = {}) {
  return {
    hp: 100, stamina: 100, staminaDelay: 0, load: 0, facing: 0,
    attackTime: 0, attackDuration: STRIKES[0].duration, attackHit: false,
    dodgeTime: 0, dodgeX: 0, dodgeZ: 0, invulnerable: 0,
    guardBroken: 0, combo: 0, lastAttack: -3, heavy: false,
    bracing: false, braceAge: 0, counter: 0, counterAttack: false,
    ...overrides,
  };
}

test('a light strike commits its startup, then permits a dodge after contact', () => {
  const player = shorer();
  assert.equal(startStrike(player, 0), true);
  player.attackTime = player.attackDuration * (1 - 0.35);
  const before = structuredClone(player);
  assert.equal(canDodge(player), false);
  assert.equal(startDodge(player, { x: 3, z: 4 }), false);
  assert.deepEqual(player, before);

  player.attackTime = player.attackDuration * (1 - 0.37);
  player.attackHit = true;
  assert.equal(startDodge(player, { x: 3, z: 4 }), true);
  assert.equal(player.attackTime, 0);
  assert.equal(player.dodgeTime, DODGE_DURATION);
  assert.equal(player.dodgeX, 0.6);
  assert.equal(player.dodgeZ, 0.8);
  assert.equal(player.stamina, 100 - STRIKES[0].stamina - 22);
  assert.ok(player.invulnerable > 0 && player.invulnerable < player.dodgeTime);
});

test('a load release has longer commitment and a neutral dodge follows the facing', () => {
  const player = shorer({ load: 40, facing: Math.PI / 2 });
  assert.equal(startStrike(player, 0, true), true);
  player.attackHit = true;
  player.attackTime = player.attackDuration * (1 - 0.63);
  assert.equal(startDodge(player, { x: 0, z: 0 }), false);
  player.attackTime = player.attackDuration * (1 - 0.65);
  assert.equal(startDodge(player, { x: 0, z: 0 }), true);
  assert.ok(Math.abs(player.dodgeX - 1) < 1e-12);
  assert.ok(Math.abs(player.dodgeZ) < 1e-12);
  assert.equal(player.load, 0);
});

test('stamina waits through the spend delay and action commitment, then recovers while resting', () => {
  const player = shorer();
  spendStamina(player, 20, 0.5);
  recoverStamina(player, 0.25);
  recoverStamina(player, 0.2);
  assert.equal(player.stamina, 80);
  assert.ok(player.staminaDelay > 0);

  player.attackTime = 0.3;
  recoverStamina(player, 0.1);
  assert.equal(player.staminaDelay, 0);
  assert.equal(player.stamina, 80);
  player.attackTime = 0;
  recoverStamina(player, 0.25);
  assert.equal(player.stamina, 86.5);
  player.bracing = true;
  recoverStamina(player, 0.25);
  assert.equal(player.stamina, 87.5);

  player.guardBroken = 0.2;
  recoverStamina(player, 0.1);
  assert.equal(player.stamina, 87.5);
  player.guardBroken = 0;
  player.bracing = false;
  recoverStamina(player, 1, true);
  assert.equal(player.stamina, 78.5);
  assert.ok(player.staminaDelay > 0);
});

test('holding a continuous combo drains the budget instead of regenerating an endless chain', () => {
  const player = shorer();
  let now = 0;
  let strikes = 0;
  for (let attempt = 0; attempt < 12; attempt++) {
    if (!startStrike(player, now)) break;
    strikes++;
    while (player.attackTime > 0) {
      // The simulation recovers stamina before advancing the current action.
      recoverStamina(player, 1 / 60);
      player.attackTime = Math.max(0, player.attackTime - 1 / 60);
      now += 1 / 60;
    }
  }
  assert.ok(strikes >= 3, 'a rested player can finish a three-hit combo');
  assert.ok(strikes < 10, 'a held attack must eventually require a recovery opening');
  assert.ok(player.stamina < 14);
  recoverStamina(player, 0.6);
  assert.equal(startStrike(player, now + 0.6), true);
});

test('a release spends load once and consumes an earned counter without charging stamina', () => {
  const player = shorer({ load: 64, stamina: 37, counter: 0.9, bracing: true, combo: 1 });
  assert.equal(startStrike(player, 1, true), true);
  assert.equal(player.heavy, true);
  assert.equal(player.load, 64 - RELEASE.load);
  assert.equal(player.stamina, 37);
  assert.equal(player.attackDuration, RELEASE.duration);
  assert.equal(player.attackTime, RELEASE.duration);
  assert.equal(player.counterAttack, true);
  assert.equal(player.counter, 0);
  assert.equal(player.bracing, false);
  assert.equal(player.combo, 1);

  const committed = structuredClone(player);
  assert.equal(startStrike(player, 1.1, true), false);
  assert.deepEqual(player, committed);
  player.attackTime = 0;
  assert.equal(startStrike(player, 2), true);
  assert.equal(player.counterAttack, false);
});

test('rejected strikes preserve load, stamina, buffered counter, and the current action', () => {
  for (const [overrides, heavy] of [
    [{ hp: 0 }, false],
    [{ attackTime: 0.2 }, false],
    [{ dodgeTime: 0.2 }, false],
    [{ guardBroken: 0.2 }, false],
    [{ stamina: STRIKES[0].stamina - 1 }, false],
    [{ load: RELEASE.load - 1 }, true],
    [{ guardBroken: 0.2, load: 80 }, true],
  ]) {
    const player = shorer({ counter: 1.1, bracing: true, braceAge: 0.12, ...overrides });
    const before = structuredClone(player);
    assert.equal(startStrike(player, 0, heavy), false);
    assert.deepEqual(player, before);
  }
});

test('rejected dodges leave the current stance, direction, and resource budget untouched', () => {
  for (const overrides of [
    { hp: 0 }, { dodgeTime: 0.2 }, { guardBroken: 0.2 }, { stamina: 21 },
    { attackTime: STRIKES[0].duration, attackDuration: STRIKES[0].duration },
  ]) {
    const player = shorer({ counter: 1.1, bracing: true, braceAge: 0.12, ...overrides });
    const before = structuredClone(player);
    assert.equal(startDodge(player, { x: -1, z: 1 }), false);
    assert.deepEqual(player, before);
  }
});
