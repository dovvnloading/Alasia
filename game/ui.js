import { objectives } from './systems.js';
import { EQUIPMENT, EQUIPMENT_SLOTS, recoveredEquipment, pendingEquipment, equipmentDrops } from './equipment.js';
import { equipmentComparison } from './equipment-comparison.js';
const $ = id => document.getElementById(id);
const icon = name => `<svg aria-hidden="true"><use href="#i-${name}"/></svg>`;
const button = (action,label,primary=false) => `<button class="wide-button${primary?' primary':''}" data-action="${action}">${label}<span>→</span></button>`;

function equipmentPanel(progress, canRefit, tab) {
  const owned = recoveredEquipment(progress);
  const pending = pendingEquipment(progress);
  const selectedSlot = EQUIPMENT_SLOTS.find(slot => slot.id === tab);
  const ownedIds = new Set(owned.map(item=>item.id));
  const status = source => pending.some(drop=>drop.source===source) ? 'ON THE SHORE' :
    equipmentDrops(source).every(item=>ownedIds.has(item.id)) ? 'RECOVERED' : 'NOT YET RECOVERED';
  const tabs = [...EQUIPMENT_SLOTS.map(slot=>({id:slot.id,label:slot.label,icon:slot.icon})),{id:'ledger',label:'Recovery ledger',icon:'book'}];
  const overview = EQUIPMENT_SLOTS.map(slot=>{
    const fitted = owned.find(item=>item.id===progress.equipment[slot.id]);
    return `<div><span>${slot.label}</span><strong>${fitted?.name??slot.stock}</strong></div>`;
  }).join('');
  const navigation = tabs.map(t=>`<button class="gear-tab" data-action="gear-tab:${t.id}" aria-pressed="${tab===t.id}">${icon(t.icon)}<span>${t.label}</span></button>`).join('');
  let body;
  if(selectedSlot){
    const slot=selectedSlot,items=owned.filter(item=>item.slot===slot.id),active=progress.equipment[slot.id];
    const stock={id:'stock',name:slot.stock,description:'The original kit. No changes to standard combat.'};
    body=`<section class="gear-slot"><h3>${icon(slot.icon)}${slot.label} <small>${items.length} / ${EQUIPMENT.filter(item=>item.slot===slot.id).length}</small></h3>
      ${[stock,...items].map(item=>{
        const id=item.id==='stock'?null:item.id,selected=active===id;
        const comparison=equipmentComparison(progress,slot.id,id);
        const comparisonHtml=comparison.rows.length?`<table class="gear-comparison"><thead><tr><th scope="col">Change</th><th scope="col">${comparison.baseline}</th><th scope="col">This piece</th></tr></thead><tbody>${comparison.rows.map(row=>`<tr><th scope="row">${row.label}</th><td>${row.from}</td><td>${row.to}</td></tr>`).join('')}</tbody></table>${comparison.rows.some(row=>row.label.includes('¹'))?'<p class="gear-footnote">¹ Against an ordinary Held strike; heavier attacks cost more.</p>':''}`:'';
        return `<article data-item-id="${item.id}" class="gear-card${selected?' fitted':''}${item.illustration?' illustrated-piece':''}"><div class="gear-heading"><strong>${item.name}</strong>${selected?'<span class="gear-status">FITTED</span>':''}</div>
          ${item.provenance?`<div class="gear-origin">${item.provenance}</div>`:''}
          ${item.illustration?`<div class="item-study"><figure><img src="./game/item-art/${item.illustration}" alt="${item.name} — ${item.material}, ${item.mark}" width="320" height="208"><figcaption>${item.mark}</figcaption></figure><div class="item-material"><span>Material &amp; workmanship</span><strong>${item.material}</strong><p>${item.description}</p></div></div><div class="item-history"><span>From the field folio</span><p>${item.history}</p></div>`:`<p>${item.description}</p>`}
          ${item.benefit?`<div class="gear-benefit">${item.benefit}</div><div class="gear-tradeoff">${item.tradeoff}</div>`:''}
          ${comparisonHtml}
          <button class="wide-button${selected?' gear-selected':''}" data-action="equip:${slot.id}:${item.id}" aria-pressed="${selected}" aria-label="${selected?'Fitted':'Fit'} ${item.name}" ${canRefit?'':'disabled'}>${selected?'Fitted':'Fit this piece'}<span aria-hidden="true">${selected?'✓':'→'}</span></button></article>`;
      }).join('')}
      ${items.length===0?'<p class="small-note">No alternative piece recovered for this slot yet. See the recovery ledger for sources.</p>':''}
    </section>`;
  }else{
    const sources=['supply-cache',...new Set(EQUIPMENT.filter(item=>item.source!=='supply-cache').map(item=>item.source))];
    body=`<h3>Salvage register</h3><p>Bundles remain near where the encounter ended. Hollow brass diamonds on the shore chart mark uncollected equipment.</p><button class="wide-button" data-action="map">Open shore chart<span>→</span></button>
      ${sources.map(source=>{
        const pieces=equipmentDrops(source),state=status(source);
        return `<article class="gear-ledger"><div class="gear-heading"><strong>${pieces[0].provenance}</strong><span class="gear-status" data-recovery="${state}">${state}</span></div>
          <p>${pieces.map(item=>item.name).join(' · ')}</p></article>`;
      }).join('')}`;
  }
  return `<div class="panel-kicker"><span>SHORER · WORKING KIT</span><span>${owned.length} / ${EQUIPMENT.length} RECOVERED</span></div>
    <div class="gear-progress" role="progressbar" aria-label="Equipment recovered" aria-valuemin="0" aria-valuemax="${EQUIPMENT.length}" aria-valuenow="${owned.length}"><i style="width:${100*owned.length/EQUIPMENT.length}%"></i></div>
    <div class="gear-overview">${overview}</div>
    <p>Choose one piece in each slot. Compare actual values with the piece you have fitted. Impact breaks enemy balance, not vitality.</p>
    ${pending.length?`<p class="gear-warning">${pending.length} uncollected salvage bundle${pending.length===1?'':'s'} on the shore. Check the recovery ledger or shore chart.</p>`:''}
    ${canRefit?'':'<p class="gear-warning">Finish your current action and leave pursuing enemies behind before refitting.</p>'}
    <nav class="gear-tabs" aria-label="Equipment sections">${navigation}</nav>${body}`;
}

