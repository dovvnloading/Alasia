import * as THREE from './vendor/three.module.js';

/**
 * Original, articulated voxel sculpts for the Marlbank field prototype.
 *
 * Voxels are a modelling medium here: small, exposed faces are combined into
 * one vertex-coloured surface per articulated part. No per-voxel scene nodes,
 * downloaded characters, texture requests, or block-world proportions.
 */
const CLOTH = new THREE.MeshStandardMaterial({
  vertexColors: true, roughness: 0.94, metalness: 0.035, flatShading: true,
});
const IRON = new THREE.MeshStandardMaterial({
  vertexColors: true, roughness: 0.72, metalness: 0.24, flatShading: true,
});
const templates = new Map();
const palette = {
  player: { cloth: '#6b7479', shade: '#434c54', trim: '#cdc9bb', scarf: '#986e60', skin: '#bd967e', hair: '#49433f', leather: '#625346', trousers: '#555955', metal: '#a0a7a2' },
  siv: { cloth: '#887665', shade: '#5e6059', trim: '#c0b9a2', scarf: '#9b6d5d', skin: '#ba9278', hair: '#6b4d3e', leather: '#615247', trousers: '#565e63', metal: '#888b87' },
  ada: { cloth: '#817a81', shade: '#5e5964', trim: '#c3bab0', scarf: '#aaa298', skin: '#c0a08b', hair: '#c5c1b7', leather: '#6a594e', trousers: '#66616a', metal: '#8e8d87' },
  worker: { cloth: '#a5a08b', shade: '#73796a', trim: '#c7c3b2', scarf: '#767b71', skin: '#af8b71', hair: '#655346', leather: '#60534a', trousers: '#63696a', metal: '#898e89' },
  drowned: { cloth: '#6e736c', shade: '#4c5754', trim: '#a3a799', scarf: '#817363', skin: '#9f9d8e', hair: '#5b5a50', leather: '#5c564b', trousers: '#555f59', metal: '#a1a79c' },
  warden: { cloth: '#636c6a', shade: '#414d4e', trim: '#a8ada2', scarf: '#7e7567', skin: '#a6a89a', hair: '#72776a', leather: '#686355', trousers: '#505b59', metal: '#9ea59e' },
};

const boxFaces = [
  { n: [1, 0, 0], p: [[1,0,1],[1,0,0],[1,1,0],[1,1,1]], light: 0.91 },
  { n: [-1, 0, 0], p: [[0,0,0],[0,0,1],[0,1,1],[0,1,0]], light: 0.78 },
  { n: [0, 1, 0], p: [[0,1,1],[1,1,1],[1,1,0],[0,1,0]], light: 1.08 },
  { n: [0, -1, 0], p: [[0,0,0],[1,0,0],[1,0,1],[0,0,1]], light: 0.66 },
  { n: [0, 0, 1], p: [[0,0,1],[1,0,1],[1,1,1],[0,1,1]], light: 1.0 },
  { n: [0, 0, -1], p: [[1,0,0],[0,0,0],[0,1,0],[1,1,0]], light: 0.84 },
];

function hash(x, y, z, seed = 1) {
  const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + seed * 33.3) * 43758.5453;
  return n - Math.floor(n);
}

class Sculpt {
  constructor(step = 0.04, seed = 1) {
    this.step = step;
    this.seed = seed;
    this.cells = new Map();
  }

  paint(i, j, k, color, variation = 0.055) {
    const c = new THREE.Color(color);
    c.multiplyScalar(1 + (hash(i,j,k,this.seed) - 0.5) * variation * 2);
    this.cells.set(`${i},${j},${k}`, [i, j, k, c]);
  }

  shape(bounds, color, inside = () => true, variation = 0.055) {
    const s = this.step;
    const [x0,y0,z0,x1,y1,z1] = bounds;
    for (let i = Math.floor(x0/s); i < Math.ceil(x1/s); i++) {
      for (let j = Math.floor(y0/s); j < Math.ceil(y1/s); j++) {
        for (let k = Math.floor(z0/s); k < Math.ceil(z1/s); k++) {
          const x=(i+.5)*s, y=(j+.5)*s, z=(k+.5)*s;
          if (x>=x0 && x<=x1 && y>=y0 && y<=y1 && z>=z0 && z<=z1 && inside(x,y,z)) {
            this.paint(i,j,k,color,variation);
          }
        }
      }
    }
    return this;
  }

