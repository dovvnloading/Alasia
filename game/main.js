import * as THREE from './vendor/three.module.js';
import { createWorld } from './world.js';
import { createCharacter, animateCharacter } from './characters.js';
import { createBridleshell, animateBridleshell } from './bridleshell.js';
import { createProgress, loadProgress, serializeProgress, objectives, interact, recordDefeat, resolveMovement, createEnemy, advanceEnemy, attackHits, damageForAttack, resolveEnemyHit, evaluateBrace, staggerEnemy, safeSalvagePosition, salvagePathClear } from './systems.js';
import { DODGE_DURATION, equippedStrike, startStrike, startDodge, spendStamina, recoverStamina, movementPace, strikeLoad, counterDuration, counterMultiplier, strikeDrive, dodgePace } from './player-combat.js';
import { equipmentDrops, equipmentProfile, equipItem, pendingEquipment, collectEquipmentDrop, canReachEquipment, canRefitEquipment } from './equipment.js';
import { createSalvageArt } from './salvage-art.js';
import { GameUI } from './ui.js';
import { ShoreEffects, createTelegraph, updateTelegraph } from './effects.js';
import { ShoreAudio } from './audio.js';

const $=id=>document.getElementById(id), clamp=(n,a,b)=>Math.min(b,Math.max(a,n)), SAVE_KEY='alasia.marlbank.v1', LEGACY_SAVE_KEY='alasia.orren.v1', SETTINGS_KEY='alasia.settings.v1';
const defaults={quality:matchMedia('(pointer:coarse)').matches?'balanced':'high',audio:true,reducedMotion:matchMedia('(prefers-reduced-motion: reduce)').matches,largeUI:false};
let settings={...defaults},saved=null,storageAvailable=true;
try { const v=JSON.parse(localStorage.getItem(SETTINGS_KEY)||'{}')||{};for(const k of ['audio','reducedMotion','largeUI'])if(typeof v[k]==='boolean')settings[k]=v[k];if(['high','balanced'].includes(v.quality))settings.quality=v.quality; }catch { /* Invalid settings never invalidate a journey. */ }
try { saved=loadProgress(localStorage.getItem(SAVE_KEY) ?? localStorage.getItem(LEGACY_SAVE_KEY)); }catch {storageAvailable=false;}

const renderer=new THREE.WebGLRenderer({canvas:$('world-canvas'),antialias:true,alpha:false,powerPreference:'high-performance'});
renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.04;
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
const scene=new THREE.Scene();scene.background=new THREE.Color('#a8afb6');scene.fog=new THREE.Fog('#a8afb6',48,116);
const camera=new THREE.PerspectiveCamera(38,innerWidth/innerHeight,.2,240);
const hemi=new THREE.HemisphereLight(0xd8e0eb,0x55545a,1.5);scene.add(hemi);
const sunlight=new THREE.DirectionalLight(0xfff1dd,2.25);sunlight.position.set(-24,43,21);sunlight.target.position.set(0,0,-6);scene.add(sunlight,sunlight.target);
sunlight.castShadow=true;sunlight.shadow.camera.left=-40;sunlight.shadow.camera.right=40;sunlight.shadow.camera.top=42;sunlight.shadow.camera.bottom=-42;sunlight.shadow.camera.near=1;sunlight.shadow.camera.far=110;sunlight.shadow.bias=-.00018;sunlight.shadow.normalBias=.025;sunlight.shadow.radius=2;
const fillLight=new THREE.DirectionalLight(0xb9c6dd,.58);fillLight.position.set(20,15,-20);scene.add(fillLight);
const world=createWorld(scene,{quality:settings.quality});
const effects=new ShoreEffects(scene),audio=new ShoreAudio(settings.audio);
let progress=createProgress(),mode='menu',resumeMode='menu',elapsed=0,simTime=0,accumulator=0,lastFrame=performance.now(),mapTick=0,saveTick=0,shake=0,hitstop=0,contextLost=false;
let nearest=null,dialogueWasComplete=false,firstMove=false,firstCombat=false,queuedAttack=0,queuedDodge=0,queuedRelease=0,hasJourney=false;
let firstBrace=false,firstArmor=false,firstExhaustion=false;
const input={keys:new Set(),pointerHeld:false,braceHeld:false,touchX:0,touchY:0,aim:false,mouse:new THREE.Vector2(),attackPointer:null,bracePointer:null};
const player={x:0,z:14,hp:100,stamina:100,load:0,facing:Math.PI,speed:0,attackTime:0,attackDuration:.52,attackHit:false,combo:0,lastAttack:-3,dodgeTime:0,dodgeX:0,dodgeZ:-1,hurt:0,invulnerable:0,bracing:false,braceInputHeld:false,braceAge:0,perfectBrace:0,counter:0,counterAttack:false,guardBroken:0,staminaDelay:0,velocityX:0,velocityZ:0,stepClock:0,heavy:false};
const combatStats={strikes:0,blocks:0,perfectBraces:0,dodges:0,guardBreaks:0,armoredHits:0,exposedHits:0};
const hero=createCharacter('player');scene.add(hero);const heroShadow=effects.shadow(1.7);
let cameraAngle=.58,cameraDistance=24,zoomTarget=24;const cameraTarget=new THREE.Vector3(-3,0,10),cameraImpulse=new THREE.Vector3(),raycaster=new THREE.Raycaster(),groundPlane=new THREE.Plane(new THREE.Vector3(0,1,0),0),aimPoint=new THREE.Vector3(),projection=new THREE.Vector3();
const ui=new GameUI(world,handleAction,changeSetting);
const npcs=[];
for(const [kind,x,z,facing,role] of [['siv',2,12,2.5,'Shore crew'],['ada',-3,12,.6,'From Sere'],['worker',-13.3,13.4,1.5,''],['worker',6.3,14.3,-1.2,''],['worker',-9.7,20.3,Math.PI,'']]){
  const actor=createCharacter(kind,{variant:npcs.length%3});actor.position.set(x,world.heightAt(x,z)+.07,z);actor.rotation.y=facing;scene.add(actor);const shadow=effects.shadow(1.3);shadow.position.set(x,world.heightAt(x,z)+.04,z);const label=kind==='worker'?null:ui.createLabel(kind==='siv'?'Siv':'Ada Sen',role);npcs.push({kind,x,z,actor,shadow,label,facing});
}
const enemies=world.enemySpawns.map((spawn,i)=>{
  const kind=spawn.kind,enemy=createEnemy(kind,spawn.x,spawn.z,spawn.id);enemy.visualKind=kind;enemy.actor=kind==='bridleshell'?createBridleshell({variant:i}):createCharacter(kind,{variant:i%3});enemy.actor.position.set(enemy.x,world.heightAt(enemy.x,enemy.z)+.06,enemy.z);scene.add(enemy.actor);enemy.shadow=effects.shadow(kind==='warden'?2.5:kind==='bridleshell'?2.2:1.6);enemy.telegraph=createTelegraph(scene,kind==='warden'?3.15:1.8,kind==='warden'?Math.PI*2:1.65);enemy.label=ui.createLabel('', '',true);enemy.hurt=0;enemy.deathAge=0;enemy.animAttack=0;enemy.radius=kind==='bridleshell'?.62:enemy.radius;return enemy;
});
const salvageVisuals=new Map(enemies.map(e=>[e.id,{...createSalvageArt(scene,e.kind),label:ui.createLabel('Recover equipment',e.kind==='bridleshell'?'SHELL PARTS':e.kind==='warden'?'KEEPER’S FITTINGS':'HARNESS PARTS')} ]));
for(const visual of salvageVisuals.values()){visual.label.classList.add('salvage-label');visual.label.hidden=true;}
for(const house of world.occluders){house.material=house.material.clone();house.material.transparent=true;house.userData.opacity=1;}
const objectiveMarker=new THREE.Mesh(new THREE.OctahedronGeometry(.13),new THREE.MeshBasicMaterial({color:0xe4e3cb,transparent:true,opacity:.85}));scene.add(objectiveMarker);
const markerFoot=new THREE.Mesh(new THREE.RingGeometry(.30,.34,32),new THREE.MeshBasicMaterial({color:0xd2d7b9,transparent:true,opacity:.55,side:THREE.DoubleSide,depthWrite:false}));markerFoot.rotation.x=-Math.PI/2;scene.add(markerFoot);

