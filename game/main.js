import * as THREE from './vendor/three.module.js';
import { createWorld } from './world.js';
import { createCharacter, animateCharacter } from './characters.js';
import { createBridleshell, animateBridleshell } from './bridleshell.js';
import { createProgress, loadProgress, serializeProgress, objectives, interact, recordDefeat, resolveMovement, createEnemy, advanceEnemy, attackHits, damageForAttack } from './systems.js';
import { GameUI } from './ui.js';
import { ShoreEffects, createTelegraph } from './effects.js';
import { ShoreAudio } from './audio.js';

const $=id=>document.getElementById(id), clamp=(n,a,b)=>Math.min(b,Math.max(a,n)), SAVE_KEY='alasia.marlbank.v1', LEGACY_SAVE_KEY='alasia.orren.v1', SETTINGS_KEY='alasia.settings.v1';
const defaults={quality:matchMedia('(pointer:coarse)').matches?'balanced':'high',audio:true,reducedMotion:matchMedia('(prefers-reduced-motion: reduce)').matches,largeUI:false};
let settings={...defaults},saved=null,storageAvailable=true;
try { const v=JSON.parse(localStorage.getItem(SETTINGS_KEY)||'{}')||{};for(const k of ['audio','reducedMotion','largeUI'])if(typeof v[k]==='boolean')settings[k]=v[k];if(['high','balanced'].includes(v.quality))settings.quality=v.quality; }catch { /* Invalid settings never invalidate a journey. */ }
try { saved=loadProgress(localStorage.getItem(SAVE_KEY) ?? localStorage.getItem(LEGACY_SAVE_KEY)); }catch {storageAvailable=false;}