  box(x,y,z,w,h,d,color,variation) {
    return this.shape([x-w/2,y-h/2,z-d/2,x+w/2,y+h/2,z+d/2],color,undefined,variation);
  }

  ellipsoid(x,y,z,rx,ry,rz,color,variation) {
    return this.shape([x-rx,y-ry,z-rz,x+rx,y+ry,z+rz], color,
      (a,b,c) => ((a-x)/rx)**2 + ((b-y)/ry)**2 + ((c-z)/rz)**2 <= 1, variation);
  }

  taper(x,y,z,w0,w1,h,d0,d1,color) {
    return this.shape([x-Math.max(w0,w1)/2,y-h/2,z-Math.max(d0,d1)/2,x+Math.max(w0,w1)/2,y+h/2,z+Math.max(d0,d1)/2],color,
      (a,b,c) => {
        const t=(b-y+h/2)/h, w=w0+(w1-w0)*t, d=d0+(d1-d0)*t;
        const nx=Math.abs(a-x)/(w/2), nz=Math.abs(c-z)/(d/2);
        return nx <= 1 && nz <= 1 && nx + nz < 1.64;
      });
  }

  mesh(name, material = CLOTH) {
    const positions=[], normals=[], colors=[];
    const order=[0,1,2,0,2,3], s=this.step;
    for (const [i,j,k,c] of this.cells.values()) {
      for (const face of boxFaces) {
        const [nx,ny,nz]=face.n;
        if (this.cells.has(`${i+nx},${j+ny},${k+nz}`)) continue;
        for (const corner of order) {
          const p=face.p[corner];
          positions.push((i+p[0])*s,(j+p[1])*s,(k+p[2])*s);
          normals.push(nx,ny,nz);
          colors.push(c.r*face.light,c.g*face.light,c.b*face.light);
        }
      }
    }
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geometry.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
    geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    geometry.computeBoundingSphere();
    const mesh=new THREE.Mesh(geometry,material);
    mesh.name=name; mesh.castShadow=true; mesh.receiveShadow=true;
    mesh.userData.voxels=this.cells.size;
    return mesh;
  }
}

function joint(name, parent, x=0,y=0,z=0) {
  const group=new THREE.Group(); group.name=name; group.position.set(x,y,z); parent.add(group); return group;
}