function resize(){const w=$('app').clientWidth,h=$('app').clientHeight;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();}
function quality(){renderer.setPixelRatio(Math.min(devicePixelRatio,settings.quality==='high'?1.8:1.15));const s=settings.quality==='high'?2048:1024;sunlight.shadow.mapSize.set(s,s);if(sunlight.shadow.map){sunlight.shadow.map.dispose();sunlight.shadow.map=null;}sunlight.shadow.needsUpdate=true;resize();document.body.classList.toggle('large-ui',settings.largeUI);}
quality();ui.audio(settings.audio);addEventListener('resize',resize);

function save(show=false){if(!hasJourney)return;progress.health=player.hp;try{localStorage.setItem(SAVE_KEY,serializeProgress(progress));saved=loadProgress(progress);storageAvailable=true;if(show)ui.toast('Your place on the shore is saved.','JOURNEY SAVED');}catch{if(storageAvailable){ui.toast('This device cannot keep a save. You can still finish this visit.','SAVE UNAVAILABLE');storageAvailable=false;}}}
function resetInput(){input.keys.clear();input.pointerHeld=false;input.braceHeld=false;input.attackPointer=input.bracePointer=null;input.touchX=input.touchY=0;queuedAttack=queuedDodge=queuedRelease=0;player.bracing=false;player.braceInputHeld=false;player.braceAge=0;player.velocityX=player.velocityZ=0;$('joystick-knob').style.transform='';}
function resetActors(){
  for(const e of enemies){
    Object.assign(e,createEnemy(e.kind,e.homeX,e.homeZ,e.id));
    if(progress.enemiesDefeated.includes(e.id)){e.hp=0;e.state='dead';e.deathAge=3;}else e.deathAge=0;
    e.hurt=0;e.animAttack=0;e.actor.visible=e.hp>0;e.shadow.visible=e.hp>0;e.telegraph.visible=false;
  }
}
function resetPlayerActions(){
  Object.assign(player,{attackTime:0,dodgeTime:0,hurt:0,bracing:false,braceInputHeld:false,braceAge:0,perfectBrace:0,counter:0,counterAttack:false,guardBroken:0,staminaDelay:0,velocityX:0,velocityZ:0,lastAttack:-3,combo:0});
  hitstop=0;cameraImpulse.set(0,0,0);queuedAttack=queuedDodge=queuedRelease=0;
}
const clearSalvagePath=(from,to)=>salvagePathClear(from,to,world);
function restoreSalvagePositions(){
  const occupied=[];
  for(const drop of pendingEquipment(progress)){
    const enemy=enemies.find(e=>e.id===drop.source);
    const point=safeSalvagePosition(drop,{x:enemy.homeX,z:enemy.homeZ},world,occupied);
    progress.equipmentGround[drop.source]=point;occupied.push(point);
  }
}
function begin(continuing=false){
  hasJourney=true;
  progress=continuing&&saved?loadProgress(saved):createProgress();
  restoreSalvagePositions();nearest=null;
  player.gear=equipmentProfile(progress);
  const p=progress.checkpoint||world.spawn;player.x=world.isWalkable(p.x,p.z)?p.x:world.spawn.x;player.z=world.isWalkable(p.x,p.z)?p.z:world.spawn.z;player.hp=progress.health>0?progress.health:100;player.stamina=100;player.load=0;player.attackTime=0;player.dodgeTime=0;player.hurt=0;player.facing=Math.PI;player.invulnerable=1;resetPlayerActions();for(const key of Object.keys(combatStats))combatStats[key]=0;
  resetActors();world.setMechanismState('gauge',progress.gaugeRead);world.setMechanismState('sluice',progress.sluiceRepaired);world.setMechanismState('ferry',progress.completed);
  mode='playing';resumeMode='playing';ui.closeModal();ui.closeDialogue();ui.mode('playing');resetInput();cameraAngle=.58;zoomTarget=24;cameraTarget.set(player.x,0,player.z);audio.start();audio.play('bell');ui.announce('Low Quay');$('world-canvas').focus();save();
  if(!continuing){ui.toast('W A S D to move. Speak with Siv at the landing.','YOUR FIRST LANDFALL');firstMove=false;firstCombat=false;}
}
function canRefit(){return hasJourney&&resumeMode==='playing'&&canRefitEquipment(player,enemies);}
function openPanel(kind){if(mode!=='paused'){resumeMode=mode;}resetInput();mode='paused';ui.mode(resumeMode==='menu'?'menu':'paused');ui.showModal(kind,{progress,settings,canRefit:canRefit()});if(kind==='map')ui.drawMap(player,enemies,progress,true);audio.play('ui');}
function closePanel(){ui.closeModal();if(resumeMode==='dead'){mode='dead';openPanel('death');return;}mode=resumeMode==='menu'?'menu':'playing';ui.mode(mode==='menu'?'menu':'playing');resetInput();if(mode==='playing')$('world-canvas').focus();}
function handleAction(action){
  if(action==='new'){if(saved&&saved.started)openPanel('new-confirm');else begin(false);}
  else if(action==='new-confirmed')begin(false);
  else if(action==='continue')begin(true);
  else if(['settings','controls','credits','journal','equipment','map','pause'].includes(action))openPanel(action);
  else if(action.startsWith('gear-tab:')&&mode==='paused'&&ui.modalKind==='equipment'){
    const slot=action.slice(9);if(ui.selectEquipmentTab(slot)){ui.showModal('equipment',{progress,settings,canRefit:canRefit()});$('modal').scrollTop=0;[...$('modal-content').querySelectorAll('[data-action]')].find(el=>el.dataset.action===action)?.focus({preventScroll:true});}
  }
  else if(action.startsWith('equip:')&&mode==='paused'&&ui.modalKind==='equipment'&&canRefit()){
    const [,slot,id]=action.split(':');
    if(equipItem(progress,slot,id==='stock'?null:id)){
      player.gear=equipmentProfile(progress);save();audio.play('ui');
      const scroll=$('modal').scrollTop;ui.showModal('equipment',{progress,settings,canRefit:true});$('modal').scrollTop=scroll;
      [...$('modal-content').querySelectorAll('[data-action]')].find(el=>el.dataset.action===action)?.focus({preventScroll:true});
    }
  }
  else if(action==='close')closePanel();
  else if(action==='resume'){if(resumeMode==='dead'){respawn();return;}ui.closeModal();mode='playing';resumeMode='playing';ui.mode('playing');resetInput();$('world-canvas').focus();}
  else if(action==='menu'){save();ui.closeModal();ui.closeDialogue();mode='menu';resumeMode='menu';ui.mode('menu');$('continue-button').hidden=false;resetInput();}
  else if(action==='dialogue-close')closeDialogue();
  else if(action==='interact')doInteract();
  else if(action==='audio')changeSetting('audio',!settings.audio);
  else if(action==='reset-camera'){cameraAngle=.58;zoomTarget=24;ui.toast('Camera returned to the shore view.');}
  else if(action==='respawn')respawn();
  else if(action==='fullscreen'){try{const promise=document.fullscreenElement?document.exitFullscreen?.():$('app').requestFullscreen?.();if(promise)promise.catch(()=>ui.toast('Fullscreen is unavailable in this window. Open the game page directly.'));else ui.toast('Fullscreen is unavailable in this window.');}catch{ui.toast('Fullscreen is unavailable in this window.');}}
}
function changeSetting(key,value){settings[key]=value;if(key==='quality'||key==='largeUI')quality();if(key==='audio'){audio.start();audio.setEnabled(value);ui.audio(value);}try{localStorage.setItem(SETTINGS_KEY,JSON.stringify(settings));}catch{} }

