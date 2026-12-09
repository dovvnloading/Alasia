import * as THREE from './vendor/three.module.js';
import { VoxelSculpt } from './characters.js';

// Marlbank's territorial shore fauna. The two high ridges over its foreplate
// resemble the straps of a ferry bridle. Heavy in front, flexible behind.
const templates = new Map();
const P = {
  shell: '#7c858e', dark: '#505c68', ridge: '#a0a6a9', edge: '#c0c1b8',
  hinge: '#c5b9a8', crease: '#8a7e77', joint: '#a69b8e',
  sole: '#4f565d', eye: '#303740', highlight: '#d0c8b7', silt: '#987c6c',
};

function joint(name, parent, x=0,y=0,z=0) {
  const g=new THREE.Group(); g.name=name; g.position.set(x,y,z); parent.add(g); return g;
}

/** A tapered voxel limb between two points, with no cylinder primitive. */
function bone(s, a, b, radiusA, radiusB, color) {
  const d=b.map((v,i)=>v-a[i]), len=d[0]*d[0]+d[1]*d[1]+d[2]*d[2];
  const rad=Math.max(radiusA,radiusB);
  return s.shape([
    Math.min(a[0],b[0])-rad,Math.min(a[1],b[1])-rad,Math.min(a[2],b[2])-rad,
    Math.max(a[0],b[0])+rad,Math.max(a[1],b[1])+rad,Math.max(a[2],b[2])+rad,
  ],color,(x,y,z)=>{
    const v=[x-a[0],y-a[1],z-a[2]];
    const t=Math.max(0,Math.min(1,(v[0]*d[0]+v[1]*d[1]+v[2]*d[2])/len));
    const r=radiusA+(radiusB-radiusA)*t;
    return (v[0]-d[0]*t)**2+(v[1]-d[1]*t)**2+(v[2]-d[2]*t)**2<=r*r;
  });
}