const renderer=new THREE.WebGLRenderer({canvas:$('world-canvas'),antialias:true,alpha:false,powerPreference:'high-performance'});
renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.15;
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
const scene=new THREE.Scene();scene.background=new THREE.Color('#a8b4aa');scene.fog=new THREE.Fog('#a8b4aa',47,120);
const camera=new THREE.PerspectiveCamera(39,innerWidth/innerHeight,.2,240);
const hemi=new THREE.HemisphereLight(0xd6e1df,0x727a59,1.9);scene.add(hemi);
const sunlight=new THREE.DirectionalLight(0xfff0d1,2.7);sunlight.position.set(-24,43,21);sunlight.target.position.set(0,0,-6);scene.add(sunlight,sunlight.target);
sunlight.castShadow=true;sunlight.shadow.camera.left=-40;sunlight.shadow.camera.right=40;sunlight.shadow.camera.top=42;sunlight.shadow.camera.bottom=-42;sunlight.shadow.camera.near=1;sunlight.shadow.camera.far=110;sunlight.shadow.bias=-.00018;sunlight.shadow.normalBias=.025;sunlight.shadow.radius=2;
const fillLight=new THREE.DirectionalLight(0xb6c5d0,.45);fillLight.position.set(20,15,-20);scene.add(fillLight);
const world=createWorld(scene,{quality:settings.quality});
const effects=new ShoreEffects(scene),audio=new ShoreAudio(settings.audio);
let progress=createProgress(),mode='menu',resumeMode='menu',elapsed=0,simTime=0,accumulator=0,lastFrame=performance.now(),mapTick=0,saveTick=0,shake=0,contextLost=false;
let nearest=null,dialogueWasComplete=false,firstMove=false,firstCombat=false,queuedAttack=false,hasJourney=false;
const input={keys:new Set(),pointerHeld:false,braceHeld:false,touchX:0,touchY:0,aim:false,mouse:new THREE.Vector2(),attackPointer:null,bracePointer:null};
const player={x:0,z:14,hp:100,stamina:100,load:0,facing:Math.PI,speed:0,attackTime:0,attackDuration:.52,attackHit:false,combo:0,lastAttack:-3,dodgeTime:0,dodgeX:0,dodgeZ:-1,hurt:0,invulnerable:0,bracing:false,stepClock:0,heavy:false};
const hero=createCharacter('player');scene.add(hero);const heroShadow=effects.shadow(1.7);
let cameraAngle=.58,cameraDistance=28,zoomTarget=28;const cameraTarget=new THREE.Vector3(-3,0,10),raycaster=new THREE.Raycaster(),groundPlane=new THREE.Plane(new THREE.Vector3(0,1,0),0),aimPoint=new THREE.Vector3(),projection=new THREE.Vector3();
const ui=new GameUI(world,handleAction,changeSetting);
const npcs=[];
for(const [kind,x,z,facing,role] of [['siv',2,12,2.5,'Shore crew'],['ada',-3,12,.6,'From Sere'],['worker',-13.3,13.4,1.5,''],['worker',6.3,14.3,-1.2,''],['worker',-9.7,20.3,Math.PI,'']]){
  const actor=createCharacter(kind,{variant:npcs.length%3});actor.position.set(x,world.heightAt(x,z)+.07,z);actor.rotation.y=facing;scene.add(actor);const shadow=effects.shadow(1.3);shadow.position.set(x,world.heightAt(x,z)+.04,z);const label=kind==='worker'?null:ui.createLabel(kind==='siv'?'Siv':'Ada Sen',role);npcs.push({kind,x,z,actor,shadow,label,facing});
}
const enemies=world.enemySpawns.map((spawn,i)=>{
  const kind=i<2?'bridleshell':spawn.kind,enemy=createEnemy(kind,spawn.x,spawn.z,`marlbank-${i}`);enemy.visualKind=kind;enemy.actor=kind==='bridleshell'?createBridleshell({variant:i}):createCharacter(kind,{variant:i%3});enemy.actor.position.set(enemy.x,world.heightAt(enemy.x,enemy.z)+.06,enemy.z);scene.add(enemy.actor);enemy.shadow=effects.shadow(kind==='warden'?2.5:kind==='bridleshell'?2.2:1.6);enemy.telegraph=createTelegraph(scene,kind==='warden'?3.15:1.8,kind==='warden'?Math.PI*2:1.65);enemy.label=ui.createLabel('', '',true);enemy.hurt=0;enemy.deathAge=0;enemy.animAttack=0;enemy.radius=kind==='bridleshell'?.62:enemy.radius;return enemy;
});
for(const house of world.occluders){house.material=house.material.clone();house.material.transparent=true;house.userData.opacity=1;}
const objectiveMarker=new THREE.Mesh(new THREE.OctahedronGeometry(.13),new THREE.MeshBasicMaterial({color:0xe4e3cb,transparent:true,opacity:.85}));scene.add(objectiveMarker);
const markerFoot=new THREE.Mesh(new THREE.RingGeometry(.30,.34,32),new THREE.MeshBasicMaterial({color:0xd2d7b9,transparent:true,opacity:.55,side:THREE.DoubleSide,depthWrite:false}));markerFoot.rotation.x=-Math.PI/2;scene.add(markerFoot);

function resize(){const w=$('app').clientWidth,h=$('app').clientHeight;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();}
function quality(){renderer.setPixelRatio(Math.min(devicePixelRatio,settings.quality==='high'?1.8:1.15));const s=settings.quality==='high'?2048:1024;sunlight.shadow.mapSize.set(s,s);if(sunlight.shadow.map){sunlight.shadow.map.dispose();sunlight.shadow.map=null;}sunlight.shadow.needsUpdate=true;resize();document.body.classList.toggle('large-ui',settings.largeUI);}
quality();ui.audio(settings.audio);addEventListener('resize',resize);

