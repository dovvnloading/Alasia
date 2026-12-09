import test from 'node:test';
import assert from 'node:assert/strict';
import { EQUIPMENT, EQUIPMENT_SLOTS, equipmentDrops, recoveredEquipment, equipItem, equipmentProfile, pendingEquipment, collectEquipmentDrop } from '../game/equipment.js';
import { createProgress, recordDefeat, interact, loadProgress, serializeProgress, evaluateBrace, objectives } from '../game/systems.js';
import { STRIKES, RELEASE, equippedStrike, startStrike, startDodge, recoverStamina, movementPace, strikeLoad, counterDuration, counterMultiplier } from '../game/player-combat.js';

function player(gear = {}, more = {}) {
  return { hp: 100, stamina: 100, staminaDelay: 0, load: 40, facing: 0, x: 0, z: 0,
    attackTime: 0, dodgeTime: 0, guardBroken: 0, combo: 0, lastAttack: -3, bracing: true, gear, ...more };
}

test('every encounter and the stores supply unique authored equipment, separate from mission collars', () => {
  const p = createProgress();
  assert.equal(EQUIPMENT.length, 16);
  assert.equal(new Set(EQUIPMENT.map(item => item.id)).size, 16);
  assert.equal(recoveredEquipment(p).length, 0);
  for (let i = 0; i < 6; i++) {
    const id = `marlbank-${i}`;
    assert.equal(equipmentDrops(id).length, 2);
    assert.equal(recordDefeat(p, id, { fitting: i >= 2 && i <= 4, boss: i === 5 }), true);
    assert.equal(recordDefeat(p, id), false);
    assert.equal(recoveredEquipment(p).length, 2*(i + 1));
  }
  assert.equal(p.fittings, 3);
  assert.equal(equipmentDrops('supply-cache').length, 4);
  assert.equal(interact('supply', p).changed, true);
  assert.equal(interact('supply', p).changed, false);
  assert.equal(recoveredEquipment(p).length, 16);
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
  assert.equal(recoveredEquipment(p).length, 8);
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

test('enemy bundles persist at the defeat point and cannot be equipped before nearby pickup', () => {
  const p=createProgress();
  const position={x:3.5,z:-11};
  assert.equal(recordDefeat(p,'marlbank-2',{fitting:true,dropPosition:position}),true);
  position.x=99;
  assert.equal(p.fittings,1,'mission iron remains immediate');
  assert.deepEqual(pendingEquipment(p),[{source:'marlbank-2',x:3.5,z:-11}]);
  assert.equal(recoveredEquipment(p).length,0);
  assert.equal(equipItem(p,'harness','long-strop'),false);
  assert.equal(recordDefeat(p,'marlbank-2',{dropPosition:{x:0,z:0}}),false);
  const loaded=loadProgress(serializeProgress(p));
  assert.deepEqual(loaded,p);
  assert.equal(collectEquipmentDrop(loaded,'marlbank-2',{x:0,z:0}),false);
  assert.equal(collectEquipmentDrop(loaded,'marlbank-2',{x:NaN,z:-11}),false);
  assert.equal(collectEquipmentDrop(loaded,'marlbank-2',{x:3.5,z:-9}),true);
  assert.equal(collectEquipmentDrop(loaded,'marlbank-2',{x:3.5,z:-11}),false);
  assert.equal(recoveredEquipment(loaded).length,2);
  assert.equal(equipItem(loaded,'harness','long-strop'),true);
  assert.equal(pendingEquipment(loadProgress(serializeProgress(loaded))).length,0);
  assert.equal(recoveredEquipment(loadProgress(serializeProgress(loaded))).length,2);
});

test('save migration filters unknown, invalid and unearned bundles; pending items cannot be fitted', () => {
  const p=createProgress();
  recordDefeat(p,'marlbank-0',{dropPosition:{x:-9,z:-10}});
  recordDefeat(p,'marlbank-1');
  const saved=loadProgress({...p,equipmentGround:{...p.equipmentGround,'marlbank-5':{x:0,z:0},'marlbank-1':{x:Infinity,z:0},'__proto__':{x:1,z:1}},equipment:{footwear:'shell-heel',harness:'shell-pad'}});
  assert.deepEqual(pendingEquipment(saved),[{source:'marlbank-0',x:-9,z:-10}]);
  assert.deepEqual(saved.equipment,{hammer:null,harness:'shell-pad',footwear:null});
  assert.equal(recoveredEquipment(saved).length,2);
});

test('new hammer choices change load routing, cadence and release geometry with their stated costs', () => {
  const p=createProgress();
  for(const id of ['marlbank-0','marlbank-2','marlbank-5'])recordDefeat(p,id);
  equipItem(p,'hammer','rear-joint-shim');
  let a=player(equipmentProfile(p));
  assert.equal(strikeLoad(a,{exposed:true}),19);
  assert.equal(strikeLoad(a,{armored:true}),2);
  assert.equal(strikeLoad(a,{}),10);
  equipItem(p,'hammer','offset-pin');a=player(equipmentProfile(p));
  assert.equal(startStrike(a,0),true);
  assert.equal(a.attackDuration,STRIKES[0].duration*.9);
  assert.equal(equippedStrike(a).impact,11);
  assert.equal(equippedStrike(a,true).duration,RELEASE.duration);
  equipItem(p,'hammer','transfer-collar');a=player(equipmentProfile(p));
  assert.equal(equippedStrike(a,true).range,3.4);
  assert.equal(equippedStrike(a,true).impact,84);
  assert.equal(equippedStrike(a).impact,16);
});

test('new harness choices alter the counter window or recovery stance, never both', () => {
  const p=createProgress();recordDefeat(p,'marlbank-3');interact('supply',p);
  equipItem(p,'harness','shoulder-catch');
  let a=player(equipmentProfile(p),{counterAttack:true});
  assert.equal(counterDuration(a),2.1);assert.equal(counterMultiplier(a),1.15);
  a.counterAttack=false;assert.equal(counterMultiplier(a),1);
  equipItem(p,'harness','bench-pad');a=player(equipmentProfile(p),{stamina:40});
  recoverStamina(a,1);assert.equal(a.stamina,48);
  a.bracing=false;recoverStamina(a,1);assert.equal(a.stamina,70);
  assert.equal(counterDuration(a),1.4);
});

test('new footwear modifies real movement or dodge protection without overriding commitment', () => {
  const p=createProgress();recordDefeat(p,'marlbank-1');recordDefeat(p,'marlbank-4');interact('supply',p);
  equipItem(p,'footwear','ribbed-toe');
  let a=player(equipmentProfile(p));assert.equal(movementPace(a),2.1);
  a.bracing=false;assert.equal(movementPace(a),4.05);
  a.attackTime=.2;assert.equal(movementPace(a),1.4);
  equipItem(p,'footwear','double-lashed');a=player(equipmentProfile(p),{stamina:25});
  assert.equal(startDodge(a,{x:1,z:0}),false);
  a.stamina=26;assert.equal(startDodge(a,{x:1,z:0}),true);assert.equal(a.invulnerable,.32);assert.equal(a.stamina,0);
  equipItem(p,'footwear','tow-strap');a=player(equipmentProfile(p),{bracing:false});
  assert.equal(movementPace(a,true),6.2);recoverStamina(a,1,true);assert.equal(a.stamina,88);
});
