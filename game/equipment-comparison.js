import { equipmentProfile } from './equipment.js';
import { equippedStrike, startDodge, recoverStamina, movementPace, strikeLoad, counterDuration, counterMultiplier, dodgeTravelScale } from './player-combat.js';
import { evaluateBrace, createEnemy, resolveEnemyHit } from './systems.js';

const fmt = value => String(Number(value.toFixed(2)));
const sequence = values => values.map(fmt).join(' / ');

function stats(gear,slot) {
  const actor = { gear, hp:100, stamina:100, load:40, facing:0, x:0, z:0, combo:0,
    bracing:true, guardBroken:0, attackTime:0, dodgeTime:0, counterAttack:true };
  const strikes=[0,1,2].map(combo=>equippedStrike(actor,false,combo));
  const release=equippedStrike(actor,true);
  const held={x:0,z:1,guardDamage:14};
  const normal=evaluateBrace(held,actor,1),perfect=evaluateBrace(held,actor,0);
  const keeper=evaluateBrace({...held,kind:'warden'},actor,0);
  const frontImpact=state=>{
    const target=createEnemy('bridleshell',0,0,'comparison');target.facing=0;target.state=state;
    const before=target.poise;
    resolveEnemyHit(target,{...strikes[0],x:0,z:1,damage:20});
    return fmt(before-target.poise);
  };
  if(slot==='hammer')return [
    ['Strike time (s)',sequence(strikes.map(s=>s.duration))],
    ['Strike stamina',sequence(strikes.map(s=>s.stamina))],
    ['Strike impact',sequence(strikes.map(s=>s.impact))],
    ['Release radius (m)',fmt(release.range)],
    ['Release impact',fmt(release.impact)],
    ['Release coverage',Math.round(release.arc*180/Math.PI)+'°'],
    ['First strike · plated front impact',frontImpact('idle')],
    ['First strike · open target impact',frontImpact('recover')],
    ['Load · exposed hit',fmt(strikeLoad(actor,{exposed:true}))],
    ['Load · armored hit',fmt(strikeLoad(actor,{armored:true}))],
  ];
  if(slot==='harness'){
    const resting={...actor,stamina:0,bracing:false},braced={...actor,stamina:0};
    recoverStamina(resting,1);recoverStamina(braced,1);
    return [
      ['True-brace window (s)',fmt(gear.braceWindow??.18)],
      ['True-brace load',fmt(perfect.loadGain)],
      ['True-brace stamina',fmt(perfect.staminaCost)],
      ['True-brace interruption (s)',fmt(perfect.staggerTime)],
      ['True-brace interruption · keeper (s)',fmt(keeper.staggerTime)],
      ['Ordinary brace stamina¹',fmt(normal.staminaCost)],
      ['Ordinary brace load',fmt(normal.loadGain)],
      ['Counter window (s)',fmt(counterDuration(actor))],
      ['Counter damage bonus',fmt((counterMultiplier(actor)-1)*100)+'%'],
      ['Recovery · braced /s',fmt(braced.stamina)],
      ['Recovery · unbraced /s',fmt(resting.stamina)],
    ];
  }
  const moving={...actor,bracing:false},dodge={...moving},running={...moving};
  startDodge(dodge,{x:1,z:0});recoverStamina(running,1,true);
  return [
    ['Dodge stamina',fmt(100-dodge.stamina)],
    ['Dodge protection (s)',fmt(dodge.invulnerable)],
    ['Dodge travel · stock = 100%',fmt(dodgeTravelScale(actor)*100)+'%'],
    ['Walk pace (m/s)',fmt(movementPace(moving))],
    ['Brace pace (m/s)',fmt(movementPace(actor))],
    ['Run pace (m/s)',fmt(movementPace(moving,true))],
    ['Run stamina /s',fmt(100-running.stamina)],
  ];
}

/** Show only differences, comparing alternatives to fitted gear. */
export function equipmentComparison(progress,slot,id) {
  const current=progress.equipment[slot];
  const selected=current===id;
  const profile=choice=>equipmentProfile({...progress,equipment:{...progress.equipment,[slot]:choice}});
  const from=stats(profile(selected?null:current),slot);
  const to=stats(profile(id),slot);
  return {baseline:selected?'Stock':'Fitted',rows:to.flatMap(([label,value],i)=>
    value===from[i][1]?[]:[{label,from:from[i][1],to:value}])};
}