function save(show=false){if(!hasJourney)return;progress.health=player.hp;try{localStorage.setItem(SAVE_KEY,serializeProgress(progress));saved=loadProgress(progress);storageAvailable=true;if(show)ui.toast('Your place on the shore is saved.','JOURNEY SAVED');}catch{if(storageAvailable){ui.toast('This device cannot keep a save. You can still finish this visit.','SAVE UNAVAILABLE');storageAvailable=false;}}}
function resetInput(){input.keys.clear();input.pointerHeld=false;input.braceHeld=false;input.attackPointer=input.bracePointer=null;input.touchX=input.touchY=0;queuedAttack=false;$('joystick-knob').style.transform='';}
function resetActors(){for(const e of enemies){const old=createEnemy(e.kind,e.homeX,e.homeZ,e.id);for(const k of ['x','z','hp','maxHp','state','timer','facing','windupProgress'])e[k]=old[k];if(progress.enemiesDefeated.includes(e.id)){e.hp=0;e.state='dead';e.deathAge=3;}else e.deathAge=0;e.hurt=0;e.animAttack=0;e.actor.visible=e.hp>0;e.shadow.visible=e.hp>0;e.telegraph.visible=false;}}
function begin(continuing=false){
  hasJourney=true;
  progress=continuing&&saved?loadProgress(saved):createProgress();
  const p=progress.checkpoint||world.spawn;player.x=world.isWalkable(p.x,p.z)?p.x:world.spawn.x;player.z=world.isWalkable(p.x,p.z)?p.z:world.spawn.z;player.hp=progress.health>0?progress.health:100;player.stamina=100;player.load=0;player.attackTime=0;player.dodgeTime=0;player.hurt=0;player.facing=Math.PI;player.invulnerable=1;
  resetActors();world.setMechanismState('gauge',progress.gaugeRead);world.setMechanismState('sluice',progress.sluiceRepaired);world.setMechanismState('ferry',progress.completed);
  mode='playing';resumeMode='playing';ui.closeModal();ui.closeDialogue();ui.mode('playing');resetInput();cameraAngle=.58;zoomTarget=28;cameraTarget.set(player.x,0,player.z);audio.start();audio.play('bell');ui.announce('Low Quay');$('world-canvas').focus();save();
  if(!continuing){ui.toast('W A S D to move. Speak with Siv at the landing.','YOUR FIRST LANDFALL');firstMove=false;firstCombat=false;}
}
function openPanel(kind){if(mode!=='paused'){resumeMode=mode;}resetInput();mode='paused';ui.mode(resumeMode==='menu'?'menu':'paused');ui.showModal(kind,{progress,settings});if(kind==='map')ui.drawMap(player,enemies,progress,true);audio.play('ui');}
function closePanel(){ui.closeModal();if(resumeMode==='dead'){mode='dead';openPanel('death');return;}mode=resumeMode==='menu'?'menu':'playing';ui.mode(mode==='menu'?'menu':'playing');resetInput();if(mode==='playing')$('world-canvas').focus();}
function handleAction(action){
  if(action==='new'){if(saved&&saved.started)openPanel('new-confirm');else begin(false);}
  else if(action==='new-confirmed')begin(false);
  else if(action==='continue')begin(true);
  else if(['settings','controls','credits','journal','map','pause'].includes(action))openPanel(action);
  else if(action==='close')closePanel();
  else if(action==='resume'){if(resumeMode==='dead'){respawn();return;}ui.closeModal();mode='playing';resumeMode='playing';ui.mode('playing');resetInput();$('world-canvas').focus();}
  else if(action==='menu'){save();ui.closeModal();ui.closeDialogue();mode='menu';resumeMode='menu';ui.mode('menu');$('continue-button').hidden=false;resetInput();}
  else if(action==='dialogue-close')closeDialogue();
  else if(action==='interact')doInteract();
  else if(action==='audio')changeSetting('audio',!settings.audio);
  else if(action==='reset-camera'){cameraAngle=.58;zoomTarget=28;ui.toast('Camera returned to the shore view.');}
  else if(action==='respawn')respawn();
  else if(action==='fullscreen'){try{const promise=document.fullscreenElement?document.exitFullscreen?.():$('app').requestFullscreen?.();if(promise)promise.catch(()=>ui.toast('Fullscreen is unavailable in this window. Open the game page directly.'));else ui.toast('Fullscreen is unavailable in this window.');}catch{ui.toast('Fullscreen is unavailable in this window.');}}
}
function changeSetting(key,value){settings[key]=value;if(key==='quality'||key==='largeUI')quality();if(key==='audio'){audio.start();audio.setEnabled(value);ui.audio(value);}try{localStorage.setItem(SETTINGS_KEY,JSON.stringify(settings));}catch{} }

