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
  player: { cloth: '#677785', shade: '#3f4a57', trim: '#d7d0c0', scarf: '#a66e5c', skin: '#bd967e', hair: '#433d3c', leather: '#685144', trousers: '#4d515b', metal: '#b5bdc1' },
  siv: { cloth: '#8b6c5c', shade: '#615047', trim: '#cfc1a9', scarf: '#a16a56', skin: '#ba9278', hair: '#694939', leather: '#5e4b41', trousers: '#58616e', metal: '#a2aaa9' },
  ada: { cloth: '#827887', shade: '#585362', trim: '#c9bdaf', scarf: '#b1a59c', skin: '#c0a08b', hair: '#d1cbc3', leather: '#6a554d', trousers: '#5a5561', metal: '#9c9fa4' },
  worker: { cloth: '#a19a87', shade: '#736c61', trim: '#cdc5b4', scarf: '#7a6a64', skin: '#af8b71', hair: '#655046', leather: '#605048', trousers: '#626b75', metal: '#a1a8a9' },
  drowned: { cloth: '#747c83', shade: '#4d5963', trim: '#b7b4a7', scarf: '#8d6d61', skin: '#a7a49d', hair: '#555152', leather: '#64534b', trousers: '#515b65', metal: '#aeb6b8' },
  warden: { cloth: '#687280', shade: '#414d5b', trim: '#c3c0b3', scarf: '#927361', skin: '#b1aaa1', hair: '#747478', leather: '#705b4d', trousers: '#4d5762', metal: '#b6bcc1' },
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
    const s=this.step, occupancy=this.cells;
    const shaded=[1,.88,.76,.64];
    for (const [i,j,k,c] of this.cells.values()) {
      for (const face of boxFaces) {
        const [nx,ny,nz]=face.n;
        if (occupancy.has(`${i+nx},${j+ny},${k+nz}`)) continue;
        // Each exposed corner samples the two neighbouring faces and diagonal.
        // The creases between cloth folds, plates and fingers remain legible
        // under soft overcast light without another material or render pass.
        const axes=nx!==0?[1,2]:ny!==0?[0,2]:[0,1];
        const ao=face.p.map(p=>{
          const a=[i+nx,j+ny,k+nz], b=a.slice(), diagonal=a.slice();
          const u=p[axes[0]]===0?-1:1, v=p[axes[1]]===0?-1:1;
          a[axes[0]]+=u; b[axes[1]]+=v;
          diagonal[axes[0]]+=u; diagonal[axes[1]]+=v;
          const sideA=occupancy.has(a.join(','))?1:0;
          const sideB=occupancy.has(b.join(','))?1:0;
          const corner=occupancy.has(diagonal.join(','))?1:0;
          return shaded[sideA&&sideB?3:sideA+sideB+corner];
        });
        const order=ao[0]+ao[2]>ao[1]+ao[3]?[0,1,3,1,2,3]:[0,1,2,0,2,3];
        for (const corner of order) {
          const p=face.p[corner];
          positions.push((i+p[0])*s,(j+p[1])*s,(k+p[2])*s);
          normals.push(nx,ny,nz);
          const light=face.light*ao[corner];
          colors.push(c.r*light,c.g*light,c.b*light);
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
    mesh.userData.cornerOcclusion=true;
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
    // The rust neck wrap and chalk survey roll remain identifiable from the
    // rear three-quarter play camera, above a deliberately darker blue coat.
    s.ellipsoid(0,.606,-.025,.145,.055,.15,p.scarf,.03)
      .box(-.09,.56,-.185,.12,.11,.055,p.scarf)
      .box(0,.44,-.326,.21,.045,.035,p.scarf)
      .box(.07,.435,-.35,.045,.07,.025,p.trim);
    for(let j=0;j<4;j++) {
      s.box(.095,.23+j*.045,-.314,.055,.025,.025,p.cloth)
        .box(-.09,.485,-.322+j*.022,.025,.055,.025,p.leather);
    }
    s.box(.21,-.14,-.08,.035,.12,.14,p.scarf)
      .box(.21,-.09,-.08,.045,.025,.12,p.trim);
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
      // The Keeper carries a worn counterweight and an asymmetric cable yoke,
      // preserving the silhouette of a worker inside the burden.
      for(let i=0;i<5;i++) {
        s.box(-.29+i*.055,.59,-.455,.035,.055,.08,p.leather)
          .box(-.29+i*.055,.25,-.455,.035,.055,.08,p.leather);
      }
      s.box(.27,.39,-.445,.075,.36,.08,p.scarf)
        .box(.28,.32,-.497,.04,.16,.035,p.trim)
        .box(-.30,.64,-.29,.07,.20,.07,'#858e99');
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
    .taper(0,-.255,.015,.155,.15,.18,.19,.18,p.leather)
    .box(0,-.19,0,.18,.065,.21,p.shade)
    .box(0,-.26,.107,.125,.035,.03,p.trim);
  if(kind==='drowned'||kind==='warden') {
    s.box(.08,-.24,.02,.05,.17,.13,p.metal);
  }
  return s.mesh('lowerLegSurface');
}

function makeFoot(p,kind,seed) {
  const s=new Sculpt(.03,seed);
  s.taper(0,-.035,.015,.16,.15,.11,.20,.18,p.leather)
    .box(0,-.005,.107,.125,.035,.03,p.trim)
    .taper(0,-.075,.065,.18,.18,.13,.35,.29,p.leather)
    .box(0,-.128,.065,.20,.045,.36,p.shade)
    .box(0,-.072,.212,.13,.055,.045,p.trim);
  if(kind==='drowned'||kind==='warden')s.box(-.065,-.035,.12,.07,.09,.05,p.metal);
  return s.mesh('bootSurface');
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

function makeScarf(p,seed) {
  const s=new Sculpt(.025,seed);
  s.shape([-.09,-.32,-.045,.10,.025,.045],p.scarf,(x,y,z)=>{
    const width=.073+(y+.32)*.045;
    return Math.abs(x+Math.sin(y*7)*.012)<width && Math.abs(z+Math.sin(y*6)*.015)<.026 &&
      (y>-.25 || x<.025+(y+.25)*.32);
  },.035);
  s.box(-.045,-.13,-.037,.025,.21,.025,p.leather)
    .box(.045,-.235,-.03,.025,.045,.025,p.trim);
  return s.mesh('scarfSurface');
}

function buildTemplate(kind, variant) {
  const p=palette[kind]||palette.player, seed=17+variant*131;
  const actor=new THREE.Group(); actor.name=`alasia-${kind}`;
  const body=joint('body',actor,0,.94,0);
  const chest=joint('chest',body,0,.15,0);
  const torso=makeTorso(p,kind,seed); torso.position.y=-.15; chest.add(torso);
  const head=joint('head',chest,0,.51,0); head.add(makeHead(p,kind,seed+1));
  if(kind==='player') {
    const scarf=joint('scarf',chest,-.075,.405,-.19);
    scarf.add(makeScarf(p,seed+37));
  }
  for(const side of [-1,1]) {
    const arm=joint(side===-1?'armL':'armR',chest,side*.30,.40,0);
    arm.add(makeUpperArm(p,kind,side,seed+3));
    const forearm=joint(side===-1?'forearmL':'forearmR',arm,0,-.30,0);
    forearm.add(makeForearm(p,kind,side,seed+7));
    const leg=joint(side===-1?'legL':'legR',body,side*.14,-.02,0);
    leg.add(makeThigh(p,kind,seed+side+12));
    const shin=joint(side===-1?'shinL':'shinR',leg,0,-.43,0);
    shin.add(makeLowerLeg(p,kind,seed+side+18));
    const foot=joint(side===-1?'footL':'footR',shin,0,-.34,0);
    foot.add(makeFoot(p,kind,seed+side+20));
    if(side===1) {
      const tool=joint('tool',forearm,0,-.32,.04); tool.rotation.z=kind==='player'?-.46:-.13;
      tool.add(makeTool(p,kind,seed+21));
    }
  }
  // Thirteen shared surfaces per human, including independent ankle/boot
  // surfaces. The Shorer has one additional articulated scarf.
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
  for(const name of ['body','chest','head','armL','armR','forearmL','forearmR','legL','legR','shinL','shinR','footL','footR','tool','scarf']) {
    rig[name]=actor.getObjectByName(name);
  }
  const scale=options.scale ?? (kind==='warden'?1.37:kind==='ada'?.95:1);
  actor.scale.setScalar(scale);
  actor.userData={kind,rig,phase:variant*1.7+(kind==='player'?0:2.3),lastAttack:0,attackClock:0,deathProgress:0,walkCycle:variant*1.7,walkWeight:0,height:2.0*scale};
  actor.userData.animate=(dt,time,state={})=>animateCharacter(actor,dt,time,state);
  if(options.position)actor.position.copy(options.position);
  animateCharacter(actor,0,0,{});
  return actor;
}

const clamp01=n=>Math.max(0,Math.min(1,Number(n)||0));
const mix=(a,b,t)=>a+(b-a)*t;
const smooth=t=>{t=clamp01(t);return t*t*(3-2*t);};
const DOWN=new THREE.Vector3(0,-1,0), UP=new THREE.Vector3(0,1,0);
const ik={
  direction:new THREE.Vector3(),bend:new THREE.Vector3(),elbow:new THREE.Vector3(),
  upper:new THREE.Vector3(),lower:new THREE.Vector3(),target:new THREE.Vector3(),
  pole:new THREE.Vector3(),foot:new THREE.Vector3(),tool:new THREE.Vector3(),
  upperQ:new THREE.Quaternion(),lowerQ:new THREE.Quaternion(),inverse:new THREE.Quaternion(),
  toolQ:new THREE.Quaternion(),rollQ:new THREE.Quaternion(),bodyInverse:new THREE.Quaternion(),
};

/** Two-bone articulation. Targets and elbow/knee poles are in parent space. */
function solveLimb(upper,lower,target,pole,lengthA,lengthB,amount=1) {
  ik.direction.copy(target).sub(upper.position);
  const distance=Math.max(.012,Math.min(lengthA+lengthB-.002,ik.direction.length()));
  if(ik.direction.lengthSq()<.000001)ik.direction.set(0,-1,0);
  ik.direction.normalize();
  const projection=(lengthA*lengthA-lengthB*lengthB+distance*distance)/(2*distance);
  const rise=Math.sqrt(Math.max(0,lengthA*lengthA-projection*projection));
  ik.bend.copy(pole).sub(upper.position);
  ik.bend.addScaledVector(ik.direction,-ik.bend.dot(ik.direction));
  if(ik.bend.lengthSq()<.000001)ik.bend.set(0,0,1);
  ik.bend.normalize();
  ik.elbow.copy(upper.position).addScaledVector(ik.direction,projection).addScaledVector(ik.bend,rise);
  ik.upper.copy(ik.elbow).sub(upper.position).normalize();
  ik.lower.copy(upper.position).addScaledVector(ik.direction,distance).sub(ik.elbow).normalize();
  ik.upperQ.setFromUnitVectors(DOWN,ik.upper);
  ik.lowerQ.setFromUnitVectors(DOWN,ik.lower);
  ik.inverse.copy(ik.upperQ).invert();
  ik.lowerQ.premultiply(ik.inverse);
  upper.quaternion.slerp(ik.upperQ,amount);
  lower.quaternion.slerp(ik.lowerQ,amount);
}

// Authored poses use hand positions and a hammer direction, instead of rotating
// a single rigid arm. The elbow follows its pole while the wrist keeps the
// striking face coherent. Feet stay planted independently of the upper body.
const READY={
  origin:[0,.925,0],body:[.025,0,0],chest:[.015,0,0],head:[-.04,0,0],
  footL:[-.18,.045,.10],footR:[.18,.045,-.06],
  handL:[-.34,-.14,.11],poleL:[-.65,.08,.18],
  handR:[.38,-.15,.12],poleR:[.76,.02,.02],
  hammer:[.48,.87,.08],roll:0,grip:0,
};
const pose=p=>({...READY,...p});
const frame=(at,p)=>[at,pose(p)];
const STRIKES=[
  // A compact right-to-left working stroke, driven first by the planted hip.
  [frame(0,{}),frame(.29,{
    origin:[-.035,.89,-.035],body:[-.025,.10,.025],chest:[-.03,.38,.035],head:[.01,-.25,-.02],
    footL:[-.20,.045,.18],footR:[.20,.045,-.15],
    handR:[.55,.15,-.13],poleR:[.83,.12,-.20],hammer:[.83,.39,-.40],
    handL:[-.34,.02,.24],poleL:[-.66,.05,.08],
  }),frame(.36,{
    origin:[.025,.88,.08],body:[.11,-.13,-.035],chest:[.04,-.24,-.02],head:[-.12,.22,0],
    footL:[-.20,.045,.24],footR:[.20,.045,-.15],
    handR:[.29,-.015,.46],poleR:[.68,.02,.22],hammer:[-.10,.05,1],
    handL:[-.42,-.01,.15],poleL:[-.70,-.03,.04],
  }),frame(.60,{
    origin:[-.035,.88,.07],body:[.09,-.16,-.045],chest:[.10,-.38,-.06],head:[-.12,.27,.02],
    footL:[-.20,.045,.24],footR:[.20,.045,-.15],
    handR:[.025,-.025,.34],poleR:[.47,-.07,.27],hammer:[-.89,-.12,.43],
    handL:[-.40,.06,-.07],poleL:[-.66,.04,-.18],
  }),frame(.82,{
    origin:[-.015,.90,.015],chest:[.035,-.11,0],
    handR:[.25,-.12,.25],poleR:[.62,-.06,.14],hammer:[-.25,.60,.76],
  }),frame(1,{})],
  // The return blow travels the opposite arc, with a clear weight transfer.
  [frame(0,{}),frame(.29,{
    origin:[-.035,.88,.005],body:[.025,-.12,-.035],chest:[.04,-.34,-.045],head:[-.06,.28,.02],
    footL:[-.21,.045,.14],footR:[.21,.045,-.18],
    handR:[.015,.04,.25],poleR:[.45,-.04,.25],hammer:[-.87,.18,.46],
    handL:[-.35,.13,.09],poleL:[-.65,.04,-.08],
  }),frame(.36,{
    origin:[.03,.87,.075],body:[.09,.10,.02],chest:[.03,.22,.04],head:[-.08,-.22,0],
    footL:[-.21,.045,.16],footR:[.21,.045,-.13],
    handR:[.29,.01,.46],poleR:[.67,.04,.26],hammer:[.16,.06,.99],
    handL:[-.20,.13,.32],poleL:[-.62,-.02,.11],
  }),frame(.60,{
    origin:[.045,.89,.035],body:[.065,.18,.035],chest:[.035,.37,.07],head:[-.07,-.31,-.02],
    footL:[-.21,.045,.16],footR:[.21,.045,-.13],
    handR:[.56,.08,.20],poleR:[.80,.04,.03],hammer:[.91,.13,.40],
    handL:[-.16,.12,.29],poleL:[-.63,-.01,.17],
  }),frame(.83,{
    origin:[.01,.91,0],chest:[.015,.12,0],handR:[.43,-.08,.18],hammer:[.72,.54,.44],
  }),frame(1,{})],
  // Two hands lift the head over the shoulder, then drive it into the shore.
  [frame(0,{}),frame(.29,{
    origin:[0,.90,-.035],body:[-.075,.035,0],chest:[-.11,.08,.025],head:[.05,-.08,0],
    footL:[-.21,.045,.21],footR:[.23,.045,-.18],
    handR:[.20,.76,.035],poleR:[.76,.38,-.18],hammer:[-.10,.86,-.50],grip:1,
    handL:[.06,.61,.04],poleL:[-.59,.40,-.16],
  }),frame(.36,{
    origin:[0,.82,.10],body:[.18,-.025,0],chest:[.20,-.035,0],head:[-.21,.03,0],
    footL:[-.22,.045,.28],footR:[.23,.045,-.18],
    handR:[.14,.08,.43],poleR:[.66,-.06,.17],hammer:[-.04,-.54,.84],grip:1,
    handL:[.025,.005,.40],poleL:[-.54,-.02,.16],
  }),frame(.60,{
    origin:[-.015,.79,.095],body:[.20,-.04,-.02],chest:[.26,-.04,.01],head:[-.23,.06,0],
    footL:[-.22,.045,.28],footR:[.23,.045,-.18],
    handR:[.12,.13,.36],poleR:[.61,-.13,.20],hammer:[-.03,-.79,.61],grip:1,
    handL:[-.035,-.09,.30],poleL:[-.49,-.10,.16],
  }),frame(.83,{
    origin:[-.01,.865,.025],body:[.08,0,0],chest:[.08,0,0],head:[-.09,0,0],
    handR:[.30,-.12,.20],hammer:[.40,.56,.73],grip:.25,
  }),frame(1,{})],
];
const RELEASE=[frame(0,{}),frame(.29,{
  origin:[0,.84,-.075],body:[-.11,0,0],chest:[-.16,0,0],head:[.08,0,0],
  footL:[-.28,.045,.20],footR:[.28,.045,-.20],
  handR:[.22,.79,-.025],poleR:[.80,.40,-.21],hammer:[-.02,.91,-.41],grip:1,
  handL:[-.035,.65,-.005],poleL:[-.72,.39,-.22],
}),frame(.36,{
  origin:[0,.72,.11],body:[.22,0,0],chest:[.25,0,0],head:[-.24,0,0],
  footL:[-.28,.045,.27],footR:[.28,.045,-.20],
  handR:[.13,.14,.37],poleR:[.62,-.15,.19],hammer:[0,-.88,.47],grip:1,
  handL:[-.07,-.06,.33],poleL:[-.55,-.15,.16],
}),frame(.62,{
  origin:[0,.73,.07],body:[.20,0,0],chest:[.23,0,0],head:[-.19,0,0],
  footL:[-.28,.045,.27],footR:[.28,.045,-.20],
  handR:[.13,.14,.34],poleR:[.63,-.17,.17],hammer:[0,-.89,.45],grip:1,
  handL:[-.075,-.075,.29],poleL:[-.57,-.13,.16],
}),frame(.84,{
  origin:[0,.85,.01],body:[.075,0,0],chest:[.10,0,0],head:[-.09,0,0],
  handR:[.27,-.12,.19],hammer:[.3,.53,.79],grip:.25,
}),frame(1,{})];
const BRACE=pose({
  origin:[-.035,.82,-.025],body:[.08,.045,-.035],chest:[.10,.15,-.025],head:[-.15,-.18,.01],
  footL:[-.23,.045,.26],footR:[.23,.045,-.21],
  handL:[-.17,.23,.43],poleL:[-.66,.02,.20],
  handR:[.40,-.12,.12],poleR:[.76,-.02,-.10],hammer:[.68,.67,-.30],
});
const STAGGER=pose({
  origin:[.035,.77,-.065],body:[.19,-.13,.09],chest:[.21,-.16,.08],head:[.15,.10,-.10],
  footL:[-.22,.045,.18],footR:[.24,.045,-.20],
  handL:[-.40,-.08,.17],poleL:[-.75,-.12,.10],
  handR:[.36,-.17,.13],poleR:[.75,-.06,.01],hammer:[.70,-.50,.50],
});

function samplePose(clip,progress) {
  let index=0;
  while(index<clip.length-2&&progress>clip[index+1][0])index++;
  const [start,a]=clip[index], [end,b]=clip[index+1];
  const t=smooth((progress-start)/(end-start)), result={};
  for(const key of Object.keys(READY)) {
    result[key]=Array.isArray(a[key])?a[key].map((v,i)=>mix(v,b[key][i],t)):mix(a[key],b[key],t);
  }
  return result;
}

function applyPose(r,p,amount,feet) {
  r.body.position.lerp(ik.target.fromArray(p.origin),amount);
  for(const name of ['body','chest','head']) {
    r[name].rotation.set(
      mix(r[name].rotation.x,p[name][0],amount),
      mix(r[name].rotation.y,p[name][1],amount),
      mix(r[name].rotation.z,p[name][2],amount),
    );
  }
  for(const side of ['R','L']) {
    const foot=feet[side];
    for(let i=0;i<3;i++)foot[i]=mix(foot[i],p[`foot${side}`][i],amount);
    ik.target.fromArray(p[`hand${side}`]);
    if(side==='L'&&p.grip>0) {
      ik.tool.fromArray(p.hammer).normalize();
      ik.elbow.fromArray(p.handR).addScaledVector(ik.tool,-.18);
      ik.elbow.x-=.035;
      ik.target.lerp(ik.elbow,p.grip);
    }
    solveLimb(r[`arm${side}`],r[`forearm${side}`],ik.target,ik.pole.fromArray(p[`pole${side}`]),.30,.32,amount);
  }
  ik.tool.fromArray(p.hammer).normalize();
  ik.toolQ.setFromUnitVectors(UP,ik.tool);
  ik.rollQ.setFromAxisAngle(UP,p.roll);
  ik.toolQ.multiply(ik.rollQ);
  ik.inverse.copy(r.armR.quaternion).multiply(r.forearmR.quaternion).invert();
  ik.toolQ.premultiply(ik.inverse);
  r.tool.quaternion.slerp(ik.toolQ,amount);
}

/**
 * Animation timing stays with gameplay. attack is progress 0..1, with contact
 * around .36; combo selects cross-stroke, backhand or overhead (0..2).
 * heavy, bracing and perfectBrace select authored worker poses. Enemy callers
 * may supply attackKind, phase, enemyState, windupProgress and recoveryProgress.
 * dodgeDirection, when supplied, is actor-local {x,z}. All fields are optional.
 */
export function animateCharacter(actor,dt,time,state={}) {
  const data=actor.userData, r=data.rig;
  if(!r)return;
  dt=Math.max(0,Math.min(.1,Number(dt)||0));
  time=Number.isFinite(Number(time))?Number(time):0;
  const speed=clamp01(state.speed), held=data.kind==='drowned'||data.kind==='warden';
  data.walkWeight=mix(data.walkWeight,speed,dt>0?1-Math.exp(-dt*12):1);
  data.walkCycle+=dt*(held?6.7:8.7)*(.22+data.walkWeight*.78);
  const walk=data.walkWeight, phase=data.walkCycle+data.phase;
  const stride=Math.sin(phase)*walk, breathe=Math.sin(time*2.1+data.phase);
  let attack=clamp01(state.attack);
  if(typeof state.attack==='boolean') {
    if(state.attack&&!data.lastAttack)data.attackClock=.56;
    data.lastAttack=state.attack;
    data.attackClock=Math.max(0,data.attackClock-dt);
    attack=data.attackClock>0?1-data.attackClock/.56:0;
  }
  if(state.enemyState==='windup')attack=.025+clamp01(state.windupProgress)*.265;
  // Contact can switch gameplay to recovery immediately. Let the strike finish
  // visibly before holding the spent pose for the remaining recovery window.
  if(state.enemyState==='recover'&&(attack===0||attack>=.62)) {
    attack=.62+.38*smooth((clamp01(state.recoveryProgress)-.22)/.78);
  }
  const dodge=clamp01(state.dodge), hurt=clamp01(state.hurt), brace=state.bracing?1:0;
  data.deathProgress=Math.min(1,Math.max(0,data.deathProgress+(state.dead?dt*2.65:-dt*6)));
  const fall=data.deathProgress;
  r.body.position.set(Math.sin(phase)*walk*.026,.925+Math.cos(phase*2)*walk*.023+breathe*.006,0);
  r.body.rotation.set(.035+walk*.09+(held?.07:0),0,-stride*.026);
  r.chest.rotation.set(held?.075:0,-stride*.06,stride*.025);
  r.head.rotation.set(-walk*.065+(held?.07:0),Math.sin(time*.7+data.phase)*.055*(1-walk),held?.055:0);
  r.armL.rotation.set(-stride*.43-.10,0,-.10);
  r.armR.rotation.set(stride*.19-.14,0,.12);
  r.forearmL.rotation.set(-.16-Math.max(0,stride)*.15,0,0);
  r.forearmR.rotation.set(-.27-Math.max(0,-stride)*.08,0,0);
  r.tool.rotation.set(.11+stride*.06,0,data.kind==='player'?-.46:-.15);
  const strideLength=held?.24:.31, lift=held?.085:.14;
  const feet={
    L:[-.165,.045+Math.max(0,-Math.sin(phase))*lift*walk,Math.cos(phase)*strideLength*walk],
    R:[.165,.045+Math.max(0,Math.sin(phase))*lift*walk,-Math.cos(phase)*strideLength*walk],
  };
  if(attack>0&&attack<1) {
    const kind=state.attackKind;
    const combo=Math.max(0,Math.min(2,Math.floor(Number(state.combo)||0)));
    const clip=state.heavy||kind==='slam'?RELEASE:kind==='overhead'?STRIKES[2]:kind==='sweep'?STRIKES[1]:STRIKES[held?0:combo];
    const amount=smooth(attack/.065)*(1-smooth((attack-.93)/.07));
    const authored=samplePose(clip,attack);
    if(held&&(kind==='overhead'||kind==='slam')) {
      // The Keeper's larger striking face has a lower edge; adjust the grip
      // height so its heavy impact meets the same ground plane as the Shorer.
      const clearance=(data.kind==='warden'?.17:.08)*smooth((attack-.29)/.07)*(1-smooth((attack-.68)/.18));
      authored.handR[1]+=clearance;
      authored.handL[1]+=clearance;
    }
    applyPose(r,authored,amount,feet);
    if(held) {
      r.chest.rotation.x+=.07;
      r.head.rotation.x+=.045;
      // In the second phase the harness shakes while its wearer holds still.
      if(Number(state.phase)>=2&&state.enemyState==='windup') {
        r.chest.rotation.z+=Math.sin(time*31)*.012*clamp01(state.windupProgress);
      }
    }
  } else if(brace) {
    applyPose(r,BRACE,1,feet);
    const perfect=clamp01(state.perfectBrace);
    r.body.position.z-=perfect*.06;
    r.chest.rotation.x-=perfect*.09;
    r.head.rotation.x+=perfect*.045;
  }
  if(dodge>0) {
    const dx=Math.max(-1,Math.min(1,Number(state.dodgeDirection?.x)||0));
    const dz=Math.max(-1,Math.min(1,Number(state.dodgeDirection?.z)||1));
    const evade=pose({
      origin:[dx*.08,.70,-.035],body:[.30*dz,0,-dx*.22],chest:[.10,dx*.13,0],head:[-.21,0,0],
      footL:[-.22,.045,.28],footR:[.24,.055,-.31],
      handL:[-.23,.04,.27],poleL:[-.64,-.02,.14],
      handR:[.38,-.11,.08],poleR:[.76,-.03,-.10],hammer:[.73,.34,-.59],
    });
    applyPose(r,evade,dodge,feet);
  }
  if(state.enemyState==='stagger')applyPose(r,STAGGER,.95,feet);
  if(data.kind==='ada'&&attack===0) {
    r.body.rotation.x+=.065;
    r.armR.rotation.x=-.17+stride*.08;
    r.forearmR.rotation.x=-.18;
    r.head.rotation.x-=.045;
  }
  r.body.rotation.x-=hurt*.12;
  r.body.rotation.z+=hurt*.065;
  r.chest.rotation.x-=hurt*.11;
  r.head.rotation.x-=hurt*.08;
  // Solve the feet after the weight shift. A crouch bends the knees instead of
  // pushing the boots through the paving, and a stride has a distinct swing.
  ik.bodyInverse.copy(r.body.quaternion).invert();
  for(const side of ['L','R']) {
    ik.foot.fromArray(feet[side]);
    ik.foot.y+=.105;
    ik.foot.sub(r.body.position).applyQuaternion(ik.bodyInverse);
    ik.pole.set(side==='L'?-.18:.18,-.28,.65);
    solveLimb(r[`leg${side}`],r[`shin${side}`],ik.foot,ik.pole,.43,.34);
    ik.inverse.copy(r.body.quaternion).multiply(r[`leg${side}`].quaternion).multiply(r[`shin${side}`].quaternion).invert();
    ik.rollQ.setFromAxisAngle(UP,side==='L'?-.045:.045);
    r[`foot${side}`].quaternion.copy(ik.inverse).multiply(ik.rollQ);
  }
  if(r.scarf) {
    r.scarf.rotation.set(-.13-Math.sin(time*4.2+phase)*(.025+walk*.065)-dodge*.30,-stride*.12,Math.sin(time*3.5)*.035-stride*.08);
  }
  // Collapse only the rig; gameplay exclusively owns the actor world transform.
  if(fall>0) {
    r.body.position.y=mix(r.body.position.y,.235,fall);
    r.body.position.z+=fall*.22;
    r.body.rotation.x=mix(r.body.rotation.x,1.43,fall);
    r.body.rotation.z+=fall*.14;
    r.chest.rotation.x+=fall*.16;
    r.head.rotation.x+=fall*.22;
    r.armL.rotation.z-=fall*.65;
    r.armR.rotation.z+=fall*.50;
    r.legL.rotation.x-=fall*.34;
    r.legR.rotation.x+=fall*.20;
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