export class GameUI {
  constructor(world,onAction,onSetting) {
    this.world=world;this.onAction=onAction;this.onSetting=onSetting;this.modalKind=null;this.floaters=[];this.lastQuest='';this.equipmentTab='hammer';
    for(const [id,action] of Object.entries({'play-button':'new','continue-button':'continue','menu-settings':'settings','menu-controls':'controls','menu-credits':'credits','journal-button':'journal','bag-button':'journal','mini-map-button':'map','audio-button':'audio','fullscreen-button':'fullscreen','pause-button':'pause','help-button':'controls','interact-button':'interact','modal-close':'close','dialogue-close':'dialogue-close'}))$(id).addEventListener('click',()=>onAction(action));
    $('modal-content').addEventListener('click',event=>{const target=event.target.closest('[data-action]');if(target)onAction(target.dataset.action);});
    $('modal-content').addEventListener('change',event=>{const target=event.target;if(target.dataset.setting)onSetting(target.dataset.setting,target.type==='checkbox'?target.checked:target.value);});
    $('modal-backdrop').addEventListener('click',event=>{if(event.target===$('modal-backdrop'))onAction('close');});
    this.makeMap();
  }
  ready(hasSave) { $('play-button').disabled=false;$('continue-button').hidden=!hasSave;$('loading').classList.add('depart');setTimeout(()=>$('loading').hidden=true,650); }
  mode(mode) { $('app').className=`mode-${mode}`;$('title-screen').hidden=mode!=='menu';$('hud').hidden=mode==='menu'; }
  toast(text,kicker='FIELD NOTES') {
    const el=document.createElement('div');el.className='toast';const tag=document.createElement('small');tag.textContent=kicker;const body=document.createElement('div');body.textContent=text;el.append(tag,body);$('toast-stack').append(el);
    while($('toast-stack').childElementCount>3)$('toast-stack').firstElementChild.remove();setTimeout(()=>{el.classList.add('out');setTimeout(()=>el.remove(),320);},4200);
  }
  announce(name) {const el=$('area-announcement');el.querySelector('h2').textContent=name;el.classList.remove('show');void el.offsetWidth;el.classList.add('show');}
  update(progress,player,nearest) {
    $('health-value').textContent=`${Math.ceil(player.hp)} / 100`;$('health-bar').style.width=`${Math.max(0,player.hp)}%`;$('stamina-bar').style.width=`${player.stamina}%`;$('load-bar').style.width=`${player.load}%`;$('load-value').textContent=Math.floor(player.load);
    $('combat-state').textContent=player.guardBroken>0?'BROKEN':player.counter>0?'COUNTER':player.bracing?'BRACED':player.stamina<(player.gear?.dodgeCost??22)?'WINDED':'READY';$('combat-state').classList.toggle('counter',player.counter>0);$('stamina-bar').classList.toggle('low',player.stamina<(player.gear?.dodgeCost??22));$('release-fill').style.height=`${Math.min(100,player.load/40*100)}%`;$('release-button').classList.toggle('ready',player.load>=40);$('brace-button').classList.toggle('active',player.bracing);$('flask-count').textContent=`${progress.flasks} / 3`;$('fittings-count').textContent=progress.fittings;
    const directed=(player.gear?.releaseArc??Math.PI*2)<Math.PI*2-.001;
    const releaseButton=$('release-button'),releaseTitle=directed?'Forward release · 40 load (R)':'Release 40 load (R)';
    if(releaseButton.title!==releaseTitle){releaseButton.title=releaseTitle;releaseButton.querySelector('span').textContent=directed?'Fan release':'Release';}
    const q=objectives(progress),key=q.title+q.detail;
    if(key!==this.lastQuest){$('quest-title').textContent=q.title;$('quest-detail').textContent=q.detail;$('quest-count').textContent=`0${q.step} / 05`;$('quest-kicker').textContent=q.complete?'WORK COMPLETE':'HOLD THE QUAY';this.lastQuest=key;}
    $('interaction-prompt').hidden=!nearest;if(nearest)$('interaction-label').textContent=nearest.label;
  }
  setArea(name) {if($('area-name').textContent!==name){$('area-name').textContent=name;this.announce(name);}}
  showDialogue(result) {
    $('dialogue-name').textContent=result.speaker;$('dialogue-role').textContent=result.title.toUpperCase();$('dialogue-text').textContent=result.text;$('dialogue-actions').replaceChildren();
    for(const choice of result.choices){const b=document.createElement('button');b.textContent=choice.label;const a=document.createElement('span');a.textContent='→';b.append(a);b.addEventListener('click',()=>this.onAction('dialogue-close'));$('dialogue-actions').append(b);}
    $('dialogue').hidden=false;$('dialogue-actions').querySelector('button')?.focus();
  }
  closeDialogue() {$('dialogue').hidden=true;}
  closeModal() {$('modal-backdrop').hidden=true;this.modalKind=null;}
  selectEquipmentTab(tab){if(tab!=='ledger'&&!EQUIPMENT_SLOTS.some(slot=>slot.id===tab))return false;this.equipmentTab=tab;return true;}
  showModal(kind,state) {
    this.modalKind=kind;const {progress,settings,canRefit}=state;let title='',eyebrow='ALASIA · THE FOURTH BELL',html='';
    if(kind==='pause'){title='A moment ashore';eyebrow='JOURNEY PAUSED';html=`<p>Your place on the shore is saved on this device.</p>${button('resume','Return to Marlbank',true)}${button('journal','Field journal & satchel')}${button('equipment','Equipment')}${button('settings','Settings')}${button('controls','How to play')}${button('menu','Return to the title')}`;}
    if(kind==='settings'){title='Make yourself at home';eyebrow='SETTINGS';html=`<label class="settings-row"><span>Visual quality<small>Fine shadows or a lighter journey.</small></span><select data-setting="quality" aria-label="Visual quality"><option value="high" ${settings.quality==='high'?'selected':''}>High</option><option value="balanced" ${settings.quality==='balanced'?'selected':''}>Balanced</option></select></label><label class="settings-row"><span>Shore sounds<small>Surf, footfalls, tools and tide bells.</small></span><input type="checkbox" data-setting="audio" aria-label="Shore sounds" ${settings.audio?'checked':''}></label><label class="settings-row"><span>Reduced motion<small>Remove camera shake and drifting effects.</small></span><input type="checkbox" data-setting="reducedMotion" aria-label="Reduced motion" ${settings.reducedMotion?'checked':''}></label><label class="settings-row"><span>Large interface<small>Increase text and controls on larger screens.</small></span><input type="checkbox" data-setting="largeUI" aria-label="Large interface" ${settings.largeUI?'checked':''}></label>${button('reset-camera','Reset camera view')}${button('close','Back',true)}<p class="small-note">Progress saves automatically. If this device blocks storage, the journey remains playable for the current visit.</p>`;}
    if(kind==='controls'){title='A shorehand’s tools';eyebrow='HOW TO PLAY';const controls=[['Move','W A S D / ↑ ↓ ← →'],['Run','HOLD SHIFT'],['Hammer strike','J / LEFT MOUSE'],['Hold your brace','HOLD Q / RIGHT MOUSE'],['Release stored load','R'],['Dodge','SPACE'],['Use field dressing','F'],['Speak / inspect','E'],['Field journal','TAB'],['Shore chart','M'],['Rotate camera','Z / C'],['Zoom','MOUSE WHEEL'],['Pause','ESC']];html=`<div class="controls-grid">${controls.map(([label,key])=>`<div class="control-row"><span>${label}</span><kbd>${key}</kbd></div>`).join('')}</div><h3>Read the weight before it moves.</h3><p>Rust marks show the exact lane or arc an enemy has committed to. Step clear, dodge through the blow, or face it with your brace. Raise your brace just before impact for a <strong>true brace</strong>: it breaks their balance, stores more load, and strengthens your next strike. At <strong>40 load</strong>, release a heavy ground strike.</p><p>Hammer strikes spend stamina. Leave a short gap to recover. Plated creatures resist strikes from the front; move to their flank or punish the opening after an attack. The thin pale bar beneath their vitality shows pressure on their balance.</p><p>Defeated enemies leave a chalk-ringed equipment bundle. Approach and press E to recover it. Open Equipment from the field folio to refit when the shore is clear. Visit the ferry bench to restore health and all three dressings. On a touch screen, use the left thumbstick and the action buttons.</p>${button('close','Ready for the shore',true)}`;}
    if(kind==='journal'){title='The field folio';eyebrow='MARLBANK · HOLD THE QUAY';const q=objectives(progress);const done=[progress.started,progress.gaugeRead,progress.fittings>=3,progress.sluiceRepaired,progress.completed];html=`<div class="panel-kicker"><span>WORK ORDER 01</span><span>${q.complete?'COMPLETE':'IN PROGRESS'}</span></div><ol class="journal-steps">${['Speak with Siv at Low Quay','Read the cut at Gauge Steps','Recover three sound iron fittings','Free the keeper and brace South Cut','Return to the landing'].map((s,i)=>`<li class="${done[i]?'done':q.step===i+1?'current':''}">${s}</li>`).join('')}</ol><hr><h3>In your satchel</h3><div class="inventory-grid"><div class="inventory-item">${icon('fittings')}<div><strong>Iron fittings · ${progress.fittings} / 3</strong><span>Split collars for the return brace</span></div></div><div class="inventory-item">${icon('flask')}<div><strong>Field dressings · ${progress.flasks} / 3</strong><span>Restore 45 vitality · F</span></div></div></div>${button('equipment',`Equipment · ${recoveredEquipment(progress).length} / ${EQUIPMENT.length} recovered`)}<hr><h3>What the stone says</h3><div class="quest-note">${progress.gaugeRead?'“The tide has not risen. Marlbank has settled.”':'The survey cut is waiting at Gauge Steps. Read the shore before you touch the mechanism.'}</div>${progress.spokeToAda?'<p>Ada remembers the baker’s threshold on Sere. A home can disappear from a chart long before it disappears from memory.</p>':''}${progress.sluiceRepaired?'<p>The new collars are seated. For the first time since landfall, the return is quiet.</p>':''}${button('close','Close the folio',true)}`;}
    if(kind==='map'){title='The low shore';eyebrow='MARLBANK · FIELD CHART';html='<canvas id="large-map" class="map-large" width="800" height="700" aria-label="Shore chart showing the player, current work order, and nearby danger"></canvas><div class="map-legend"><span>Your position</span><span>Nearby danger</span><span>Work order</span><span class="map-salvage">Salvage</span></div><p class="small-note">North is up. Follow the central stone lane to Gauge Steps and South Cut. Your active work order is marked with a ring. Hollow brass diamonds mark uncollected equipment.</p>';}
    if(kind==='credits'){title='A shore with a history';eyebrow='ABOUT THIS CHAPTER';html='<p><strong>Alasia: The Fourth Bell</strong> is an original maritime dark fantasy. Protecting one shore makes another settle. You are a field worker with useful hands, entering the places where that bargain begins to fail.</p><p>This playable Marlbank chapter follows the Shorer from Low Quay to the South Cut return. The larger campaign, <em>The Fourth Bell</em>, continues in the project’s world and story documents.</p><h3>Made from small things</h3><p>The world, characters, creatures, props, animation, and sound are procedurally authored for this prototype. Voxel surfaces are sculpted and combined into detailed meshes. There are no downloaded game art packs.</p><p class="small-note">Renderer: Three.js, MIT license. Alasia source: AGPL-3.0. See the repository and included licenses for attribution.</p>'+button('close','Back to the shore',true);}
    if(kind==='equipment'){title='The working kit';eyebrow='MARLBANK · RECOVERED EQUIPMENT';html=equipmentPanel(progress,canRefit,this.equipmentTab)+button('journal','Back to the field folio',true);}
    if(kind==='new-confirm'){title='Another landfall';eyebrow='START A NEW JOURNEY';html='<p>This begins a fresh Marlbank chapter and replaces the saved journey on this device.</p>'+button('new-confirmed','Begin again',true)+button('close','Keep my journey');}
    if(kind==='death'){title='The shore holds you';eyebrow='A FALL, NOT AN END';html='<p>The crew gets you back above the waterline. Your observations, recovered fittings, equipment, and completed work are kept. Uncollected bundles remain on the shore.</p><p>Try a short strike, then move. Watch the scrape before the heavy blow lands. A brace catches the impact; a dodge leaves it behind.</p>'+button('respawn','Return to the ferry bench',true)+button('controls','Review the controls');}
    if(kind==='complete'){title='One more tide';eyebrow='MARLBANK · FIELD WORK COMPLETE';html=`<div class="completion-mark">⌁</div><p class="ending-copy">The iron takes. The stone goes quiet.<br>Out beyond the quay, a ferry finds its way home.</p><div class="completion-stats"><div><b>${Math.max(1,Math.round(progress.playSeconds/60))}</b><span>MINUTES ASHORE</span></div><div><b>${progress.enemiesDefeated.length}</b><span>LOADS RELEASED</span></div><div><b>3</b><span>COLLARS SEATED</span></div></div><p>You have completed the Marlbank prototype. You can stay and explore the shore, speak with Ada, or make another crossing.</p>${button('resume','Stay on Marlbank',true)}${button('new','Begin a new journey')}${button('menu','Return to the title')}`;}
    $('modal-title').textContent=title;$('modal-eyebrow').textContent=eyebrow;$('modal-content').innerHTML=html;$('modal-backdrop').hidden=false;$('modal').focus();
  }
  makeMap() {
    this.mapBase=document.createElement('canvas');this.mapBase.width=640;this.mapBase.height=640;
    const ctx=this.mapBase.getContext('2d');this.mapBounds={minX:-32,maxX:32,minZ:-40,maxZ:28};
    ctx.fillStyle='#4c5862';ctx.fillRect(0,0,640,640);
    for(let y=0;y<128;y++)for(let x=0;x<128;x++){
      const wx=-32+(x+.5)/128*64,wz=-40+(y+.5)/128*68;if(this.world.isWalkable(wx,wz)){const v=((x*13+y*7)%9);ctx.fillStyle=['#747773','#777a75','#757974','#7a7d76','#7b7e78','#757872','#777c75','#797c74','#787a72'][v];ctx.fillRect(x*5,y*5,5,5);}
    }
    ctx.strokeStyle='#b4b5ae35';ctx.lineWidth=1;for(let y=24;y<640;y+=40){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(640,y);ctx.stroke();}for(let x=24;x<640;x+=40){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,640);ctx.stroke();}
    const p=(x,z)=>this.mapPoint(x,z,640,640);
    ctx.strokeStyle='#b1ada3';ctx.lineWidth=14;ctx.beginPath();let a=p(0,17),b=p(0,-29);ctx.moveTo(...a);ctx.lineTo(...b);ctx.stroke();ctx.lineWidth=9;ctx.beginPath();a=p(-14,-5);b=p(15,-5);ctx.moveTo(...a);ctx.lineTo(...b);ctx.stroke();ctx.beginPath();a=p(-17,13);b=p(12,13);ctx.moveTo(...a);ctx.lineTo(...b);ctx.stroke();
    for(const c of this.world.colliders){if(c.w<1||c.d<1)continue;const [x,y]=p(c.x,c.z);ctx.fillStyle='#3d4245';ctx.fillRect(x-c.w*5,y-c.d*4.7,c.w*10,c.d*9.4);ctx.strokeStyle='#c5c3b66b';ctx.lineWidth=.7;ctx.strokeRect(x-c.w*5,y-c.d*4.7,c.w*10,c.d*9.4);}
  }
  mapPoint(x,z,w,h){const b=this.mapBounds;return [(x-b.minX)/(b.maxX-b.minX)*w,(z-b.minZ)/(b.maxZ-b.minZ)*h];}
  drawMap(player,enemies,progress,large=false) {
    const canvas=large?$('large-map'):$('mini-map');if(!canvas)return;const c=canvas.getContext('2d'),w=canvas.width,h=canvas.height;c.clearRect(0,0,w,h);c.drawImage(this.mapBase,0,0,w,h);
    const q=objectives(progress),targets=this.world.interactables.filter(t=>t.id===q.target);if(q.target==='salvage'){const e=enemies.find(e=>e.hp>0&&e.kind==='drowned');if(e)targets.push(e);}
    for(const t of targets){const [x,y]=this.mapPoint(t.x,t.z,w,h);c.strokeStyle='#e5dfd2';c.lineWidth=large?2:2;c.beginPath();c.arc(x,y,large?11:8,0,Math.PI*2);c.stroke();c.fillStyle='#d2cab8';c.fillRect(x-2,y-2,4,4);}
    for(const drop of pendingEquipment(progress)){const [x,y]=this.mapPoint(drop.x,drop.z,w,h),r=large?6:4;c.strokeStyle='#ead0a2';c.lineWidth=large?2.2:1.7;c.beginPath();c.moveTo(x,y-r);c.lineTo(x+r,y);c.lineTo(x,y+r);c.lineTo(x-r,y);c.closePath();c.stroke();}
    for(const enemy of enemies){if(enemy.hp<=0||Math.hypot(player.x-enemy.x,player.z-enemy.z)>13)continue;const[x,y]=this.mapPoint(enemy.x,enemy.z,w,h);c.fillStyle='#c79580';c.beginPath();c.arc(x,y,large?4:3,0,Math.PI*2);c.fill();}
    const [x,y]=this.mapPoint(player.x,player.z,w,h);c.save();c.translate(x,y);c.rotate(-player.facing+Math.PI);c.fillStyle='#f2eee4';c.shadowColor='#252b30';c.shadowBlur=4;c.beginPath();c.moveTo(0,-7);c.lineTo(-4.5,5);c.lineTo(0,3);c.lineTo(4.5,5);c.closePath();c.fill();c.restore();
    if(large){c.textAlign='center';c.font='12px Georgia';c.fillStyle='#e1ded5';c.shadowColor='#242a30';c.shadowBlur=4;for(const l of this.world.landmarks||[]){const [px,py]=this.mapPoint(l.x,l.z,w,h);c.fillText(l.name,px,py-15);}c.shadowBlur=0;}
  }
  createLabel(name,role='',enemy=false){const el=document.createElement('div');el.className=`world-label${enemy?' enemy-label':''}`;if(enemy)el.innerHTML='<span class="enemy-state"></span><span class="enemy-hp"><i></i></span><span class="enemy-poise"><i></i></span>';else{const n=document.createElement('span');n.className='npc-name';n.textContent=name;el.append(n);if(role){const r=document.createElement('span');r.className='npc-role';r.textContent=role;el.append(r);}}$('floating-labels').append(el);return el;}
  float(text,point,type='') {const el=document.createElement('div');el.className=`floating-damage ${type}`;el.textContent=text;$('floating-labels').append(el);this.floaters.push({el,point:{...point},life:1,max:1});}
  updateFloaters(dt,project){for(let i=this.floaters.length-1;i>=0;i--){const f=this.floaters[i];f.life-=dt;if(f.life<=0){f.el.remove();this.floaters.splice(i,1);continue;}const p=project({...f.point,y:f.point.y+(1-f.life)*1.2});f.el.style.left=p.x+'px';f.el.style.top=p.y+'px';f.el.style.opacity=Math.min(1,f.life*2);}}
  flash(){ $('hit-flash').style.opacity='1';setTimeout(()=>$('hit-flash').style.opacity='0',160); }
  audio(enabled){$('audio-button').style.opacity=enabled?'1':'.45';$('audio-button').setAttribute('aria-label',enabled?'Mute audio':'Enable audio');}
}