function doInteract(){
  if(mode!=='playing'||!nearest)return;
  const danger=enemies.some(e=>e.hp>0&&Math.hypot(e.x-player.x,e.z-player.z)<4.5);
  if(danger&&nearest.kind==='npc'){ui.toast('Make room at the landing before you stop to talk.');return;}
  dialogueWasComplete=progress.completed;const result=interact(nearest.id,progress,{dangerNearby:danger,x:player.x,z:player.z});player.hp=progress.health;resetInput();mode='dialogue';ui.mode('dialogue');ui.showDialogue(result);audio.play('ui');
  if(result.changed){world.setMechanismState('gauge',progress.gaugeRead);world.setMechanismState('sluice',progress.sluiceRepaired);world.setMechanismState('ferry',progress.completed);save();if(result.toast)ui.toast(result.toast);if(nearest.id==='sluice'&&progress.sluiceRepaired){audio.play('bell');effects.ring(0,.9,-27,{radius:5,duration:1.2});}}
}
function closeDialogue(){if(mode!=='dialogue')return;ui.closeDialogue();mode='playing';ui.mode('playing');resetInput();$('world-canvas').focus();if(progress.completed&&!dialogueWasComplete){audio.play('bell');openPanel('complete');}}

function aimAtEnemy(){let best=null,dist=4.5;for(const e of enemies){if(e.hp<=0)continue;const d=Math.hypot(e.x-player.x,e.z-player.z);if(d<dist){dist=d;best=e;}}if(best)player.facing=Math.atan2(best.x-player.x,best.z-player.z);else if(input.aim){groundPlane.constant=-world.heightAt(player.x,player.z);raycaster.setFromCamera(input.mouse,camera);if(raycaster.ray.intersectPlane(groundPlane,aimPoint))player.facing=Math.atan2(aimPoint.x-player.x,aimPoint.z-player.z);}}
function attack(){if(mode!=='playing'||player.hp<=0||player.dodgeTime>0)return;if(player.attackTime>0){queuedAttack=true;return;}if(player.stamina<7)return;aimAtEnemy();player.heavy=false;player.attackDuration=.52;player.attackTime=.52;player.attackHit=false;player.combo=simTime-player.lastAttack>1.1?0:(player.combo+1)%3;player.lastAttack=simTime;player.stamina-=7;player.bracing=false;audio.play('swing');}
function release(){if(mode!=='playing'||player.attackTime>0||player.dodgeTime>0)return;if(player.load<40){ui.toast('Build 40 load with strikes or a braced impact.','RELEASE THE LOAD');return;}player.load-=40;player.heavy=true;player.attackDuration=.72;player.attackTime=.72;player.attackHit=false;player.bracing=false;audio.play('release');}
function dodge(){if(mode!=='playing'||player.dodgeTime>0||player.stamina<22)return;const v=moveDirection();player.dodgeX=v.x||v.z?v.x:Math.sin(player.facing);player.dodgeZ=v.x||v.z?v.z:Math.cos(player.facing);player.dodgeTime=.38;player.invulnerable=.37;player.stamina-=22;player.attackTime=0;queuedAttack=false;audio.play('dodge');effects.burst(player.x,world.heightAt(player.x,player.z)+.12,player.z,'#b1b29a',9,.4);}
function heal(){if(mode!=='playing'||player.hp<=0)return;if(progress.flasks<=0){ui.toast('Rest by the ferry to replenish your dressings.');return;}if(player.hp>=100){ui.toast('You are already at full vitality.');return;}progress.flasks--;player.hp=Math.min(100,player.hp+45);progress.health=player.hp;audio.play('heal');effects.burst(player.x,world.heightAt(player.x,player.z)+1.1,player.z,'#c7d1b0',20,.5);ui.float('+45',{x:player.x,y:world.heightAt(player.x,player.z)+2,z:player.z},'heal');save();}
function hitEnemy(e,damage){
  if(e.hp<=0)return;e.hp=Math.max(0,e.hp-damage);e.hurt=.3;effects.burst(e.x,world.heightAt(e.x,e.z)+.9,e.z,e.kind==='bridleshell'?'#b2b59f':'#c8c5b5',player.heavy?22:13,player.heavy?1.5:.8);ui.float(String(damage),{x:e.x,y:world.heightAt(e.x,e.z)+(e.kind==='bridleshell'?1.2:2),z:e.z});audio.play('hit');if(!settings.reducedMotion)shake=player.heavy?.14:.055;
  if(!player.heavy)player.load=Math.min(100,player.load+11);
  if(e.hp<=0){e.state='dead';e.deathAge=0;e.telegraph.visible=false;const before=progress.fittings;recordDefeat(progress,e.id,{boss:e.kind==='warden',fitting:e.kind==='drowned'});if(progress.fittings>before){ui.toast(`Sound iron recovered · ${progress.fittings} / 3`,'IN YOUR SATCHEL');audio.play('collect');}if(e.kind==='warden'){ui.toast('The keeper is free. Seat the collars at the handwheel.','THE HELD LOAD IS BROKEN');audio.play('bell');}save();}
  else if(player.heavy||player.combo===2){e.state='stagger';e.timer=player.heavy?.9:.3;e.windupProgress=0;e.telegraph.visible=false;}
}
function hurtPlayer(event){if(player.hp<=0||player.invulnerable>0||player.dodgeTime>0)return;const angle=Math.atan2(event.x-player.x,event.z-player.z),diff=Math.abs(Math.atan2(Math.sin(angle-player.facing),Math.cos(angle-player.facing)));
  if(player.bracing&&diff<1.65&&player.stamina>=8){player.stamina-=8;player.load=Math.min(100,player.load+28);audio.play('brace');effects.burst(player.x,world.heightAt(player.x,player.z)+1,player.z,'#d8dac6',20,.8);ui.float('BRACED',{x:player.x,y:world.heightAt(player.x,player.z)+2.2,z:player.z},'message');player.invulnerable=.12;return;}
  player.hp=Math.max(0,player.hp-event.damage);progress.health=player.hp;player.hurt=.35;player.invulnerable=.35;ui.flash();audio.play('hurt');ui.float(`−${event.damage}`,{x:player.x,y:world.heightAt(player.x,player.z)+2.2,z:player.z},'enemy-hit');if(!settings.reducedMotion)shake=.14;
  if(player.hp<=0){progress.deaths++;mode='dead';resetInput();save();setTimeout(()=>{if(mode==='dead')openPanel('death');},650);}
}
function respawn(){player.x=progress.checkpoint.x;player.z=progress.checkpoint.z;player.hp=100;player.stamina=100;player.load=0;player.attackTime=0;player.dodgeTime=0;player.invulnerable=2;progress.health=100;progress.flasks=3;resetActors();cameraTarget.set(player.x,0,player.z);ui.closeModal();mode='playing';resumeMode='playing';ui.mode('playing');resetInput();save();ui.toast('Your observations and completed work are kept.','BACK ABOVE THE WATERLINE');$('world-canvas').focus();}

