import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { EQUIPMENT, EQUIPMENT_SLOTS, equipmentDrops, recoveredEquipment, equipItem, equipmentProfile, pendingEquipment, collectEquipmentDrop, canReachEquipment, canRefitEquipment } from '../game/equipment.js';
import { createProgress, recordDefeat, interact, loadProgress, serializeProgress, evaluateBrace, objectives, safeSalvagePosition, salvagePathClear, canStandAt, attackHits, createEnemy, resolveEnemyHit, staggerEnemy } from '../game/systems.js';
import { STRIKES, RELEASE, equippedStrike, startStrike, startDodge, recoverStamina, movementPace, strikeLoad, counterDuration, counterMultiplier, strikeDrive, dodgePace, dodgeTravelScale } from '../game/player-combat.js';

import { MARLBANK_ENCOUNTERS, encounterFor } from '../game/encounters.js';
import { equipmentComparison } from '../game/equipment-comparison.js';

function defeatAndRecover(p,id,options={}) {
  assert.equal(recordDefeat(p,id,options),true);
  const point=p.equipmentGround[id];
  assert.ok(point,'a defeated authored encounter must leave a bundle');
  assert.equal(collectEquipmentDrop(p,id,point),true);
}

function player(gear = {}, more = {}) {
  return { hp: 100, stamina: 100, staminaDelay: 0, load: 40, facing: 0, x: 0, z: 0,
    attackTime: 0, dodgeTime: 0, guardBroken: 0, combo: 0, lastAttack: -3, bracing: true, gear, ...more };
}

test('every encounter and the stores supply unique authored equipment, separate from mission collars', () => {
  const p = createProgress();
  assert.equal(EQUIPMENT.length, 20);
  assert.equal(new Set(EQUIPMENT.map(item => item.id)).size, 20);
  assert.equal(recoveredEquipment(p).length, 0);
  const counts=[2,2,3,3,3,2];let total=0;
  for (let i = 0; i < 6; i++) {
    const id = `marlbank-${i}`;
    assert.equal(equipmentDrops(id).length, counts[i]);total+=counts[i];
    defeatAndRecover(p, id, { fitting: i >= 2 && i <= 4, boss: i === 5 });
    assert.equal(recordDefeat(p, id), false);
    assert.equal(recoveredEquipment(p).length, total);
  }
  assert.equal(p.fittings, 3);
  assert.equal(equipmentDrops('supply-cache').length, 5);
  assert.equal(interact('supply', p).changed, true);
  assert.equal(interact('supply', p).changed, false);
  assert.equal(recoveredEquipment(p).length, 20);
  assert.equal(p.fittings, 3);
  assert.equal(objectives(p).target, 'siv');
  assert.deepEqual(p.equipment, { hammer: null, harness: null, footwear: null });
});

test('owned items are mutually exclusive within a slot and persist; stock can always be restored', () => {
  const p = createProgress();
  assert.equal(equipItem(p, 'hammer', 'short-socket'), false);
  interact('supply', p);
  defeatAndRecover(p, 'marlbank-0');
  defeatAndRecover(p, 'marlbank-3');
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
  assert.equal(recoveredEquipment(p).length, 9);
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
  defeatAndRecover(p, 'marlbank-3');
  defeatAndRecover(p, 'marlbank-4');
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
  for (const id of ['marlbank-1','marlbank-2','marlbank-5']) defeatAndRecover(p, id);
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
  defeatAndRecover(p, 'marlbank-0');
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
  assert.equal(recoveredEquipment(loaded).length,3);
  assert.equal(equipItem(loaded,'harness','long-strop'),true);
  assert.equal(pendingEquipment(loadProgress(serializeProgress(loaded))).length,0);
  assert.equal(recoveredEquipment(loadProgress(serializeProgress(loaded))).length,3);
});