function makeHead(p, kind, seed) {
  const s=new Sculpt(.025,seed);
  // Jaw, cheek, brow and temples are individually shaped, never a cube head.
  s.ellipsoid(0,.207,.005,.143,.19,.125,p.skin,.035)
    .taper(0,.112,.025,.15,.23,.12,.13,.19,p.skin)
    .ellipsoid(-.141,.205,0,.033,.053,.028,p.skin)
    .ellipsoid(.141,.205,0,.033,.053,.028,p.skin)
    .box(0,.213,.132,.048,.08,.048,p.skin)
    .box(0,.178,.143,.073,.027,.044,p.skin)
    .box(-.069,.25,.119,.05,.025,.027,'#c0b2a0',.015)
    .box(.069,.25,.119,.05,.025,.027,'#c0b2a0',.015)
    .box(-.068,.25,.139,.024,.026,.018,'#343b3c',0)
    .box(.068,.25,.139,.024,.026,.018,'#343b3c',0)
    .box(-.067,.278,.118,.074,.024,.033,p.hair)
    .box(.067,.278,.118,.074,.024,.033,p.hair)
    .box(0,.134,.12,.075,.019,.026,'#957263',.015);
  s.shape([-.15,.235,-.14,.15,.412,.12],p.hair,(x,y,z)=>
    (x/.15)**2+((y-.223)/.19)**2+((z+.015)/.14)**2<=1.1 && (z<.08 || y>.327+Math.max(0,x)*.14));
  // Offset locks break up a smooth helmet silhouette.
  s.box(-.095,.327,.09,.065,.075,.055,p.hair)
    .box(-.128,.25,-.015,.03,.15,.12,p.hair)
    .box(.13,.25,-.015,.03,.13,.105,p.hair);
  if (kind==='siv') {
    s.ellipsoid(0,.345,-.008,.164,.10,.15,p.scarf)
      .box(0,.303,.002,.325,.05,.275,'#7f584b')
      .box(.07,.405,-.025,.10,.055,.10,p.scarf);
  }
  if (kind==='ada') {
    s.ellipsoid(0,.225,-.138,.10,.10,.075,p.hair)
      .box(0,.14,.13,.075,.018,.023,'#927c71')
      .box(-.092,.205,.11,.045,.02,.02,'#ae9684')
      .box(.092,.205,.11,.045,.02,.02,'#ae9684')
      .box(-.08,.286,.124,.075,.025,.027,p.hair)
      .box(.08,.286,.124,.075,.025,.027,p.hair);
  }
  if (kind==='drowned' || kind==='warden') {
    s.box(-.075,.25,.144,.027,.027,.025,'#d1cec0')
      .box(.075,.25,.144,.027,.027,.025,'#d1cec0')
      .box(.11,.175,.11,.05,.12,.04,'#bcc0ae')
      .box(.135,.23,.08,.04,.06,.05,'#c8c8b8')
      .box(-.06,.31,.12,.1,.035,.05,'#939d90');
    if (kind==='warden') {
      s.box(0,.35,.105,.27,.05,.07,p.metal)
        .box(0,.39,-.005,.1,.1,.25,p.metal)
        .box(-.16,.25,-.01,.06,.20,.09,p.metal)
        .box(.16,.25,-.01,.06,.20,.09,p.metal);
    }
  }
  return s.mesh('headSurface');
}