function moveDirection(){let dx=(input.keys.has('KeyD')||input.keys.has('ArrowRight')?1:0)-(input.keys.has('KeyA')||input.keys.has('ArrowLeft')?1:0)+input.touchX;let dy=(input.keys.has('KeyS')||input.keys.has('ArrowDown')?1:0)-(input.keys.has('KeyW')||input.keys.has('ArrowUp')?1:0)+input.touchY;const l=Math.hypot(dx,dy);if(l>1){dx/=l;dy/=l;}return {x:Math.cos(cameraAngle)*dx+Math.sin(cameraAngle)*dy,z:-Math.sin(cameraAngle)*dx+Math.cos(cameraAngle)*dy};}
function updateSimulation(dt){
  if(mode!=='playing')return;simTime+=dt;progress.playSeconds+=dt;player.invulnerable=Math.max(0,player.invulnerable-dt);player.hurt=Math.max(0,player.hurt-dt);
  player.bracing=(input.keys.has('KeyQ')||input.braceHeld)&&player.dodgeTime<=0&&player.attackTime<=0&&player.stamina>4;
  if(input.keys.has('KeyZ'))cameraAngle+=dt*1.1;if(input.keys.has('KeyC'))cameraAngle-=dt*1.1;
  const v=moveDirection();const moving=Math.hypot(v.x,v.z)>.05;
  if(moving&&!firstMove){firstMove=true;}
  let dx=0,dz=0;player.speed=0;
  if(player.dodgeTime>0){player.dodgeTime=Math.max(0,player.dodgeTime-dt);dx=player.dodgeX*11*dt;dz=player.dodgeZ*11*dt;player.facing=Math.atan2(player.dodgeX,player.dodgeZ);}
  else if(moving){const pace=player.bracing?1.55:player.attackTime>0?1.6:input.keys.has('ShiftLeft')?5.4:4.15;dx=v.x*pace*dt;dz=v.z*pace*dt;player.speed=pace/4.15;if(!player.bracing&&player.attackTime<=0)player.facing=Math.atan2(v.x,v.z);}
  if(player.bracing)aimAtEnemy();
  const pos=resolveMovement(player,{x:dx,z:dz},world.colliders,world.isWalkable,.34);player.x=pos.x;player.z=pos.z;
  if(moving&&player.dodgeTime<=0){player.stepClock+=dt;if(player.stepClock>.31){player.stepClock=0;audio.play('step');}}
  player.stamina=Math.min(100,player.stamina+dt*(player.bracing?4:player.attackTime>0?7:21));
  if(player.attackTime>0){player.attackTime=Math.max(0,player.attackTime-dt);const attackProgress=1-player.attackTime/player.attackDuration;
    if(attackProgress>.36&&!player.attackHit){player.attackHit=true;const y=world.heightAt(player.x,player.z);effects.ring(player.x,y+.05,player.z,{radius:player.heavy?4.4:2.1,arc:player.heavy?Math.PI*2:2.0,angle:player.facing,duration:player.heavy?.6:.22,expand:player.heavy,width:player.heavy?.08:.05});
      if(player.heavy)effects.burst(player.x,y+.1,player.z,'#bfc3ad',45,1.3);
      const atk={x:player.x,z:player.z,angle:player.facing,range:player.heavy?4.4:2.15,arc:player.heavy?Math.PI*2:2.1};for(const e of enemies)if(e.hp>0&&attackHits(atk,e,e.radius))hitEnemy(e,damageForAttack(player.heavy?'release':'light',player.combo));
    }
    if(player.attackTime===0&&(queuedAttack||input.pointerHeld||input.keys.has('KeyJ'))){queuedAttack=false;attack();}
  }else if(input.pointerHeld||input.keys.has('KeyJ'))attack();
  for(const e of enemies){
    e.hurt=Math.max(0,e.hurt-dt);if(e.hp<=0){e.deathAge+=dt;continue;}
    const old={x:e.x,z:e.z},events=advanceEnemy(e,player,dt);const p=resolveMovement(old,{x:e.x-old.x,z:e.z-old.z},world.colliders,world.isWalkable,e.radius);e.x=p.x;e.z=p.z;
    for(const event of events){if(event.type==='aggro'&&!firstCombat){firstCombat=true;ui.toast('Watch the rust arc. Space to dodge; hold Q to catch the blow.','A WEIGHT COMMITS');}if(event.type==='strike'){e.animAttack=.42;if(attackHits(event,player))hurtPlayer(event);if(e.kind==='warden'){effects.ring(e.x,world.heightAt(e.x,e.z),e.z,{radius:3.15,color:0xbd8b73,duration:.4});effects.burst(e.x,world.heightAt(e.x,e.z)+.1,e.z,'#a6aa93',25,1.1);audio.play('release');}else audio.play('swing');}}
    // Soft body separation prevents packs from occupying one unreadable silhouette.
    for(const other of enemies){if(other===e||other.hp<=0)continue;const ex=e.x-other.x,ez=e.z-other.z,d=Math.hypot(ex,ez),min=e.radius+other.radius+.12;if(d>0.01&&d<min){const push=resolveMovement(e,{x:ex/d*(min-d)*.12,z:ez/d*(min-d)*.12},world.colliders,world.isWalkable,e.radius);e.x=push.x;e.z=push.z;}}
  }
  nearest=null;let nd=2.55;for(const target of world.interactables){const d=Math.hypot(player.x-target.x,player.z-target.z);if(d<nd){nd=d;nearest={...target,label:target.kind==='npc'?`Speak with ${target.label}`:target.id==='ferry'?'Rest at the ferry bench':target.id==='supply'?'Search the work stores':target.id==='sluice'?'Inspect the return mechanism':target.label};}}
  saveTick+=dt;if(saveTick>12){saveTick=0;save();}
}