function announceEquipment(source){
  const drops=equipmentDrops(source);if(!drops.length)return;
  const featured=drops.find(item=>item.illustration);
  const summary=featured?`${featured.name} · ${drops.length-1} other piece${drops.length===2?'':'s'}`:drops.map(item=>item.name).join(' · ');
  ui.toast(summary,'EQUIPMENT RECOVERED');audio.play('collect');
}
function doInteract(){
  if(mode!=='playing'||player.hp<=0)return;
  updateNearest();if(!nearest)return;
  if(nearest.kind==='equipment'){
    const source=nearest.source;
    if(collectEquipmentDrop(progress,source,player,clearSalvagePath)){
      announceEquipment(source);updateNearest();save();
    }
    return;
  }
  const danger=enemies.some(e=>e.hp>0&&Math.hypot(e.x-player.x,e.z-player.z)<4.5);
  if(danger&&nearest.kind==='npc'){ui.toast('Make room at the landing before you stop to talk.');return;}
  dialogueWasComplete=progress.completed;const result=interact(nearest.id,progress,{dangerNearby:danger,x:player.x,z:player.z});player.hp=progress.health;resetInput();mode='dialogue';ui.mode('dialogue');ui.showDialogue(result);audio.play('ui');
  if(result.changed){world.setMechanismState('gauge',progress.gaugeRead);world.setMechanismState('sluice',progress.sluiceRepaired);world.setMechanismState('ferry',progress.completed);save();if(result.toast)ui.toast(result.toast);if(nearest.id==='supply')announceEquipment('supply-cache');if(nearest.id==='sluice'&&progress.sluiceRepaired){audio.play('bell');effects.ring(0,.9,-27,{radius:5,duration:1.2});}}
}
function closeDialogue(){if(mode!=='dialogue')return;ui.closeDialogue();mode='playing';ui.mode('playing');resetInput();$('world-canvas').focus();if(progress.completed&&!dialogueWasComplete){audio.play('bell');openPanel('complete');}}