function makeTorso(p,kind,seed) {
  const held=kind==='drowned'||kind==='warden', player=kind==='player';
  const s=new Sculpt(.035,seed);
  s.taper(0,.34,0,.39,.53,.50,.27,.32,p.cloth)
    .ellipsoid(0,.52,-.005,.275,.13,.175,p.cloth)
    .taper(0,.05,0,.43,.40,.17,.28,.29,p.shade)
    .box(0,.11,0,.46,.08,.32,p.leather)
    .box(0,.11,.18,.09,.075,.045,p.metal)
    .box(0,.11,.201,.038,.032,.02,p.leather)
    .box(0,.67,0,.16,.14,.15,p.skin)
    .taper(0,.605,.008,.24,.20,.10,.26,.22,p.trim)
    .box(0,.59,.17,.14,.07,.055,p.scarf);
  // Waxed-coat hem panels, seams and folds. Front slit preserves the legs.
  for (const side of [-1,1]) {
    s.taper(side*.135,-.06,-.005,.24,.18,.29,.29,.26,p.cloth)
      .box(side*.19,.34,.156,.036,.30,.037,p.shade)
      .box(side*.1,.32,.165,.125,.035,.032,p.trim)
      .box(side*.11,.27,.174,.12,.09,.036,p.shade)
      .box(side*.11,.25,.196,.11,.055,.03,p.cloth)
      .box(side*.18,-.06,.151,.035,.21,.032,p.shade)
      .box(side*.07,-.075,.151,.035,.19,.032,p.trim);
    // Tiny steel fasteners in chalk canvas shoulder binding.
    s.box(side*.24,.55,.02,.075,.06,.31,p.trim)
      .box(side*.245,.55,.182,.036,.035,.03,p.metal);
  }
  s.box(0,.35,.18,.035,.34,.035,p.trim);
  for (let i=0;i<4;i++) s.box(.035,.22+i*.09,.199,.025,.025,.02,p.metal);
  // Shoulder strap descends across chest, with a genuine satchel at the hip.
  for (let i=0;i<10;i++) s.box(-.19+i*.037,.56-i*.045,.18,.065,.05,.04,p.leather);
  s.box(.258,.03,-.015,.13,.245,.23,p.leather)
    .box(.258,.12,.005,.15,.055,.255,p.trim)
    .box(.275,.055,.123,.045,.11,.035,p.leather)
    .box(.28,.02,.145,.045,.045,.025,p.metal);
  if (player) {
    // Survey roll, two sprung brace stakes and the collar of the worker's rig.
    s.box(0,.33,-.225,.31,.37,.14,p.leather)
      .box(0,.48,-.23,.34,.065,.17,p.trim)
      .box(0,.20,-.305,.24,.055,.035,p.shade)
      .box(-.155,.37,-.302,.04,.32,.035,p.trim)
      .box(.155,.37,-.302,.04,.32,.035,p.trim);
    for(const side of [-1,1]) {
      s.box(side*.18,.33,-.28,.055,.62,.055,p.metal)
        .box(side*.18,.65,-.28,.12,.06,.09,p.trim)
        .box(side*.18,.03,-.28,.09,.09,.07,p.shade);
    }
    s.box(-.185,.36,.209,.11,.115,.05,p.metal)
      .box(-.185,.36,.24,.065,.068,.02,'#d1cdbb')
      .box(-.185,.36,.255,.025,.045,.02,p.shade);
  } else if(kind==='ada') {
    // A thick irregular shawl wraps the upper arms and slopes across the back.
    s.shape([-.34,.31,-.24,.34,.65,.23],p.cloth,(x,y,z)=>
      Math.abs(x)>.19 && y<.65-Math.abs(x)*.37 || z<-.14 && y>.36);
    s.box(0,.51,-.22,.53,.2,.07,p.shade)
      .box(-.24,.44,.18,.12,.28,.08,p.trim);
    for(let i=0;i<5;i++)s.box(-.3+i*.12,.33,-.22,.035,.11,.05,p.trim);
  } else if(kind==='worker'||kind==='siv') {
    s.taper(0,.17,.185,.34,.25,.54,.045,.05,kind==='worker'?p.shade:p.trim)
      .box(0,.31,.226,.20,.12,.035,p.cloth)
      .box(0,.39,.232,.20,.035,.035,p.trim);
    for(let i=0;i<3;i++)s.box(-.08+i*.08,.27,.251,.025,.09,.025,p.leather);
  }
  if(held) {
    // The damaged load harness leaves a human silhouette visible underneath.
    for(const side of [-1,1]) {
      s.box(side*.21,.32,.20,.08,.50,.09,p.metal)
        .box(side*.22,.31,-.22,.08,.58,.10,p.metal)
        .box(side*.22,.55,0,.11,.11,.50,p.metal)
        .box(side*.21,.41,.26,.09,.055,.04,'#c5c7b7');
      for(let i=0;i<3;i++)s.box(side*.22,.20+i*.14,.252,.035,.035,.03,p.trim);
    }
    s.box(0,.20,.215,.53,.08,.08,p.metal)
      .box(0,.45,-.26,.57,.10,.11,p.metal)
      .box(-.13,.51,.21,.12,.12,.10,'#b0b4a3')
      .box(-.21,.58,.13,.15,.11,.10,'#c5c5b2')
      .box(.22,.10,.22,.09,.11,.08,'#b7bcaa');
    if(kind==='warden') {
      s.box(0,.42,-.35,.61,.35,.16,p.shade)
        .box(0,.47,-.46,.42,.19,.12,p.metal)
        .box(-.30,.64,-.13,.21,.22,.35,p.metal)
        .box(.30,.64,-.13,.21,.22,.35,p.metal)
        .box(-.33,.72,-.05,.16,.08,.21,p.trim)
        .box(.33,.72,-.05,.16,.08,.21,p.trim);
    }
  }
  return s.mesh('torsoSurface');
}

function makeUpperArm(p,kind,side,seed) {
  const s=new Sculpt(.035,seed);
  s.ellipsoid(side*.01,-.12,0,.105,.20,.12,p.cloth)
    .taper(0,-.21,0,.16,.20,.18,.17,.21,p.cloth)
    .box(0,-.265,0,.17,.045,.19,p.shade)
    .box(side*.095,-.05,0,.055,.18,.18,p.trim)
    .box(side*.125,-.05,.035,.025,.09,.08,p.shade);
  if(kind==='warden'||kind==='drowned') {
    s.box(side*.09,-.08,-.015,.10,.22,.27,p.metal)
      .box(side*.12,-.12,.1,.08,.10,.09,'#b4b9a6');
  }
  return s.mesh(`upperArmSurface${side}`);
}

