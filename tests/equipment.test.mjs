import test from 'node:test';
import assert from 'node:assert/strict';
import { EQUIPMENT, EQUIPMENT_SLOTS, equipmentDrops, recoveredEquipment, equipItem, equipmentProfile } from '../game/equipment.js';
import { createProgress, recordDefeat, interact, loadProgress, serializeProgress, evaluateBrace, objectives } from '../game/systems.js';
import { STRIKES, RELEASE, equippedStrike, startStrike, startDodge, recoverStamina } from '../game/player-combat.js';

function player(gear = {}, more = {}) {
  return { hp: 100, stamina: 100, staminaDelay: 0, load: 40, facing: 0, x: 0, z: 0,
    attackTime: 0, dodgeTime: 0, guardBroken: 0, combo: 0, lastAttack: -3, bracing: true, gear, ...more };
}

test('every encounter and the stores supply unique authored equipment, separate from mission collars', () => {
  const p = createProgress();
  assert.equal(EQUIPMENT.length, 8);
  assert.equal(new Set(EQUIPMENT.map(item => item.id)).size, 8);
  assert.equal(recoveredEquipment(p).length, 0);
  for (let i = 0; i < 6; i++) {
    const id = `marlbank-${i}`;
    assert.equal(equipmentDrops(id).length, 1);
    assert.equal(recordDefeat(p, id, { fitting: i >= 2 && i <= 4, boss: i === 5 }), true);
    assert.equal(recordDefeat(p, id), false);
    assert.equal(recoveredEquipment(p).length, i + 1);
  }
  assert.equal(p.fittings, 3);
  assert.equal(equipmentDrops('supply-cache').length, 2);
  assert.equal(interact('supply', p).changed, true);
  assert.equal(interact('supply', p).changed, false);
  assert.equal(recoveredEquipment(p).length, 8);
  assert.equal(p.fittings, 3);
  assert.equal(objectives(p).target, 'siv');
  assert.deepEqual(p.equipment, { hammer: null, harness: null, footwear: null });
});

test('owned items are mutually exclusive within a slot and persist; stock can always be restored', () => {
  const p = createProgress();
  assert.equal(equipItem(p, 'hammer', 'short-socket'), false);
  interact('supply', p);
  recordDefeat(p, 'marlbank-0');
  recordDefeat(p, 'marlbank-3');
  assert.equal(equipItem(p, 'harness', 'short-socket'), false);
  assert.equal(equipItem(p, '__proto__', 'short-socket'), false);
  assert.equal(equipItem(p, 'hammer', 'short-socket'), true);
  assert.equal(equipItem(p, 'hammer', 'short-socket'), false);
  assert.equal(equipItem(p, 'footwear', 'shell-heel'), true);
  assert.equal(equipItem(p, 'hammer', 'return-stop'), true);
  assert.deepEqual(equipmentProfile(p), { dodgeCost: 18, sprintCost: 11, releaseRange: 4.75, releaseImpact: 54 });
  const saved = loadProgress(serializeProgress(p));
  assert.deepEqual(saved, p);
  assert.equal(equipItem(saved, 'hammer', null), true);
  assert.equal(equipmentProfile(saved).releaseRange, undefined);
  assert.equal(p.equipment.hammer, 'return-stop');
});

test('old and edited saves retain progress without creating unearned gear', () => {
  const old = createProgress();
  delete old.equipment;
  old.enemiesDefeated = ['orren-0', 'marlbank-0', 'marlbank-5'];
  old.collected = ['supply-cache'];
  const p = loadProgress(old);
  assert.equal(recoveredEquipment(p).length, 4);
  assert.deepEqual(p.equipment, { hammer: null, harness: null, footwear: null });
  const edited = loadProgress({ ...old, equipment: { hammer: 'keeper-yoke', harness: 'long-strop', footwear: 'shell-heel', extra: 'short-socket' } });
  assert.deepEqual(edited.equipment, { hammer: null, harness: null, footwear: 'shell-heel' });
  assert.deepEqual(loadProgress({ ...old, equipment: 42 }).equipment, p.equipment);
});