function buildTemplate(variant) {
  const animal=new THREE.Group(); animal.name='alasia-bridleshell';
  const body=joint('shellBody',animal,0,.43,0);
  const s=new VoxelSculpt(.035,71+variant*13);
  // A wide, low carapace with a distinctly sloping shield over the head.
  s.ellipsoid(0,.10,.12,.48,.275,.64,P.shell,.06)
    .ellipsoid(0,.005,.35,.43,.15,.52,P.dark)
    .shape([-.50,-.04,.30,.50,.28,.88],P.shell,(x,y,z)=>{
      const f=(z-.30)/.58;
      const w=.50-f*.17;
      return Math.abs(x)<w && y<.27-f*.23 && y>-.015-f*.04;
    })
    .shape([-.47,-.06,.70,.47,.07,.91],P.edge,(x,y,z)=>{
      const front=.89-Math.abs(x)*.35;
      return z<front && z>front-.055 && y<.035-Math.abs(x)*.065;
    });
  // Scalloped rim: thin overlapping plates, not spines or decorative armor.
  for(let i=0;i<9;i++) {
    const x=(i-4)*.10, z=.78-Math.abs(x)*.23;
    s.box(x,-.005,z,.075,.055,.16,i%2?P.ridge:P.edge);
  }
  for(const side of [-1,1]) {
    // Long arched load ridges. Each follows the carapace rather than floating.
    s.shape([side<0?-.31:.13,.12,-.23,side<0?-.13:.31,.49,.73],P.ridge,(x,y,z)=>{
      const t=(z+.23)/.96;
      const top=.24+.235*Math.sin(t*Math.PI);
      const center=side*(.22+.025*Math.sin(t*Math.PI));
      const half=.045+Math.sin(t*Math.PI)*.025;
      return Math.abs(x-center)<half && y<top && y>top-.11;
    });
    // Worn ridge lip and a patch of chalk where the animal scrapes stone.
    for(let j=0;j<8;j++) {
      const t=(j+.7)/9, z=-.23+t*.96, y=.24+.235*Math.sin(t*Math.PI);
      s.box(side*(.22+.025*Math.sin(t*Math.PI)),y-.01,z,.075,.035,.055,j%3===0?P.edge:P.ridge);
    }
    // Side plates sit like a stack of shallow roof tiles.
    for(let j=0;j<4;j++) {
      const z=-.21+j*.20;
      s.ellipsoid(side*(.43-Math.abs(z)*.07),.06,z,.085,.12,.155,j%2?P.shell:P.ridge)
        .box(side*.46,.035,z+.065,.035,.105,.045,P.dark);
    }
    s.ellipsoid(side*.315,-.005,.605,.075,.06,.085,P.dark)
      .box(side*.335,.005,.665,.04,.035,.045,P.eye)
      .box(side*.335,.018,.692,.018,.018,.022,P.highlight);
    // Short vibration-sensitive feelers lie ahead of the shield.
    bone(s,[side*.21,-.045,.70],[side*.28,-.095,.98],.026,.018,P.crease);
    bone(s,[side*.28,-.095,.98],[side*.36,-.105,1.025],.018,.014,P.hinge);
  }
  // Shallow seams and sediment patches read as biological plates.
  s.box(0,.345,-.045,.035,.04,.29,P.dark)
    .box(0,.375,.25,.035,.035,.14,P.ridge)
    .box(-.085,.285,-.31,.07,.035,.09,P.edge)
    .box(.105,.31,-.19,.10,.035,.075,P.ridge)
    .box(-.34,.19,.32,.07,.035,.09,P.ridge)
    .box(.35,.17,.43,.065,.035,.09,P.edge)
    .box(-.34,.095,.55,.075,.035,.10,P.silt)
    .box(.415,.06,.21,.035,.09,.065,P.silt)
    .box(-.145,.215,.605,.07,.025,.065,P.edge);
  body.add(s.mesh('carapaceSurface'));

  const rear=joint('rearHinge',body,0,-.015,-.41);
  const h=new VoxelSculpt(.03,93+variant);
  h.ellipsoid(0,0,-.12,.32,.145,.30,P.hinge,.035)
    .ellipsoid(0,-.02,-.35,.235,.115,.23,P.joint,.035)
    .ellipsoid(0,-.025,-.51,.145,.085,.15,P.ridge,.04);
  for(let i=0;i<6;i++) {
    const z=-.03-i*.085, w=.60-i*.060;
    // Pale overlapping rear membranes have visible dark folds between them.
    h.shape([-w/2,-.08,z-.023,w/2,.15,z+.023],P.crease,(x,y,zz)=>
      y>.07-Math.abs(x)*.22 && x*x/((w/2)**2)+(y/.15)**2<1.5);
    h.box(0,.12-i*.011,z-.028,w*.58,.03,.035,P.hinge);
  }
  for(const side of [-1,1]) {
    bone(h,[side*.10,-.03,-.52],[side*.21,-.04,-.66],.035,.018,P.ridge);
  }
  rear.add(h.mesh('hingeSurface'));

  for(const side of [-1,1])for(let index=0;index<3;index++) {
    const z=.40-index*.36;
    const hip=joint(`leg-${side}-${index}`,body,side*.37,-.07,z);
    const u=new VoxelSculpt(.025,110+index*7+side);
    const sweep=(1-index)*.12;
    bone(u,[0,0,0],[side*.27,-.045,sweep],.073,.056,P.shell);
    u.ellipsoid(0,-.01,0,.08,.08,.09,P.joint)
      .ellipsoid(side*.19,-.025,sweep*.7,.09,.07,.08,P.ridge);
    hip.add(u.mesh('upperLimbSurface'));
    const lower=joint(`knee-${side}-${index}`,hip,side*.27,-.045,sweep);
    const l=new VoxelSculpt(.025,137+index*5+side);
    bone(l,[0,0,0],[side*.13,-.18,.04],.055,.04,P.ridge);
    bone(l,[side*.13,-.18,.04],[side*.16,-.29,.10],.04,.025,P.shell);
    bone(l,[side*.16,-.29,.10],[side*.12,-.30,.16],.03,.018,P.sole);
    l.ellipsoid(0,0,0,.065,.065,.065,P.hinge)
      .box(side*.14,-.22,.075,.045,.04,.05,P.edge);
    lower.add(l.mesh('lowerLimbSurface'));
  }
  return animal;
}

export function createBridleshell(options={}) {
  const variant=Math.abs(Math.floor(options.variant||0))%3;
  if(!templates.has(variant))templates.set(variant,buildTemplate(variant));
  const animal=templates.get(variant).clone(true);
  const legs=[];
  for(const side of [-1,1])for(let index=0;index<3;index++)legs.push({
    side,index,upper:animal.getObjectByName(`leg-${side}-${index}`),
    lower:animal.getObjectByName(`knee-${side}-${index}`),
  });
  const scale=options.scale??.90;
  animal.scale.setScalar(scale);
  animal.userData={
    kind:'bridleshell',height:.94*scale,phase:variant*1.3,
    rig:{body:animal.getObjectByName('shellBody'),rear:animal.getObjectByName('rearHinge'),legs},
    lastAttack:0,attackClock:0,deathProgress:0,walkCycle:variant*1.3,walkWeight:0,
  };
  animal.userData.animate=(dt,time,state={})=>animateBridleshell(animal,dt,time,state);
  if(options.position)animal.position.copy(options.position);
  animateBridleshell(animal,0,0,{});
  return animal;
}

const clamp01=n=>Math.max(0,Math.min(1,Number(n)||0));
const smooth=t=>{t=clamp01(t);return t*t*(3-2*t);};
const supportPoint=new THREE.Vector3();