function aimAtEnemy(range=4.5){let best=null,dist=range;for(const e of enemies){if(e.hp<=0)continue;const d=Math.hypot(e.x-player.x,e.z-player.z);if(d<dist){dist=d;best=e;}}if(best)player.facing=Math.atan2(best.x-player.x,best.z-player.z);else if(input.aim){groundPlane.constant=-world.heightAt(player.x,player.z);raycaster.setFromCamera(input.mouse,camera);if(raycaster.ray.intersectPlane(groundPlane,aimPoint))player.facing=Math.atan2(aimPoint.x-player.x,aimPoint.z-player.z);}}
function attack(){
  if(mode!=='playing')return;
  if(player.attackTime>0||player.dodgeTime>0){queuedAttack=simTime+.22;return;}
  if(!startStrike(player,simTime))return;
  aimAtEnemy();combatStats.strikes++;audio.play('swing',{combo:player.combo});
}
function release(){
  if(mode!=='playing')return;
  if(player.attackTime>0||player.dodgeTime>0){queuedRelease=simTime+.24;return;}
  if(player.load<40){ui.toast('Build 40 load with strikes or a braced impact.','RELEASE THE LOAD');return;}
  if(startStrike(player,simTime,true)){
    const step=equippedStrike(player,true);aimAtEnemy(step.arc<Math.PI*2-.001?step.range+.8:4.5);audio.play('windup');
  }
}
function dodge(buffer=true){
  if(mode!=='playing')return;
  if(!startDodge(player,moveDirection())){if(buffer&&player.attackTime>0)queuedDodge=simTime+.2;return;}
  queuedAttack=queuedDodge=queuedRelease=0;combatStats.dodges++;audio.play('dodge');
  effects.burst(player.x,world.heightAt(player.x,player.z)+.12,player.z,'#a4a09b',8,.35);
}
function impactPause(duration,direction,power){
  hitstop=Math.max(hitstop,settings.reducedMotion?Math.min(.025,duration):duration);
  if(!settings.reducedMotion){cameraImpulse.x-=direction.x*power;cameraImpulse.z-=direction.z*power;shake=Math.max(shake,power*.45);}
}
function heal(){if(mode!=='playing'||player.hp<=0)return;if(progress.flasks<=0){ui.toast('Rest by the ferry to replenish your dressings.');return;}if(player.hp>=100){ui.toast('You are already at full vitality.');return;}progress.flasks--;player.hp=Math.min(100,player.hp+45);progress.health=player.hp;audio.play('heal');effects.burst(player.x,world.heightAt(player.x,player.z)+1.1,player.z,'#c7d1b0',20,.5);ui.float('+45',{x:player.x,y:world.heightAt(player.x,player.z)+2,z:player.z},'heal');save();}
function hitEnemy(e,damage){
  if(e.hp<=0)return;
  const step=equippedStrike(player,player.heavy);
  const result=resolveEnemyHit(e,{x:player.x,z:player.z,damage:Math.round(damage*counterMultiplier(player)),impact:step.impact,heavy:player.heavy,armoredImpactScale:step.armoredImpactScale,exposedImpactScale:step.exposedImpactScale});
  e.hurt=result.armored?.12:.26;
  const length=Math.hypot(e.x-player.x,e.z-player.z)||1,direction={x:(e.x-player.x)/length,z:(e.z-player.z)/length};
  effects.impact(e.x,world.heightAt(e.x,e.z)+.8,e.z,direction,{heavy:player.heavy,armored:result.armored});
  ui.float(String(result.damage),{x:e.x,y:world.heightAt(e.x,e.z)+(e.kind==='bridleshell'?1.2:2),z:e.z},result.armored?'armored':result.exposed?'exposed':'');
  audio.play(result.armored?'armor':player.heavy?'heavy-hit':'hit',{combo:player.combo});
  impactPause(player.heavy?.065:result.armored?.025:.04,direction,player.heavy?.17:.065);
  if(!player.heavy)player.load=Math.min(100,player.load+strikeLoad(player,result));
  if(result.armored){combatStats.armoredHits++;if(!firstArmor){firstArmor=true;ui.toast('Its front plates turn the hammer. Move around it, or strike after its attack.','FIND THE OPENING');}}
  if(result.exposed)combatStats.exposedHits++;
  if(result.staggered&&e.hp>0){ui.float('UNBALANCED',{x:e.x,y:world.heightAt(e.x,e.z)+2.25,z:e.z},'message');e.telegraph.visible=false;}
  if(e.hp<=0){
    e.state='dead';e.deathAge=0;e.telegraph.visible=false;
    const before=progress.fittings;const dropPosition=safeSalvagePosition(e,{x:e.homeX,z:e.homeZ},world,pendingEquipment(progress));
    const newlyDefeated=recordDefeat(progress,e.id,{boss:e.kind==='warden',fitting:e.kind==='drowned',dropPosition});
    if(progress.fittings>before){ui.toast(`Sound iron recovered · ${progress.fittings} / 3`,'IN YOUR SATCHEL');audio.play('collect');}
    if(e.kind==='warden'){ui.toast('The keeper is free. Seat the collars at the handwheel.','THE HELD LOAD IS BROKEN');audio.play('bell');}
    if(newlyDefeated&&progress.equipmentGround[e.id]){
      if(progress.enemiesDefeated.length===1)ui.toast('Approach the chalk ring and recover useful parts with E.','SALVAGE LEFT BEHIND');
    }
    save();
  }
}
function hurtPlayer(event,source){
  if(player.hp<=0||player.invulnerable>0)return;
  const verdict=evaluateBrace(event,player,player.braceAge);
  if(verdict.blocked){
    spendStamina(player,verdict.staminaCost,.5);player.load=Math.min(100,player.load+verdict.loadGain);
    player.invulnerable=.13;combatStats.blocks++;
    const angle=Math.atan2(event.x-player.x,event.z-player.z),direction={x:-Math.sin(angle),z:-Math.cos(angle)};
    if(verdict.perfect){
      combatStats.perfectBraces++;player.perfectBrace=.42;player.counter=counterDuration(player);
      staggerEnemy(source,verdict.staggerTime);source.telegraph.visible=false;
      audio.play('perfect-brace');impactPause(.055,direction,.12);
      ui.float('TRUE BRACE',{x:player.x,y:world.heightAt(player.x,player.z)+2.3,z:player.z},'perfect');
      if(!firstBrace){firstBrace=true;ui.toast('A well-timed brace breaks their balance. Your next strike carries extra weight.','TRUE BRACE');}
    }else{audio.play('brace');impactPause(.028,direction,.06);ui.float('BRACED',{x:player.x,y:world.heightAt(player.x,player.z)+2.2,z:player.z},'message');}
    effects.impact(player.x,world.heightAt(player.x,player.z)+1,player.z,direction,{perfect:verdict.perfect,armored:true});
    return;
  }
  if(verdict.guardBroken){player.guardBroken=.55;player.bracing=false;spendStamina(player,player.stamina,.7);combatStats.guardBreaks++;ui.float('BRACE BROKEN',{x:player.x,y:world.heightAt(player.x,player.z)+2.3,z:player.z},'enemy-hit');}
  player.hp=Math.max(0,player.hp-event.damage);progress.health=player.hp;player.hurt=.32;player.invulnerable=.38;
  ui.flash();audio.play('hurt');ui.float(`−${event.damage}`,{x:player.x,y:world.heightAt(player.x,player.z)+2.2,z:player.z},'enemy-hit');
  const length=Math.hypot(player.x-event.x,player.z-event.z)||1;
  impactPause(.045,{x:(player.x-event.x)/length,z:(player.z-event.z)/length},.18);
  if(player.hp<=0){progress.deaths++;mode='dead';resetInput();save();setTimeout(()=>{if(mode==='dead')openPanel('death');},650);}
}
function respawn(){nearest=null;player.x=progress.checkpoint.x;player.z=progress.checkpoint.z;player.hp=100;player.stamina=100;player.load=0;player.attackTime=0;player.dodgeTime=0;player.invulnerable=2;resetPlayerActions();progress.health=100;progress.flasks=3;resetActors();cameraTarget.set(player.x,0,player.z);ui.closeModal();mode='playing';resumeMode='playing';ui.mode('playing');resetInput();save();ui.toast('Your observations and completed work are kept.','BACK ABOVE THE WATERLINE');$('world-canvas').focus();}