function makeForearm(p,kind,side,seed) {
  const s=new Sculpt(.03,seed);
  s.taper(0,-.13,.005,.13,.16,.28,.14,.18,p.cloth)
    .box(0,-.205,.005,.15,.08,.17,p.leather)
    .box(side*.073,-.205,.025,.035,.09,.12,p.metal)
    .box(0,-.262,.005,.13,.04,.15,p.trim)
    .ellipsoid(0,-.325,.015,.064,.075,.066,p.skin)
    .box(-side*.055,-.3,.045,.04,.065,.045,p.skin);
  if(kind==='player'&&side===-1) {
    // A compact working guard, not a fantasy knight's shield.
    s.taper(-.075,-.12,.03,.19,.23,.26,.13,.18,p.metal)
      .box(-.155,-.10,.035,.05,.21,.11,p.shade)
      .box(-.181,-.10,.035,.035,.13,.035,p.trim)
      .box(-.12,-.21,.10,.09,.045,.05,p.trim);
  }
  if(kind==='drowned'||kind==='warden') {
    s.box(side*.075,-.12,.015,.08,.24,.15,p.metal)
      .box(side*.105,-.18,.08,.06,.11,.06,'#b6bbac');
  }
  return s.mesh(`forearmSurface${side}`);
}

function makeThigh(p,kind,seed) {
  const s=new Sculpt(.035,seed);
  s.taper(0,-.205,0,.17,.23,.42,.19,.25,p.trousers)
    .box(.075,-.18,.055,.035,.24,.12,p.shade)
    .box(0,-.37,.09,.15,.10,.08,p.leather)
    .box(0,-.37,.135,.10,.055,.035,p.trim);
  return s.mesh('thighSurface');
}

function makeLowerLeg(p,kind,seed) {
  const s=new Sculpt(.03,seed);
  s.taper(0,-.13,0,.13,.17,.26,.15,.20,p.trousers)
    .taper(0,-.29,.015,.16,.15,.25,.20,.18,p.leather)
    .box(0,-.19,0,.18,.065,.21,p.shade)
    .box(0,-.26,.107,.125,.035,.03,p.trim)
    .box(0,-.33,.107,.125,.035,.03,p.trim)
    .taper(0,-.415,.065,.18,.18,.13,.35,.29,p.leather)
    .box(0,-.468,.065,.20,.045,.36,p.shade)
    .box(0,-.412,.212,.13,.055,.045,p.trim);
  if(kind==='drowned'||kind==='warden') {
    s.box(.08,-.28,.02,.05,.24,.13,p.metal)
      .box(-.065,-.35,.12,.07,.10,.05,'#a3ab9b');
  }
  return s.mesh('lowerLegSurface');
}