test('save migration repairs invalid known bundles, filters unearned bundles and blocks pending equipment', () => {
  const p=createProgress();
  recordDefeat(p,'marlbank-0',{dropPosition:{x:-9,z:-10}});
  recordDefeat(p,'marlbank-1');
  const saved=loadProgress({...p,equipmentGround:{...p.equipmentGround,'marlbank-5':{x:0,z:0},'marlbank-1':{x:Infinity,z:0},'__proto__':{x:1,z:1}},equipment:{footwear:'shell-heel',harness:'shell-pad'}});
  const home=encounterFor('marlbank-1');
  assert.deepEqual(pendingEquipment(saved),[{source:'marlbank-0',x:-9,z:-10},{source:'marlbank-1',x:home.x,z:home.z}]);
  assert.deepEqual(saved.equipment,{hammer:null,harness:null,footwear:null});
  assert.equal(recoveredEquipment(saved).length,0);
});

test('new hammer choices change load routing, cadence and release geometry with their stated costs', () => {
  const p=createProgress();
  for(const id of ['marlbank-0','marlbank-2','marlbank-5'])defeatAndRecover(p,id);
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
  const p=createProgress();defeatAndRecover(p,'marlbank-3');interact('supply',p);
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
  const p=createProgress();defeatAndRecover(p,'marlbank-1');defeatAndRecover(p,'marlbank-4');interact('supply',p);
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

test('authored IDs are stable, unique and cover every enemy reward',()=>{
  assert.equal(new Set(MARLBANK_ENCOUNTERS.map(e=>e.id)).size,MARLBANK_ENCOUNTERS.length);
  for(const item of EQUIPMENT)assert.ok(item.source==='supply-cache'||encounterFor(item.source));
  for(const enemy of MARLBANK_ENCOUNTERS){
    const p=createProgress();recordDefeat(p,enemy.id);
    assert.deepEqual(pendingEquipment(p),[{source:enemy.id,x:enemy.x,z:enemy.z}]);
    assert.equal(recoveredEquipment(p).length,0);
  }
});

test('salvage clearance repairs obstructed and off-shore points without hiding them in scenery',()=>{
  const world={colliders:[{x:0,z:0,w:2,d:2}],isWalkable:(x,z)=>Math.abs(x)<6&&Math.abs(z)<6,
    interactables:[{x:3,z:0}],spawn:{x:4,z:4}};
  for(const point of [{x:0,z:0},{x:90,z:90},{x:3,z:0}]){
    const safe=safeSalvagePosition(point,{x:2,z:2},world);
    assert.equal(canStandAt(safe,world.colliders,world.isWalkable,.45),true);
    assert.ok(Math.hypot(safe.x-3,safe.z)>=1.1);
  }
  const a={x:-1.3,z:0},b={x:.7,z:0};
  assert.equal(salvagePathClear(a,b,world),false);
  assert.equal(canReachEquipment(b,a,(from,to)=>salvagePathClear(from,to,world)),false);
  assert.equal(salvagePathClear({x:-3,z:2},{x:-1.5,z:2},world),true);
});

test('pickup cannot cross scenery or exceed the same distance as its prompt',()=>{
  const p=createProgress();recordDefeat(p,'marlbank-0',{dropPosition:{x:0,z:0}});
  assert.equal(collectEquipmentDrop(p,'marlbank-0',{x:2.11,z:0}),false);
  assert.equal(collectEquipmentDrop(p,'marlbank-0',{x:1,z:0},()=>false),false);
  assert.equal(collectEquipmentDrop(p,'marlbank-0',{x:2.1,z:0},()=>true),true);
  assert.equal(pendingEquipment(p).length,0);
});

test('refitting cannot be used while committed, counter-ready, or pursued',()=>{
  const a=player({}, {bracing:false});
  assert.equal(canRefitEquipment(a,[]),true);
  for(const state of [{attackTime:.1},{dodgeTime:.1},{counter:.1},{guardBroken:.1},{hp:0}]){
    assert.equal(canRefitEquipment({...a,...state},[]),false);
  }
  assert.equal(canRefitEquipment(a,[{x:6.4,z:0,hp:10,state:'idle'}]),false);
  assert.equal(canRefitEquipment(a,[{x:8,z:0,hp:10,state:'chase'}]),false);
  assert.equal(canRefitEquipment(a,[{x:8,z:0,hp:10,state:'return'}]),true);
  assert.equal(canRefitEquipment(a,[{x:1,z:0,hp:0,state:'dead'}]),true);
});

test('faster strike cadence preserves the intended forward drive at different fixed steps',()=>{
  const travel=(duration,dt)=>{
    const a=player({}, {bracing:false,attackDuration:duration,attackTime:duration});
    let total=0;
    while(a.attackTime>0){total+=strikeDrive(a,dt);a.attackTime=Math.max(0,a.attackTime-dt);}
    return total;
  };
  const base=travel(STRIKES[0].duration,1/60),quick=travel(STRIKES[0].duration*.9,1/60);
  assert.ok(Math.abs(base-quick)<1e-9);
  assert.ok(Math.abs(base-travel(STRIKES[0].duration,1/30))<1e-9);
});

test('every item exposes real stock and fitted comparisons, and every legal kit survives a save',()=>{
  const p=createProgress();
  for(const encounter of MARLBANK_ENCOUNTERS)defeatAndRecover(p,encounter.id);
  interact('supply',p);
  const options=Object.fromEntries(EQUIPMENT_SLOTS.map(slot=>[slot.id,[null,...EQUIPMENT.filter(item=>item.slot===slot.id).map(item=>item.id)]]));
  for(const item of EQUIPMENT){
    const comparison=equipmentComparison(p,item.slot,item.id);
    assert.ok(comparison.rows.length>=2,item.name);
    for(const row of comparison.rows){assert.notEqual(row.from,row.to);assert.ok(!/NaN|undefined/.test(row.from+row.to));}
  }
  equipItem(p,'hammer','return-stop');
  const transfer=equipmentComparison(p,'hammer','transfer-collar');
  assert.deepEqual(transfer.rows,[{label:'Release radius (m)',from:'4.75',to:'3.4'},{label:'Release impact',from:'54',to:'84'}]);
  assert.equal(equipmentComparison(p,'hammer','return-stop').baseline,'Stock');
  let count=0;
  for(const hammer of options.hammer)for(const harness of options.harness)for(const footwear of options.footwear){
    p.equipment={hammer,harness,footwear};
    assert.deepEqual(loadProgress(serializeProgress(p)).equipment,p.equipment);
    const gear=equipmentProfile(p);
    assert.ok(Object.values(gear).every(Number.isFinite));
    count++;
  }
  assert.equal(count,441);
});

test('Heron-foot shoe truly changes release reach and coverage, not cost or damage',()=>{
  const p=createProgress();interact('supply',p);assert.equal(equipItem(p,'hammer','heron-foot'),true);
  const a=player(equipmentProfile(p)),step=equippedStrike(a,true);
  assert.equal(step.load,40);assert.equal(step.impact,RELEASE.impact);
  assert.equal(step.range,5.4);assert.equal(step.arc,Math.PI*2/3);
  const atk={x:0,z:0,angle:0,...step};
  assert.equal(attackHits(atk,{x:0,z:5.2},0),true);
  assert.equal(attackHits(atk,{x:0,z:-2},0),false);
  assert.equal(attackHits(atk,{x:3,z:0},0),false);
  assert.equal(attackHits(atk,{x:1.5,z:2},0),true);
  assert.equal(attackHits({...RELEASE,x:0,z:0,angle:0},{x:0,z:-2},0),true);
  assert.equal(startStrike(a,0,true),true);assert.equal(a.load,0);
  assert.equal(equipmentComparison(p,'hammer','heron-foot').rows.find(r=>r.label==='Release coverage').to,'120°');
});

test('witness pin routes balance damage without affecting vitality or heavy releases',()=>{
  const p=createProgress();defeatAndRecover(p,'marlbank-2');equipItem(p,'hammer','third-course');
  const a=player(equipmentProfile(p));
  const measure=(state,gear,heavy=false)=>{
    const target=createEnemy('bridleshell',0,0,'study');target.facing=0;target.state=state;
    const before=target.poise,step=equippedStrike(player(gear),heavy);
    const result=resolveEnemyHit(target,{...step,x:0,z:1,damage:20,heavy});
    return {damage:result.damage,impact:before-target.poise};
  };
  const front=measure('idle',{}),pinFront=measure('idle',a.gear),open=measure('recover',{}),pinOpen=measure('recover',a.gear);
  assert.equal(pinFront.damage,front.damage);assert.equal(pinOpen.damage,open.damage);
  assert.ok(Math.abs(pinFront.impact/front.impact-1.8)<1e-9);
  assert.ok(Math.abs(pinOpen.impact/open.impact-.75)<1e-9);
  assert.deepEqual(measure('idle',a.gear,true),measure('idle',{},true));
  assert.equal(equipmentComparison(p,'hammer','third-course').rows.find(r=>r.label==='First strike · plated front impact').to,'8.64');
});

test('red-loop catch demands the higher stamina cost and buys real interruption time',()=>{
  const p=createProgress();defeatAndRecover(p,'marlbank-3');equipItem(p,'harness','red-loop');
  const a=player(equipmentProfile(p),{stamina:8}),strike={x:0,z:1,guardDamage:14};
  assert.equal(evaluateBrace(strike,{...a,stamina:7},.1).guardBroken,true);
  const verdict=evaluateBrace(strike,a,.1);
  assert.equal(verdict.perfect,true);assert.equal(verdict.staminaCost,8);assert.equal(verdict.loadGain,34);
  assert.ok(Math.abs(verdict.staggerTime-1.35)<1e-9);
  assert.equal(evaluateBrace({...strike,kind:'warden'},a,.1).staggerTime,1.15);
  const target=createEnemy('drowned',0,1,'study');
  staggerEnemy(target,verdict.staggerTime);assert.ok(Math.abs(target.timer-1.35)<1e-9);
  assert.deepEqual(evaluateBrace(strike,{...a,stamina:100},.5),evaluateBrace(strike,player({}),.5));
});

test('hatch heel irons change travel but preserve dodge duration, spend and cancel rules',()=>{
  const p=createProgress();defeatAndRecover(p,'marlbank-4');equipItem(p,'footwear','hatch-heels');
  const a=player(equipmentProfile(p)),stock=player({});
  for(const phase of [0,.25,.5,1])assert.ok(Math.abs(dodgePace(a,phase)/dodgePace(stock,phase)-1.2)<1e-9);
  assert.equal(dodgeTravelScale(a),1.2);
  assert.equal(startDodge(a,{x:1,z:0}),true);assert.equal(startDodge(stock,{x:1,z:0}),true);
  assert.equal(a.dodgeTime,stock.dodgeTime);assert.equal(a.stamina,stock.stamina);assert.equal(a.invulnerable,.22);
  assert.equal(startDodge(a,{x:0,z:1}),false);
});

test('the four authored studies have their own provenance, material mark and bundled illustration',()=>{
  const studied=EQUIPMENT.filter(item=>item.illustration);
  assert.deepEqual(studied.map(item=>item.id),['heron-foot','third-course','red-loop','hatch-heels']);
  assert.equal(new Set(studied.map(item=>item.illustration)).size,4);
  for(const item of studied){
    assert.ok(item.history.length>100&&item.material&&item.mark);
    assert.notEqual(item.source,'marlbank-5','new pieces should be useful before the keeper');
    const svg=readFileSync(new URL('../game/item-art/'+item.illustration,import.meta.url),'utf8');
    assert.match(svg,/<svg [^>]*viewBox="0 0 320 208"/);
    assert.match(svg,/<title id="title">[^<]+<\/title>/);
    assert.doesNotMatch(svg,/<script|<image|https?:\/\/(?!www\.w3\.org\/2000\/svg)/);
  }
});