function project(point){projection.set(point.x,point.y,point.z).project(camera);return {x:(projection.x*.5+.5)*$('app').clientWidth,y:(-.5*projection.y+.5)*$('app').clientHeight,visible:projection.z<1&&Math.abs(projection.x)<1.15&&Math.abs(projection.y)<1.15};}
function updatePresentation(dt){
  const y=world.heightAt(player.x,player.z)+.07;hero.position.set(player.x,y,player.z);hero.rotation.y=player.facing;hero.visible=true;animateCharacter(hero,dt,elapsed,{speed:mode==='playing'?Math.min(1,player.speed):0,attack:player.attackTime>0?1-player.attackTime/player.attackDuration:0,dodge:player.dodgeTime>0?Math.sin(player.dodgeTime/.38*Math.PI):0,hurt:player.hurt*2,dead:player.hp<=0});
  if(player.bracing&&mode==='playing'){hero.userData.rig.armL.rotation.x=-1.1;hero.userData.rig.forearmL.rotation.x=-.9;hero.userData.rig.body.rotation.x=.17;}
  heroShadow.position.set(player.x,y-.02,player.z);
  for(const npc of npcs){animateCharacter(npc.actor,dt,elapsed,{speed:0});if(mode!=='menu'&&Math.hypot(npc.x-player.x,npc.z-player.z)<4)npc.actor.rotation.y=Math.atan2(player.x-npc.x,player.z-npc.z);else npc.actor.rotation.y=npc.facing;if(npc.label){const p=project({x:npc.x,y:world.heightAt(npc.x,npc.z)+2.45,z:npc.z}),visible=p.visible&&Math.hypot(npc.x-player.x,npc.z-player.z)<6; npc.label.hidden=!visible;npc.label.style.left=p.x+'px';npc.label.style.top=p.y+'px';}}
  for(const e of enemies){
    e.actor.position.set(e.x,world.heightAt(e.x,e.z)+.06,e.z);e.actor.rotation.y=e.facing;e.actor.visible=e.hp>0||e.deathAge<2.2;e.shadow.visible=e.actor.visible;e.shadow.position.set(e.x,world.heightAt(e.x,e.z)+.04,e.z);
    e.animAttack=Math.max(0,e.animAttack-dt);const attacking=e.state==='windup'?.01+e.windupProgress*.32:e.animAttack>0?.35+(1-e.animAttack/.42)*.65:0;const a={speed:e.state==='chase'||e.state==='return'?.65:0,attack:attacking,hurt:e.hurt*3,dead:e.hp<=0};if(e.kind==='bridleshell')animateBridleshell(e.actor,dt,elapsed,a);else animateCharacter(e.actor,dt,elapsed,a);
    e.telegraph.visible=e.state==='windup'&&e.hp>0&&mode!=='menu';e.telegraph.position.set(e.x,world.heightAt(e.x,e.z)+.10,e.z);e.telegraph.rotation.y=e.facing;e.telegraph.userData.fill.material.opacity=.08+e.windupProgress*.22;e.telegraph.userData.rim.material.opacity=.4+e.windupProgress*.6;
    const p=project({x:e.x,y:world.heightAt(e.x,e.z)+(e.kind==='warden'?3.2:e.kind==='bridleshell'?1.35:2.3),z:e.z});e.label.hidden=!p.visible||e.hp<=0||Math.hypot(e.x-player.x,e.z-player.z)>12||e.hp===e.maxHp;e.label.style.left=p.x+'px';e.label.style.top=p.y+'px';e.label.querySelector('i').style.width=e.hp/e.maxHp*100+'%';
  }
  const boss=enemies.find(e=>e.kind==='warden');$('boss-panel').hidden=mode==='menu'||boss.hp<=0||Math.hypot(player.x-boss.x,player.z-boss.z)>13;$('boss-health').style.width=boss.hp/boss.maxHp*100+'%';
  const q=objectives(progress);let target=world.interactables.find(t=>t.id===q.target);if(q.target==='salvage')target=enemies.find(e=>e.hp>0&&e.kind==='drowned');objectiveMarker.visible=markerFoot.visible=!!target&&mode!=='menu';if(target){objectiveMarker.position.set(target.x,world.heightAt(target.x,target.z)+2.5+Math.sin(elapsed*2.1)*.07,target.z);objectiveMarker.rotation.y=elapsed*.3;markerFoot.position.set(target.x,world.heightAt(target.x,target.z)+.09,target.z);}
  if(mode==='playing'){ui.setArea(player.z<-18?'South Cut':player.x>14&&player.z<5&&player.z>-10?'Reedward':player.z<-2?'Gauge Steps':'Low Quay');ui.update(progress,player,nearest);}
  ui.updateFloaters(dt,project);mapTick+=dt;if(mapTick>.16){mapTick=0;ui.drawMap(player,enemies,progress);if(ui.modalKind==='map')ui.drawMap(player,enemies,progress,true);}
}
function updateCamera(dt){
  const menu=mode==='menu'||mode==='paused'&&resumeMode==='menu';const target=menu?new THREE.Vector3(-3.4,.7,13):new THREE.Vector3(player.x,world.heightAt(player.x,player.z)+.6,player.z);
  cameraTarget.lerp(target,1-Math.exp(-dt*(menu?1.4:7)));cameraDistance+=( (menu?36:zoomTarget)-cameraDistance)*(1-Math.exp(-dt*5));const angle=menu?-.62+(settings.reducedMotion?0:Math.sin(elapsed*.055)*.045):cameraAngle;
  const elevation=.77,horizontal=Math.cos(elevation)*cameraDistance;camera.position.set(cameraTarget.x+Math.sin(angle)*horizontal,cameraTarget.y+Math.sin(elevation)*cameraDistance,cameraTarget.z+Math.cos(angle)*horizontal);shake=Math.max(0,shake-dt*.75);if(shake&&!settings.reducedMotion){camera.position.x+=(Math.random()-.5)*shake;camera.position.z+=(Math.random()-.5)*shake;}camera.lookAt(cameraTarget);const bearings=['N','NW','W','SW','S','SE','E','NE'],heading=((Math.round(angle/(Math.PI/4))%8)+8)%8;const compassLabels=document.querySelectorAll('.compass span');compassLabels[0].textContent=bearings[(heading+2)%8];compassLabels[1].textContent=bearings[heading];compassLabels[2].textContent=bearings[(heading+6)%8];
  if(!menu){raycaster.set(camera.position,new THREE.Vector3(player.x,yAtPlayer()+1.2,player.z).sub(camera.position).normalize());const hits=raycaster.intersectObjects(world.occluders,false),occluded=new Set(hits.filter(h=>h.distance<cameraDistance-1).map(h=>h.object));for(const h of world.occluders){const targetOpacity=occluded.has(h)?.26:1;h.material.opacity+=(targetOpacity-h.material.opacity)*(1-Math.exp(-dt*9));h.material.depthWrite=h.material.opacity>.96;}}
  else for(const h of world.occluders){h.material.opacity=1;h.material.depthWrite=true;}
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
  if(mode==='playing'){accumulator+=dt;let steps=0;while(accumulator>=1/60&&steps++<5){updateSimulation(1/60);accumulator-=1/60;}}else accumulator=0;
  world.update(dt,settings.reducedMotion?0:elapsed);effects.update(dt);updateCamera(dt);updatePresentation(dt);
  if(!contextLost)renderer.render(scene,camera);requestAnimationFrame(frame);
}
// Optional read-only diagnostics for maintainers; no test-only gameplay shortcuts.
if(new URLSearchParams(location.search).has('debug'))window.__alasia={snapshot:()=>({mode,player:{x:player.x,z:player.z,hp:player.hp,stamina:player.stamina,load:player.load},progress:loadProgress(progress),enemies:enemies.map(e=>({id:e.id,kind:e.kind,x:e.x,z:e.z,hp:e.hp,state:e.state})),render:{calls:renderer.info.render.calls,triangles:renderer.info.render.triangles},world:world.artStats})};
updateCamera(1);updatePresentation(0);renderer.render(scene,camera);ui.ready(!!saved);requestAnimationFrame(frame);