function makeTool(p,kind,seed) {
  const s=new Sculpt(.025,seed);
  if(kind==='ada') {
    s.box(0,-.34,0,.045,.83,.045,p.leather)
      .box(.05,.08,0,.14,.045,.055,p.leather)
      .box(0,-.74,0,.065,.045,.065,p.metal);
  } else if(kind==='siv') {
    // A short dock hook with an open, stepped iron crook.
    s.box(0,.12,0,.055,.48,.055,p.leather)
      .box(0,.39,0,.045,.14,.045,p.metal)
      .box(.075,.455,0,.16,.045,.045,p.metal)
      .box(.14,.41,0,.045,.11,.045,p.metal);
  } else if(kind==='worker') {
    s.box(0,.12,0,.045,.48,.045,p.leather)
      .box(0,.38,0,.30,.11,.12,p.metal);
  } else {
    s.box(0,.20,0,.065,.99,.065,p.leather)
      .box(0,.1,0,.085,.24,.085,p.shade)
      .box(0,-.29,0,.095,.055,.095,p.metal)
      .box(0,.64,0,.105,.12,.11,p.metal)
      .taper(0,.745,.025,.38,.46,.18,.24,.20,p.metal)
      .box(-.215,.75,.025,.075,.18,.24,p.shade)
      .box(.23,.75,.025,.075,.15,.21,p.trim)
      .box(0,.76,.155,.12,.11,.04,p.shade)
      .box(0,.76,.183,.055,.055,.025,p.trim)
      .box(-.015,.65,-.095,.30,.05,.14,p.shade)
      .box(.10,.62,-.09,.075,.12,.08,p.metal)
      .box(.10,.57,-.13,.20,.045,.15,p.metal);
    // The hinged bearing plate and notch marks make this a worker's implement.
    for(let i=0;i<3;i++)s.box(-.13+i*.075,.845,.025,.025,.025,.14,p.trim);
    if(kind==='warden') {
      s.box(0,.76,0,.61,.29,.31,p.metal)
        .box(-.28,.76,.04,.09,.32,.38,p.trim)
        .box(.28,.76,.04,.09,.32,.38,p.trim)
        .box(0,.91,0,.36,.07,.28,p.shade);
    }
    if(kind==='drowned') {
      s.box(-.10,.84,.10,.11,.09,.13,'#b0b6a4')
        .box(.15,.73,.16,.10,.12,.07,'#bec1ad');
    }
  }
  return s.mesh('toolSurface',IRON);
}

function buildTemplate(kind, variant) {
  const p=palette[kind]||palette.player, seed=17+variant*131;
  const actor=new THREE.Group(); actor.name=`alasia-${kind}`;
  const body=joint('body',actor,0,.94,0);
  body.add(makeTorso(p,kind,seed));
  const head=joint('head',body,0,.66,0); head.add(makeHead(p,kind,seed+1));
  for(const side of [-1,1]) {
    const arm=joint(side===-1?'armL':'armR',body,side*.30,.55,0);
    arm.add(makeUpperArm(p,kind,side,seed+3));
    const forearm=joint(side===-1?'forearmL':'forearmR',arm,0,-.30,0);
    forearm.add(makeForearm(p,kind,side,seed+7));
    const leg=joint(side===-1?'legL':'legR',body,side*.14,-.02,0);
    leg.add(makeThigh(p,kind,seed+side+12));
    const shin=joint(side===-1?'shinL':'shinR',leg,0,-.43,0);
    shin.add(makeLowerLeg(p,kind,seed+side+18));
    if(side===1) {
      const tool=joint('tool',forearm,0,-.32,.04); tool.rotation.z=kind==='player'?-.46:-.13;
      tool.add(makeTool(p,kind,seed+21));
    }
  }
  // Each character has eleven renderable surfaces, all authored locally.
  return actor;
}

/** Creates a human-scale actor. Uniform optional scaling preserves the rig. */
export function createCharacter(kind='player',options={}) {
  if(kind==='held')kind='drowned';
  if(!palette[kind])kind='player';
  const variant=Math.abs(Math.floor(options.variant||0))%4;
  const key=`${kind}:${variant}`;
  if(!templates.has(key))templates.set(key,buildTemplate(kind,variant));
  const actor=templates.get(key).clone(true);
  const rig={};
  for(const name of ['body','head','armL','armR','forearmL','forearmR','legL','legR','shinL','shinR','tool']) {
    rig[name]=actor.getObjectByName(name);
  }
  const scale=options.scale ?? (kind==='warden'?1.37:kind==='ada'?.95:1);
  actor.scale.setScalar(scale);
  actor.userData={kind,rig,phase:variant*1.7+(kind==='player'?0:2.3),lastAttack:0,attackClock:0,deathProgress:0,height:2.0*scale};
  actor.userData.animate=(dt,time,state={})=>animateCharacter(actor,dt,time,state);
  if(options.position)actor.position.copy(options.position);
  animateCharacter(actor,0,0,{});
  return actor;
}

const clamp01=n=>Math.max(0,Math.min(1,Number(n)||0));

/**
 * State accepts normalized speed / attack / dodge / hurt, plus dead boolean.
 * Attack may be an animation progress (0..1) or a boolean pulse. Numeric attack
 * values are directly posed, so the combat controller retains timing authority.
 */