function moveDirection(){let dx=(input.keys.has('KeyD')||input.keys.has('ArrowRight')?1:0)-(input.keys.has('KeyA')||input.keys.has('ArrowLeft')?1:0)+input.touchX;let dy=(input.keys.has('KeyS')||input.keys.has('ArrowDown')?1:0)-(input.keys.has('KeyW')||input.keys.has('ArrowUp')?1:0)+input.touchY;const l=Math.hypot(dx,dy);if(l>1){dx/=l;dy/=l;}return {x:Math.cos(cameraAngle)*dx+Math.sin(cameraAngle)*dy,z:-Math.sin(cameraAngle)*dx+Math.cos(cameraAngle)*dy};}
function updateSimulation(dt){
  if(mode!=='playing')return;
  simTime+=dt;progress.playSeconds+=dt;
  for(const key of ['invulnerable','hurt','guardBroken','perfectBrace','counter'])player[key]=Math.max(0,player[key]-dt);
  const wantsBrace=input.keys.has('KeyQ')||input.braceHeld;
  if(wantsBrace&&!player.braceInputHeld)queuedAttack=queuedRelease=0;
  player.braceAge=wantsBrace?(player.braceInputHeld?player.braceAge+dt:0):0;
  player.braceInputHeld=wantsBrace;
  player.bracing=wantsBrace&&player.dodgeTime<=0&&player.attackTime<=0&&player.guardBroken<=0&&player.stamina>=4;
  if(input.keys.has('KeyZ'))cameraAngle+=dt*1.1;if(input.keys.has('KeyC'))cameraAngle-=dt*1.1;
  if(queuedDodge>simTime)dodge(false);
  const v=moveDirection(),moving=Math.hypot(v.x,v.z)>.05;
  const sprinting=moving&&input.keys.has('ShiftLeft')&&player.stamina>8&&!player.bracing&&player.attackTime<=0&&player.dodgeTime<=0&&player.guardBroken<=0;
  let dx=0,dz=0;player.speed=0;
  if(player.dodgeTime>0){
    const t=1-player.dodgeTime/DODGE_DURATION,pace=dodgePace(player,t);
    player.dodgeTime=Math.max(0,player.dodgeTime-dt);dx=player.dodgeX*pace*dt;dz=player.dodgeZ*pace*dt;
    player.velocityX=player.velocityZ=0;player.facing=Math.atan2(player.dodgeX,player.dodgeZ);
  }else{
    const pace=movementPace(player,sprinting);
    const smoothing=1-Math.exp(-dt*(moving?20:28));
    player.velocityX+=(v.x*pace-player.velocityX)*smoothing;player.velocityZ+=(v.z*pace-player.velocityZ)*smoothing;
    dx=player.velocityX*dt;dz=player.velocityZ*dt;player.speed=Math.hypot(player.velocityX,player.velocityZ)/4.35;
    if(moving&&!player.bracing&&player.attackTime<=0){const desired=Math.atan2(v.x,v.z),delta=Math.atan2(Math.sin(desired-player.facing),Math.cos(desired-player.facing));player.facing+=delta*(1-Math.exp(-dt*21));}
    const drive=strikeDrive(player,dt);
    dx+=Math.sin(player.facing)*drive;dz+=Math.cos(player.facing)*drive;
  }
  if(player.bracing)aimAtEnemy();
  const pos=resolveMovement(player,{x:dx,z:dz},world.colliders,world.isWalkable,.34);player.x=pos.x;player.z=pos.z;
  // Dodges can pass a creature; ordinary footwork keeps the two silhouettes apart.
  if(player.dodgeTime<=0)for(const e of enemies){
    if(e.hp<=0)continue;
    const ex=player.x-e.x,ez=player.z-e.z,d=Math.hypot(ex,ez),minimum=.32+e.radius*.82;
    if(d<minimum&&d>.001){const push=resolveMovement(player,{x:ex/d*(minimum-d),z:ez/d*(minimum-d)},world.colliders,world.isWalkable,.34);player.x=push.x;player.z=push.z;}
  }
  if(moving&&player.dodgeTime<=0){player.stepClock+=dt*player.speed;if(player.stepClock>.31){player.stepClock=0;audio.play('step');}}
  recoverStamina(player,dt,sprinting);
  if(player.stamina<12&&!firstExhaustion){firstExhaustion=true;ui.toast('Let the hammer settle. Stamina returns quickly when you stop striking or bracing.','TAKE A BREATH');}
  if(player.attackTime>0){
    player.attackTime=Math.max(0,player.attackTime-dt);
    const attackProgress=1-player.attackTime/player.attackDuration;
    if(attackProgress>.36&&!player.attackHit){
      player.attackHit=true;const y=world.heightAt(player.x,player.z),step=equippedStrike(player,player.heavy);
      if(player.heavy){
        const directed=step.arc<Math.PI*2-.001;
        if(directed)effects.directedRelease(player.x,y,player.z,player.facing,step);
        else effects.ring(player.x,y+.05,player.z,{radius:step.range,duration:.45,width:.055});
        effects.burst(player.x,y+.1,player.z,'#aba49a',38,1.1,directed?{x:Math.sin(player.facing),z:Math.cos(player.facing)}:null);audio.play('release');
      }else effects.sweep(player.x,y,player.z,player.facing,player.combo);
      const atk={x:player.x,z:player.z,angle:player.facing,range:step.range,arc:step.arc};
      for(const e of enemies)if(e.hp>0&&attackHits(atk,e,e.radius))hitEnemy(e,damageForAttack(player.heavy?'release':'light',player.combo));
    }
  }
  if(player.attackTime<=0&&player.dodgeTime<=0){
    if(queuedRelease>simTime&&player.load>=40){queuedRelease=0;release();}
    else if(queuedAttack>simTime||!wantsBrace&&(input.pointerHeld||input.keys.has('KeyJ'))){queuedAttack=0;attack();}
  }
  const moveEnemy=(position,delta,radius)=>{
    const next=resolveMovement(position,delta,world.colliders,world.isWalkable,radius);
    return {...next,blocked:Math.hypot(next.x-position.x-delta.x,next.z-position.z-delta.z)>.035};
  };
  for(const e of enemies){
    e.hurt=Math.max(0,e.hurt-dt);if(e.hp<=0){e.deathAge+=dt;continue;}
    const events=advanceEnemy(e,player,dt,{move:moveEnemy});
    for(const event of events){
      if(event.type==='aggro'&&!firstCombat){firstCombat=true;ui.toast('Read the rust warning. Dodge away, or raise Q just before the blow to break its balance.','A WEIGHT COMMITS');}
      if(event.type==='phase'){
        ui.toast('The bindings have broken. Watch for the keeper’s delayed ground strike.','THE BURDEN SHIFTS');
        effects.burst(e.x,world.heightAt(e.x,e.z)+1.1,e.z,'#96928d',30,1);audio.play('phase');
      }
      if(event.type==='attack'){
        e.animAttack=e.attackDuration||.42;
        audio.play(e.attackKind==='slam'?'enemy-slam':e.attackKind==='rush'?'rush':'enemy-swing');
        if(e.attackKind==='slam'){
          effects.ring(e.x,world.heightAt(e.x,e.z)+.04,e.z,{radius:e.attackRange,color:0xae8a79,duration:.4,width:.045});
          effects.burst(e.x,world.heightAt(e.x,e.z)+.12,e.z,'#a69d92',30,1.1);
        }else if(e.attackKind==='overhead'){
          effects.burst(e.x+Math.sin(e.facing)*2.1,world.heightAt(e.x,e.z)+.12,e.z+Math.cos(e.facing)*2.1,'#aaa59c',16,.8);
        }
      }
      if(event.type==='strike'&&attackHits(event,player))hurtPlayer(event,e);
    }
    // A committed warning never slides because another creature brushes past it.
    if(['idle','chase','return'].includes(e.state))for(const other of enemies){
      if(other===e||other.hp<=0)continue;
      const ex=e.x-other.x,ez=e.z-other.z,d=Math.hypot(ex,ez),minimum=e.radius+other.radius+.16;
      if(d>.01&&d<minimum){const push=resolveMovement(e,{x:ex/d*(minimum-d)*.15,z:ez/d*(minimum-d)*.15},world.colliders,world.isWalkable,e.radius);e.x=push.x;e.z=push.z;}
    }
  }
  updateNearest();
  saveTick+=dt;if(saveTick>12){saveTick=0;save();}
}
function updateNearest(){
  nearest=null;let distance=2.55;
  for(const target of world.interactables){const d=Math.hypot(player.x-target.x,player.z-target.z);if(d<distance){distance=d;nearest={...target,label:target.kind==='npc'?`Speak with ${target.label}`:target.id==='ferry'?'Rest at the ferry bench':target.id==='supply'?'Search the work stores':target.id==='sluice'?'Inspect the return mechanism':target.label};}}
  for(const drop of pendingEquipment(progress)){
    const d=Math.hypot(player.x-drop.x,player.z-drop.z);
    if(d<distance&&canReachEquipment(drop,player,clearSalvagePath)){
      distance=d;nearest={kind:'equipment',source:drop.source,x:drop.x,z:drop.z,label:'Recover equipment · '+equipmentDrops(drop.source).length+' pieces'};
    }
  }
}