export function animateBridleshell(animal,dt,time,state={}) {
  const d=animal.userData,r=d.rig;
  if(!r)return;
  dt=Math.max(0,Math.min(.1,Number(dt)||0));
  time=Number.isFinite(Number(time))?Number(time):0;
  const speed=clamp01(state.speed),hurt=clamp01(state.hurt);
  let attack=clamp01(state.attack);
  if(typeof state.attack==='boolean') {
    if(state.attack&&!d.lastAttack)d.attackClock=.6;
    d.lastAttack=state.attack;
    d.attackClock=Math.max(0,d.attackClock-dt);
    attack=d.attackClock>0?1-d.attackClock/.6:0;
  }
  d.deathProgress=Math.min(1,Math.max(0,d.deathProgress+(state.dead?dt*2.2:-dt*6)));
  const death=d.deathProgress;
  const winding=state.enemyState==='windup';
  const rushing=state.enemyState==='attack';
  const recovering=state.enemyState==='recover';
  const stunned=state.enemyState==='stagger';
  const coil=winding?smooth(state.windupProgress):attack>0&&attack<.34?smooth(attack/.34):0;
  const thrust=rushing?1:attack>=.34&&attack<.68?Math.sin((attack-.34)/.34*Math.PI):0;
  const spent=recovering?1-smooth((clamp01(state.recoveryProgress)-.30)/.70):attack>=.68?1-smooth((attack-.68)/.32):0;
  const activityTarget=rushing?1.28:speed;
  d.walkWeight+=(activityTarget-d.walkWeight)*(dt>0?1-Math.exp(-dt*13):1);
  d.walkCycle+=dt*(rushing?24:12)*(.2+d.walkWeight*.8);
  const phase=d.walkCycle+d.phase, walk=d.walkWeight*(winding||recovering||stunned?.12:1);
  const activity=1-death;
  r.body.position.set(
    Math.sin(phase)*walk*.008,
    .43+Math.cos(phase*2)*.009*walk-coil*.085-thrust*.035-spent*.025+hurt*.035-death*.20,
    (-coil*.035+thrust*.13-spent*.015)*activity,
  );
  r.body.rotation.set(-coil*.065+thrust*.115+spent*.055-hurt*.11,Math.sin(phase)*walk*.018,hurt*.12+death*.48);
  // The rear membrane lifts and unfolds during recovery. Its pale, unarmoured
  // surface is the same readable target that directional damage rewards.
  r.rear.position.z=-.41-coil*.025+spent*.035;
  r.rear.rotation.set(Math.sin(time*3.5+d.phase)*.018+coil*.13+spent*.29-death*.15,Math.sin(phase-.8)*walk*.04,Math.sin(time*7)*spent*.015);
  for(const leg of r.legs) {
    // Alternating tripods keep three feet in support at a time. The front pair
    // spread and grip before a rush; the shell does not simply skate forward.
    const gait=phase+(leg.index%2)*Math.PI+(leg.side===1?Math.PI:0);
    const step=Math.sin(gait)*walk*activity;
    const lift=Math.max(0,Math.cos(gait))*walk*activity;
    const fore=leg.index===0?1:0, rear=leg.index===2?1:0;
    leg.upper.rotation.y=-leg.side*(step*.27+coil*(fore?.16:-.06)+spent*(fore?.12:-.09));
    leg.upper.rotation.z=leg.side*(lift*.20+coil*.34+spent*(fore?.18:.12)+death*.55);
    leg.upper.rotation.x=step*.07+coil*(fore?-.10:.04)-spent*rear*.09;
    leg.lower.rotation.z=-leg.side*(lift*.28+coil*.16+spent*.08+death*.85);
    leg.lower.rotation.x=step*.10-coil*fore*.07;
    leg.lower.rotation.y=0;
  }
  if(stunned) {
    r.body.position.y-=.045;
    r.body.rotation.x+=.09;
    r.rear.rotation.x+=.25;
    for(const leg of r.legs)leg.upper.rotation.z+=leg.side*.15;
  }
  // Pitching the foreplate into a rush must not bury the front claws. A small
  // support-height correction follows the articulated feet, not a world box.
  let lowest=Infinity;
  for(const leg of r.legs)for(const tip of [0,1]) {
    supportPoint.set(leg.side*(tip?.12:.16),tip?-.30:-.29,tip?.16:.10)
      .applyQuaternion(leg.lower.quaternion).add(leg.lower.position)
      .applyQuaternion(leg.upper.quaternion).add(leg.upper.position)
      .applyQuaternion(r.body.quaternion).add(r.body.position);
    lowest=Math.min(lowest,supportPoint.y-.03);
  }
  r.body.position.y+=Math.max(0,-lowest)*(1-death);
}

export function disposeBridleshellResources() {
  const seen=new Set();
  for(const group of templates.values())group.traverse(object=>{
    if(object.geometry&&!seen.has(object.geometry)){seen.add(object.geometry);object.geometry.dispose();}
  });
  templates.clear();
}