export function animateCharacter(actor,dt,time,state={}) {
  const data=actor.userData, r=data.rig;
  if(!r)return;
  const speed=clamp01(state.speed), held=data.kind==='drowned'||data.kind==='warden';
  const phase=(time||0)*(held?7.2:9.4)+data.phase;
  const stride=Math.sin(phase)*speed, breathe=Math.sin((time||0)*2.1+data.phase);
  let attack=clamp01(state.attack);
  if(typeof state.attack==='boolean') {
    if(state.attack&&!data.lastAttack)data.attackClock=.5;
    data.lastAttack=state.attack;
    data.attackClock=Math.max(0,data.attackClock-(dt||0));
    attack=data.attackClock>0?1-data.attackClock/.5:0;
  }
  const dodge=clamp01(state.dodge), hurt=clamp01(state.hurt);
  const swing=attack>0?Math.sin(attack*Math.PI):0;
  const follow=attack>0?Math.sin(Math.min(1,attack*1.35)*Math.PI):0;
  const windup=attack>0?Math.sin(Math.min(1,attack*3)*Math.PI):0;
  data.deathProgress=Math.min(1,Math.max(0,data.deathProgress+(state.dead?(dt||0)*2.7:-(dt||0)*6)));
  const fall=data.deathProgress;
  r.body.position.y=.94+Math.abs(stride)*.035+breathe*.008-dodge*.23-fall*.50;
  r.body.position.z=-fall*.12;
  r.body.rotation.set(.035+speed*.07+dodge*.43+hurt*.15+fall*1.45, -swing*.42, -stride*.025+hurt*.07);
  r.head.rotation.set(-speed*.035+held*.10+fall*.24,Math.sin((time||0)*.7+data.phase)*.055*(1-speed),0);
  r.legL.rotation.set(stride*.57-dodge*.75,0,-.025);
  r.legR.rotation.set(-stride*.57+dodge*.5,0,.025);
  r.shinL.rotation.x=Math.max(0,-stride)*.67+dodge*.60;
  r.shinR.rotation.x=Math.max(0,stride)*.67+dodge*.40;
  r.armL.rotation.set(-stride*.38-swing*.50,-swing*.48,-.10-swing*.29);
  r.armR.rotation.set(stride*.30-.14-windup*1.12+follow*.89, swing*.32, .09-swing*.43);
  r.forearmL.rotation.set(-.16-swing*.65,0,0);
  r.forearmR.rotation.set(-.24-windup*.65+follow*.38,0,0);
  r.tool.rotation.x=.10-swing*.12;
  // Carry the Shorer's hammer outside the shoulder silhouette. At the shore
  // camera's rear three-quarter view, a vertical tool disappears into the coat.
  r.tool.rotation.z=(data.kind==='player'?-.46+swing*.33:-.13)-follow*.16;
  if(held) {
    r.body.rotation.x+=.09;
    r.armL.rotation.x-=.14;
    r.head.rotation.z=.065+Math.sin((time||0)*1.6)*.015;
  }
  if(data.kind==='ada') {
    r.body.rotation.x+=.075;
    r.armR.rotation.x=-.17+stride*.12;
    r.forearmR.rotation.x=-.18;
    r.head.rotation.x-=.045;
  }
  // Collapse the rig only; world transform is owned exclusively by gameplay.
  if(fall>0) {
    r.armL.rotation.z-=fall*.6;
    r.armR.rotation.z+=fall*.55;
    r.legL.rotation.x-=fall*.45;
    r.legR.rotation.x+=fall*.2;
  }
}

/** Geometry is intentionally shared between clones. Call only on app teardown. */
export function disposeCharacterResources() {
  const seen=new Set();
  for(const group of templates.values())group.traverse(object=>{
    if(object.geometry&&!seen.has(object.geometry)){seen.add(object.geometry);object.geometry.dispose();}
  });
  templates.clear();
  CLOTH.dispose(); IRON.dispose();
}

// Shared sculpting primitive for the original shore fauna; existing actor API
// remains unchanged. Its mesh() method combines exposed voxel faces.
export { Sculpt as VoxelSculpt };