function project(point){projection.set(point.x,point.y,point.z).project(camera);return {x:(projection.x*.5+.5)*$('app').clientWidth,y:(-.5*projection.y+.5)*$('app').clientHeight,visible:projection.z<1&&Math.abs(projection.x)<1.15&&Math.abs(projection.y)<1.15};}
function updatePresentation(dt){
  const y=world.heightAt(player.x,player.z)+.07,playing=mode==='playing';
  hero.position.set(player.x,y,player.z);hero.rotation.y=player.facing;hero.visible=true;
  animateCharacter(hero,dt,mode==='menu'?elapsed:simTime,{
    speed:playing?Math.min(1.3,player.speed):0,
    attack:player.attackTime>0?1-player.attackTime/player.attackDuration:0,
    combo:player.combo,heavy:player.heavy,bracing:playing&&player.bracing,perfectBrace:player.perfectBrace/.42,
    dodge:player.dodgeTime>0?Math.sin(player.dodgeTime/DODGE_DURATION*Math.PI):0,hurt:player.hurt*2,dead:player.hp<=0,
  });
  heroShadow.position.set(player.x,y-.02,player.z);
  for(const npc of npcs){
    animateCharacter(npc.actor,dt,elapsed,{speed:0});
    if(mode!=='menu'&&Math.hypot(npc.x-player.x,npc.z-player.z)<4)npc.actor.rotation.y=Math.atan2(player.x-npc.x,player.z-npc.z);else npc.actor.rotation.y=npc.facing;
    if(npc.label){const p=project({x:npc.x,y:world.heightAt(npc.x,npc.z)+2.45,z:npc.z});npc.label.hidden=mode==='menu'||!p.visible||Math.hypot(npc.x-player.x,npc.z-player.z)>6;npc.label.style.left=p.x+'px';npc.label.style.top=p.y+'px';}
  }
  for(const e of enemies){
    e.actor.position.set(e.x,world.heightAt(e.x,e.z)+.06,e.z);e.actor.rotation.y=e.facing;e.actor.visible=e.hp>0||e.deathAge<2.2;
    e.shadow.visible=e.actor.visible;e.shadow.position.set(e.x,world.heightAt(e.x,e.z)+.04,e.z);
    const attacking=e.state==='windup'?.01+e.windupProgress*.32:e.state==='attack'?.36+e.attackProgress*.26:e.state==='recover'?.62+e.recoveryProgress*.38:0;
    const a={speed:e.state==='chase'||e.state==='return'?.65:e.state==='attack'&&e.attackKind==='rush'?1.4:0,attack:attacking,hurt:e.hurt*3,dead:e.hp<=0,
      attackKind:e.attackKind,phase:e.phase,enemyState:e.state,windupProgress:e.windupProgress,recoveryProgress:e.recoveryProgress};
    if(e.kind==='bridleshell')animateBridleshell(e.actor,dt,simTime,a);else animateCharacter(e.actor,dt,simTime,a);
    e.telegraph.visible=(e.state==='windup'||e.state==='attack')&&e.hp>0&&mode!=='menu';
    if(e.telegraph.visible){
      const tx=e.telegraphX??e.x,tz=e.telegraphZ??e.z;
      e.telegraph.position.set(tx,world.heightAt(tx,tz)+.105,tz);e.telegraph.rotation.y=e.telegraphAngle??e.facing;
      updateTelegraph(e.telegraph,{shape:e.attackShape,range:e.attackRange,arc:e.attackArc,width:e.attackWidth,progress:e.windupProgress,active:e.state==='attack'});
    }
    const p=project({x:e.x,y:world.heightAt(e.x,e.z)+(e.kind==='warden'?3.35:e.kind==='bridleshell'?1.5:2.45),z:e.z});
    e.label.hidden=mode==='menu'||!p.visible||e.hp<=0||Math.hypot(e.x-player.x,e.z-player.z)>11||e.state==='idle'&&e.hp===e.maxHp;
    e.label.style.left=p.x+'px';e.label.style.top=p.y+'px';
    e.label.querySelector('.enemy-hp i').style.width=e.hp/e.maxHp*100+'%';
    e.label.querySelector('.enemy-poise i').style.width=(1-e.poise/e.maxPoise)*100+'%';
    const state=e.state==='stagger'?'UNBALANCED':e.exposed?'OPEN':e.state==='windup'?{rush:'RUSH',stroke:'STRIKE',overhead:'OVERHEAD',sweep:'SWEEP',slam:'GROUND STRIKE'}[e.attackKind]||'':e.kind==='bridleshell'?'PLATED':'';
    e.label.querySelector('.enemy-state').textContent=state;e.label.classList.toggle('exposed',e.exposed);e.label.classList.toggle('winding',e.state==='windup');
  }
  for(const [source,visual] of salvageVisuals){
    const point=progress.equipmentGround[source];
    const visible=!!point&&mode!=='menu'&&!(mode==='paused'&&resumeMode==='menu');
    visual.group.visible=visible;
    if(!visible){visual.label.hidden=true;continue;}
    const height=world.heightAt(point.x,point.z);
    visual.group.position.set(point.x,height+.035,point.z);
    visual.locator.position.y=.73+(settings.reducedMotion?0:Math.sin(simTime*2)*.055);
    const p=project({x:point.x,y:height+1.07,z:point.z});
    visual.label.hidden=!p.visible||nearest?.source!==source||!playing;
    visual.label.style.left=p.x+'px';visual.label.style.top=p.y+'px';
  }
  const boss=enemies.find(e=>e.kind==='warden');
  $('boss-panel').hidden=mode==='menu'||boss.hp<=0||Math.hypot(player.x-boss.x,player.z-boss.z)>12;
  $('boss-health').style.width=boss.hp/boss.maxHp*100+'%';$('boss-poise').style.width=(1-boss.poise/boss.maxPoise)*100+'%';
  $('boss-state').textContent=boss.state==='stagger'?'BALANCE BROKEN':boss.exposed?'OPEN TO A COUNTER':boss.state==='windup'?{overhead:'OVERHEAD · STEP ASIDE',sweep:'WIDE SWEEP · BRACE OR RETREAT',slam:'GROUND STRIKE · WATCH THE DELAY'}[boss.attackKind]||'':boss.phase===2?'II · THE BURDEN UNBOUND':'I · BOUND TO THE LOAD';
  const q=objectives(progress);let target=world.interactables.find(t=>t.id===q.target);
  if(q.target==='salvage')target=enemies.find(e=>e.hp>0&&e.kind==='drowned');
  objectiveMarker.visible=markerFoot.visible=!!target&&mode!=='menu';
  if(target){objectiveMarker.position.set(target.x,world.heightAt(target.x,target.z)+2.5+Math.sin(elapsed*2.1)*.07,target.z);objectiveMarker.rotation.y=elapsed*.3;markerFoot.position.set(target.x,world.heightAt(target.x,target.z)+.09,target.z);}
  if(playing){ui.setArea(player.z<-18?'South Cut':player.x>14&&player.z<5&&player.z>-10?'Reedward':player.z<-2?'Gauge Steps':'Low Quay');ui.update(progress,player,nearest);}
  ui.updateFloaters(dt,project);mapTick+=dt;
  if(mapTick>.16){mapTick=0;ui.drawMap(player,enemies,progress);if(ui.modalKind==='map')ui.drawMap(player,enemies,progress,true);}
}
function updateCamera(dt){
  const menu=mode==='menu'||mode==='paused'&&resumeMode==='menu';
  const threat=enemies.filter(e=>e.hp>0&&e.state!=='idle'&&Math.hypot(e.x-player.x,e.z-player.z)<7).sort((a,b)=>Math.hypot(a.x-player.x,a.z-player.z)-Math.hypot(b.x-player.x,b.z-player.z))[0];
  const lead=settings.reducedMotion?0:.13;
  const target=menu?new THREE.Vector3(-3.4,.9,13):new THREE.Vector3(player.x+player.velocityX*lead,world.heightAt(player.x,player.z)+.8,player.z+player.velocityZ*lead);
  if(threat&&!settings.reducedMotion){target.x+=clamp((threat.x-player.x)*.15,-.7,.7);target.z+=clamp((threat.z-player.z)*.15,-.7,.7);}
  cameraTarget.lerp(target,1-Math.exp(-dt*(menu?1.4:8)));
  const portrait=camera.aspect<.85?3.5:0,shortScreen=innerHeight<500&&camera.aspect>1.4;
  const desiredDistance=menu?34:Math.max(15,zoomTarget*(shortScreen?.76:1))+portrait+(threat&&!settings.reducedMotion?1.6:0);
  cameraDistance+=(desiredDistance-cameraDistance)*(1-Math.exp(-dt*3.5));
  const angle=menu?-.62+(settings.reducedMotion?0:Math.sin(elapsed*.055)*.045):cameraAngle;
  const elevation=.73,horizontal=Math.cos(elevation)*cameraDistance;
  camera.position.set(cameraTarget.x+Math.sin(angle)*horizontal,cameraTarget.y+Math.sin(elevation)*cameraDistance,cameraTarget.z+Math.cos(angle)*horizontal);
  shake=Math.max(0,shake-dt*.9);cameraImpulse.multiplyScalar(Math.exp(-dt*17));
  if(!settings.reducedMotion){camera.position.add(cameraImpulse);if(shake){camera.position.x+=Math.sin(elapsed*92)*shake*.35;camera.position.y+=Math.cos(elapsed*83)*shake*.25;}}
  camera.lookAt(cameraTarget);
  const bearings=['N','NW','W','SW','S','SE','E','NE'],heading=((Math.round(angle/(Math.PI/4))%8)+8)%8,labels=document.querySelectorAll('.compass span');
  labels[0].textContent=bearings[(heading+2)%8];labels[1].textContent=bearings[heading];labels[2].textContent=bearings[(heading+6)%8];
  if(!menu){
    raycaster.set(camera.position,new THREE.Vector3(player.x,yAtPlayer()+1.2,player.z).sub(camera.position).normalize());
    const hits=raycaster.intersectObjects(world.occluders,false),occluded=new Set(hits.filter(h=>h.distance<cameraDistance-1).map(h=>h.object));
    for(const h of world.occluders){const opacity=occluded.has(h)?.26:1;h.material.opacity+=(opacity-h.material.opacity)*(1-Math.exp(-dt*9));h.material.depthWrite=h.material.opacity>.96;}
  }else for(const h of world.occluders){h.material.opacity=1;h.material.depthWrite=true;}
}
function yAtPlayer(){return world.heightAt(player.x,player.z);}

