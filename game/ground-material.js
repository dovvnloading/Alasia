import * as THREE from './vendor/three.module.js';

// Seamless, deterministic noise; the broad terrain colours still come from vertices.
// The colour texture is linear and close to white so it does not flatten the
// intentional colour contrast between setts, silt, repaired stone and field clay.
function hash(x,z,seed) {
  let v = Math.imul(x+seed,0x9e3779b1) ^ Math.imul(z-seed,0x85ebca77);
  v = Math.imul(v^(v>>>16),0x7feb352d);
  v = Math.imul(v^(v>>>15),0x846ca68b);
  return ((v^(v>>>16))>>>0)/4294967295;
}
function noise(u,v,period,seed) {
  const x=u*period,z=v*period,ix=Math.floor(x),iz=Math.floor(z);
  const wrap=n=>((n%period)+period)%period;
  const blend=t=>t*t*(3-2*t);
  const a=blend(x-ix),b=blend(z-iz);
  const p=hash(wrap(ix),wrap(iz),seed),q=hash(wrap(ix+1),wrap(iz),seed);
  const r=hash(wrap(ix),wrap(iz+1),seed),s=hash(wrap(ix+1),wrap(iz+1),seed);
  return (p+(q-p)*a)*(1-b)+(r+(s-r)*a)*b;
}
const byte=v=>Math.round(Math.max(0,Math.min(1,v))*255);
export function sampleMineral(u,v) {
  const clouds=noise(u,v,5,31),grain=noise(u,v,23,72),grit=noise(u,v,71,12);
  const pitting=noise(u,v,121,58);
  const fracture=1-Math.min(1,Math.abs(noise(u,v,13,97)-.5)*19);
  const height=.43+clouds*.16+grain*.22+grit*.18-fracture*.16-pitting*.12;
  const color=.69+clouds*.12+grain*.10+grit*.085-fracture*.10-pitting*.035;
  return {color:byte(color),height:byte(height)};
}

export function buildMineralMaps(size=256) {
  const albedo=new Uint8Array(size*size*4),relief=new Uint8Array(size*size*4);
  for(let z=0;z<size;z++)for(let x=0;x<size;x++){
    const {color,height}=sampleMineral((x+.5)/size,(z+.5)/size),i=(z*size+x)*4;
    albedo[i]=albedo[i+1]=albedo[i+2]=color;
    relief[i]=relief[i+1]=relief[i+2]=height;
    albedo[i+3]=relief[i+3]=255;
  }
  return {albedo,relief,size};
}

function mineralTexture(bytes,size) {
  const t=new THREE.DataTexture(bytes,size,size,THREE.RGBAFormat);
  t.wrapS=t.wrapT=THREE.RepeatWrapping;
  t.minFilter=THREE.LinearMipmapLinearFilter;
  t.magFilter=THREE.LinearFilter;
  t.generateMipmaps=true;
  t.anisotropy=4;
  t.needsUpdate=true;
  return t;
}
export function createMineralMaterial(base,quality) {
  const {albedo,relief,size}=buildMineralMaps(quality==='balanced'?256:512);
  const mat=base.clone();
  mat.name='Marlbank mineral surface — mottling, grit, shallow relief';
  mat.map=mineralTexture(albedo,size);
  mat.roughnessMap=mat.map;
  mat.bumpMap=mineralTexture(relief,size);
  mat.bumpScale=quality==='balanced'?.035:.052;
  return mat;
}

// World metre UVs on horizontal and sloping faces, planar mapping on the
// steep landmass sides. No new geometry, no per-object texture allocations.
export function addMineralUVs(geometry,metres=4.8) {
  const p=geometry.attributes.position,n=geometry.attributes.normal;
  const uv=new Float32Array(p.count*2);
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    const vertical=Math.abs(n.getY(i))<.45;
    uv[i*2]=(vertical&&Math.abs(n.getX(i))>Math.abs(n.getZ(i))?z:x)/metres;
    uv[i*2+1]=(vertical?y:z)/metres;
  }
  geometry.setAttribute('uv',new THREE.BufferAttribute(uv,2));
}