test('all three stock slots preserve the original combat rules', () => {
  const p = player(equipmentProfile(createProgress()));
  assert.equal(EQUIPMENT_SLOTS.length, 3);
  for (let i = 0; i < STRIKES.length; i++) assert.deepEqual(equippedStrike(p, false, i), STRIKES[i]);
  assert.deepEqual(equippedStrike(p, true), RELEASE);
  assert.equal(startDodge(p, { x: 0, z: 1 }), true);
  assert.equal(p.stamina, 78);
});

test('each hammer part changes both its benefit and cost, without altering the base strike table', () => {
  const p = createProgress();
  interact('supply', p);
  recordDefeat(p, 'marlbank-3');
  recordDefeat(p, 'marlbank-4');
  equipItem(p, 'hammer', 'short-socket');
  let actor = player(equipmentProfile(p));
  assert.equal(startStrike(actor, 0), true);
  assert.equal(actor.stamina, 90);
  assert.equal(equippedStrike(actor).impact, 12);
  equipItem(p, 'hammer', 'draw-pin');
  actor = player(equipmentProfile(p), { combo: 1, lastAttack: 0, stamina: 21 });
  assert.equal(startStrike(actor, .6), false);
  actor.stamina = 22;
  assert.equal(startStrike(actor, .6), true);
  assert.equal(actor.stamina, 0);
  assert.equal(equippedStrike(actor).impact, 40);
  assert.deepEqual(equippedStrike(actor, false, 0), STRIKES[0]);
  equipItem(p, 'hammer', 'return-stop');
  actor = player(equipmentProfile(p));
  assert.equal(startStrike(actor, 0, true), true);
  assert.equal(actor.load, 0);
  assert.equal(equippedStrike(actor, true).range, 4.75);
  assert.equal(equippedStrike(actor, true).impact, 54);
  assert.equal(RELEASE.range, 4.1);
  assert.equal(STRIKES[2].impact, 30);
});

test('harnesses change brace timing or resource exchange but preserve directional and exhaustion rules', () => {
  const p = createProgress();
  for (const id of ['marlbank-1','marlbank-2','marlbank-5']) recordDefeat(p, id);
  const attack = { x: 0, z: 1, guardDamage: 14 };
  equipItem(p, 'harness', 'shell-pad');
  let actor = player(equipmentProfile(p));
  let brace = evaluateBrace(attack, actor, .5);
  assert.equal(brace.staminaCost, 11);
  assert.equal(brace.loadGain, 14);
  assert.equal(evaluateBrace(attack, actor, .1).loadGain, 34);
  equipItem(p, 'harness', 'long-strop');
  actor = player(equipmentProfile(p));
  brace = evaluateBrace(attack, actor, .24);
  assert.equal(brace.perfect, true);
  assert.equal(brace.loadGain, 26);
  assert.equal(evaluateBrace(attack, actor, .241).perfect, false);
  equipItem(p, 'harness', 'keeper-yoke');
  actor = player(equipmentProfile(p));
  assert.equal(evaluateBrace(attack, actor, .14).loadGain, 46);
  assert.equal(evaluateBrace(attack, actor, .15).perfect, false);
  assert.equal(evaluateBrace({ ...attack, z: -1 }, actor, .1).blocked, false);
  actor.stamina = 3;
  assert.equal(evaluateBrace(attack, actor, .1).guardBroken, true);
});

test('footwear affects actual dodge admission and spend plus running drain', () => {
  const p = createProgress();
  recordDefeat(p, 'marlbank-0');
  interact('supply', p);
  equipItem(p, 'footwear', 'shell-heel');
  let actor = player(equipmentProfile(p), { stamina: 18 });
  assert.equal(startDodge(actor, { x: 1, z: 0 }), true);
  assert.equal(actor.stamina, 0);
  actor = player(equipmentProfile(p));
  recoverStamina(actor, 1, true);
  assert.equal(actor.stamina, 89);
  equipItem(p, 'footwear', 'split-sole');
  actor = player(equipmentProfile(p), { stamina: 24 });
  assert.equal(startDodge(actor, { x: 1, z: 0 }), false);
  actor.stamina = 25;
  assert.equal(startDodge(actor, { x: 1, z: 0 }), true);
  assert.equal(actor.stamina, 0);
  actor = player(equipmentProfile(p));
  recoverStamina(actor, 1, true);
  assert.equal(actor.stamina, 94);
});