// Inputs stay in DOM coordinates; the fixed simulation owns all gameplay outcomes.
const gameKeys=new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowLeft','ArrowDown','ArrowRight','Space','KeyQ','KeyR','KeyE','KeyF','KeyJ','KeyK','KeyZ','KeyC','Tab','Escape','KeyM','KeyH','ShiftLeft']);
addEventListener('keydown',event=>{
  if(event.code==='Tab'&&(mode==='paused'||mode==='dialogue')){const parent=mode==='dialogue'?$('dialogue'):$('modal'),focusables=[...parent.querySelectorAll('button,input,select,[tabindex="0"]')].filter(e=>!e.disabled&&!e.hidden);const index=focusables.indexOf(document.activeElement);event.preventDefault();focusables[(index+(event.shiftKey?-1:1)+focusables.length)%focusables.length]?.focus();return;}
  if(event.code==='Escape'){event.preventDefault();if(mode==='dialogue')closeDialogue();else if(mode==='paused')closePanel();else if(mode==='playing')openPanel('pause');return;}
  if(mode==='dialogue'){if(event.code==='KeyE'||event.code==='Enter'||event.code==='Space'){event.preventDefault();closeDialogue();}return;}
  if(mode!=='playing')return;if(gameKeys.has(event.code))event.preventDefault();input.keys.add(event.code);if(event.repeat)return;
  if(event.code==='KeyE')doInteract();if(event.code==='Space'||event.code==='KeyK')dodge();if(event.code==='KeyJ')attack();if(event.code==='KeyR')release();if(event.code==='KeyF')heal();if(event.code==='Tab')openPanel('journal');if(event.code==='KeyM')openPanel('map');if(event.code==='KeyH')openPanel('controls');
});
addEventListener('keyup',event=>input.keys.delete(event.code));
$('world-canvas').addEventListener('pointermove',event=>{const r=$('world-canvas').getBoundingClientRect();input.mouse.set((event.clientX-r.left)/r.width*2-1,-((event.clientY-r.top)/r.height)*2+1);input.aim=event.pointerType!=='touch';});
$('world-canvas').addEventListener('pointerdown',event=>{if(mode!=='playing')return;event.preventDefault();$('world-canvas').focus();if(event.button===0){input.pointerHeld=true;input.attackPointer=event.pointerId;attack();}if(event.button===2){input.braceHeld=true;input.bracePointer=event.pointerId;}});
addEventListener('pointerup',event=>{if(event.pointerId===input.attackPointer&&(event.pointerType!=='mouse'||!(event.buttons&1))){input.pointerHeld=false;input.attackPointer=null;}if(event.pointerId===input.bracePointer&&(event.pointerType!=='mouse'||!(event.buttons&2))){input.braceHeld=false;input.bracePointer=null;}});addEventListener('pointercancel',resetInput);$('world-canvas').addEventListener('contextmenu',e=>e.preventDefault());
$('world-canvas').addEventListener('wheel',event=>{if(mode!=='playing')return;event.preventDefault();zoomTarget=clamp(zoomTarget+event.deltaY*.012,15,40);},{passive:false});
for(const [id,action] of [['attack-button',attack],['release-button',release],['dodge-button',dodge],['heal-button',heal]]){ $(id).addEventListener('pointerdown',event=>{event.preventDefault();if(id==='attack-button'){input.pointerHeld=true;input.attackPointer=event.pointerId;}action();}); $(id).addEventListener('click',event=>{if(event.detail===0)action();}); }
$('brace-button').addEventListener('pointerdown',event=>{event.preventDefault();input.braceHeld=true;input.bracePointer=event.pointerId;});
let joystickPointer=null;
$('joystick').addEventListener('pointerdown',event=>{if(mode!=='playing')return;joystickPointer=event.pointerId;$('joystick').setPointerCapture(event.pointerId);moveJoystick(event);});
$('joystick').addEventListener('pointermove',event=>{if(event.pointerId===joystickPointer)moveJoystick(event);});
function moveJoystick(event){event.preventDefault();const b=$('joystick').getBoundingClientRect();let x=(event.clientX-(b.left+b.width/2))/38,y=(event.clientY-(b.top+b.height/2))/38;const d=Math.hypot(x,y);if(d>1){x/=d;y/=d;}input.touchX=x;input.touchY=y;$('joystick-knob').style.transform=`translate(${x*31}px,${y*31}px)`;}
for(const type of ['pointerup','pointercancel','lostpointercapture'])$('joystick').addEventListener(type,()=>{joystickPointer=null;input.touchX=input.touchY=0;$('joystick-knob').style.transform='';});
addEventListener('blur',()=>{resetInput();if(mode==='playing')openPanel('pause');});
document.addEventListener('visibilitychange',()=>{if(document.hidden){save();resetInput();if(mode==='playing')openPanel('pause');audio.setEnabled(false);}else audio.setEnabled(settings.audio);});
addEventListener('pagehide',()=>{if(progress.started)save();});
$('world-canvas').addEventListener('webglcontextlost',event=>{event.preventDefault();contextLost=true;if(mode==='playing')openPanel('pause');ui.toast('The graphics context paused. Waiting for the browser to restore it.');});
$('world-canvas').addEventListener('webglcontextrestored',()=>{contextLost=false;quality();ui.toast('The scene is restored. Your journey is ready.');});

function frame(now){
  const dt=Math.min(.08,(now-lastFrame)/1000);lastFrame=now;elapsed+=dt;
  const frozen=hitstop>0;hitstop=Math.max(0,hitstop-dt);
  if(mode==='playing'&&!frozen){
    accumulator+=dt;let steps=0;
    while(accumulator>=1/60&&steps++<5){updateSimulation(1/60);accumulator-=1/60;if(hitstop>0){accumulator=0;break;}}
  }else accumulator=0;
  const motionDt=frozen||mode==='paused'||mode==='dialogue'?0:dt;
  world.update(motionDt,settings.reducedMotion?0:elapsed);effects.update(motionDt);updateCamera(dt);updatePresentation(motionDt);
  if(!contextLost)renderer.render(scene,camera);requestAnimationFrame(frame);
}
// Optional read-only diagnostics for maintainers; no test-only gameplay shortcuts.
if(new URLSearchParams(location.search).has('debug'))window.__alasia={snapshot:()=>({
  mode,player:{x:player.x,z:player.z,hp:player.hp,stamina:player.stamina,load:player.load,facing:player.facing,bracing:player.bracing,braceAge:player.braceAge,attackTime:player.attackTime,dodgeTime:player.dodgeTime,counter:player.counter,combo:player.combo},
  progress:loadProgress(progress),salvage:pendingEquipment(progress),interaction:nearest?{kind:nearest.kind,id:nearest.id??nearest.source}:null,combat:{...combatStats},camera:{angle:cameraAngle,distance:cameraDistance},
  enemies:enemies.map(e=>({id:e.id,kind:e.kind,x:e.x,z:e.z,hp:e.hp,state:e.state,facing:e.facing,phase:e.phase,poise:e.poise,exposed:e.exposed,attackKind:e.attackKind,windupProgress:e.windupProgress,windupDuration:e.windupDuration,attackRange:e.attackRange,attackShape:e.attackShape,attackArc:e.attackArc,attackWidth:e.attackWidth,telegraphX:e.telegraphX,telegraphZ:e.telegraphZ,telegraphAngle:e.telegraphAngle})),
  render:{calls:renderer.info.render.calls,triangles:renderer.info.render.triangles},world:world.artStats,
})};
updateCamera(1);updatePresentation(0);renderer.render(scene,camera);ui.ready(!!saved);requestAnimationFrame(frame);
