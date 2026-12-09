import * as THREE from './vendor/three.module.js';

// Original geometry; each surface is baked into a small number of vertex-coloured meshes.
const FACES = [
  { n:[1,0,0], c:0.84, v:[[1,-1,-1],[1,1,-1],[1,1,1],[1,-1,1]] },
  { n:[-1,0,0],c:0.79,v:[[-1,-1,1],[-1,1,1],[-1,1,-1],[-1,-1,-1]] },
  { n:[0,1,0],c:1,v:[[-1,1,1],[1,1,1],[1,1,-1],[-1,1,-1]] },
  { n:[0,-1,0],c:0.66,v:[[-1,-1,-1],[1,-1,-1],[1,-1,1],[-1,-1,1]] },
  { n:[0,0,1],c:0.92,v:[[1,-1,1],[1,1,1],[-1,1,1],[-1,-1,1]] },
  { n:[0,0,-1],c:0.76,v:[[-1,-1,-1],[-1,1,-1],[1,1,-1],[1,-1,-1]] }
];
const colorCache = new Map();
function rgb(hex) { if (!colorCache.has(hex)) colorCache.set(hex,new THREE.Color(hex)); return colorCache.get(hex); }
export function seeded(seed=52183) { let s=seed; return () => {s ^= s << 13;s ^= s >>> 17;s ^= s << 5;return (s>>>0)/4294967296;}; }
export const palette={ stone:0x858b8c, stoneLight:0xa3a6a2, stoneDark:0x59636a, mortar:0x646c6d, chalk:0xc8cac2, plaster:0xb6b8af, timber:0x6c6259, timberLight:0x8d8071, timberDark:0x464b4c, roof:0x515e6b, roofLight:0x78828a, rust:0x936c60, iron:0x3c454d, grass:0x6c766d, moss:0x737e72, leaf:0x69796d, leafLight:0x8c9688, reed:0x929081, earth:0x6c7071, cloth:0xa3a298, salt:0xd1d1c6 };
export class Batch {
  constructor(){this.positions=[];this.normals=[];this.colors=[];this.indices=[];this.sway=[];this.wind=0;this.count=0;}
  vertex(x,y,z,nx,ny,nz,color,m=1){this.positions.push(x,y,z);this.normals.push(nx,ny,nz);this.sway.push(this.wind);const c=rgb(color);this.colors.push(c.r*m,c.g*m,c.b*m);return this.positions.length/3-1;}
  box(x,y,z,w,h,d,color,angle=0,shade=1){
    const cs=Math.cos(angle),sn=Math.sin(angle),off=this.positions.length/3;
    for(const f of FACES){ const nx=f.n[0]*cs+f.n[2]*sn,nz=-f.n[0]*sn+f.n[2]*cs;for(const v of f.v){const vx=v[0]*w/2,vz=v[2]*d/2;this.vertex(x+vx*cs+vz*sn,y+v[1]*h/2,z-vx*sn+vz*cs,nx,f.n[1],nz,color,f.c*shade);} }
    for(let i=0;i<6;i++){const p=off+i*4;this.indices.push(p,p+1,p+2,p,p+2,p+3);}this.count++;return this;
  }
  triangle(a,b,c,color,shade=1){ const aa=new THREE.Vector3(...a),bb=new THREE.Vector3(...b),cc=new THREE.Vector3(...c),n=bb.clone().sub(aa).cross(cc.clone().sub(aa)).normalize();const i=this.positions.length/3;for(const p of [a,b,c])this.vertex(...p,n.x,n.y,n.z,color,shade);this.indices.push(i,i+1,i+2); }
  quad(a,b,c,d,color,shade=1){this.triangle(a,b,c,color,shade);this.triangle(a,c,d,color,shade);}
  // Tapered four-sided flagstone: exposed sides, no hidden bottom face.
  slab(x,y,z,w,d,color,rand,angle=0,h=.085){
    const cs=Math.cos(angle),sn=Math.sin(angle),corners=[[-1,-1],[-1,1],[1,1],[1,-1]].map(([sx,sz])=>{const xx=sx*(w/2-rand()*.012),zz=sz*(d/2-rand()*.010);return [x+xx*cs+zz*sn,y,z-xx*sn+zz*cs];});
    this.quad(...corners,color);for(let i=0;i<4;i++){const a=corners[i],b=corners[(i+1)%4];this.quad([a[0],y-h,a[2]],[b[0],y-h,b[2]],b,a,color,.70+i*.045);}this.count++;
  }
  cylinder(x,y,z,rt,rb,h,color,segments=10){
    for(let i=0;i<segments;i++){const a=i/segments*Math.PI*2,b=(i+1)/segments*Math.PI*2;
      this.quad([x+Math.sin(a)*rb,y-h/2,z+Math.cos(a)*rb],[x+Math.sin(b)*rb,y-h/2,z+Math.cos(b)*rb],[x+Math.sin(b)*rt,y+h/2,z+Math.cos(b)*rt],[x+Math.sin(a)*rt,y+h/2,z+Math.cos(a)*rt],color,.91);
      this.triangle([x,y+h/2,z],[x+Math.sin(a)*rt,y+h/2,z+Math.cos(a)*rt],[x+Math.sin(b)*rt,y+h/2,z+Math.cos(b)*rt],color,1);
      this.triangle([x,y-h/2,z],[x+Math.sin(b)*rb,y-h/2,z+Math.cos(b)*rb],[x+Math.sin(a)*rb,y-h/2,z+Math.cos(a)*rb],color,.7);
    }
  }
  beam(a,b,width,depth,color){
    const av=new THREE.Vector3(...a),bv=new THREE.Vector3(...b),mid=av.clone().add(bv).multiplyScalar(.5),dir=bv.clone().sub(av),length=dir.length(),q=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),dir.normalize()),off=this.positions.length/3;
    for(const f of FACES){const n=new THREE.Vector3(...f.n).applyQuaternion(q);for(const p of f.v){const v=new THREE.Vector3(p[0]*width/2,p[1]*length/2,p[2]*depth/2).applyQuaternion(q).add(mid);this.vertex(v.x,v.y,v.z,n.x,n.y,n.z,color,f.c);} }
    for(let i=0;i<6;i++){let p=off+i*4;this.indices.push(p,p+1,p+2,p,p+2,p+3);}this.count++;
  }
  mesh(name,material,cast=true){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(this.positions,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(this.normals,3));g.setAttribute('color',new THREE.Float32BufferAttribute(this.colors,3));g.setAttribute('aSway',new THREE.Float32BufferAttribute(this.sway,1));g.setIndex(this.indices);g.computeBoundingSphere();const m=new THREE.Mesh(g,material);m.name=name;m.castShadow=cast;m.receiveShadow=true;this.positions=null;this.normals=null;this.colors=null;this.indices=null;this.sway=null;return m;}
}
export function rope(batch,a,b,sag=.18,color=0xa29b80,steps=12){let last=a;for(let i=1;i<=steps;i++){const t=i/steps,p=[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t-Math.sin(t*Math.PI)*sag,a[2]+(b[2]-a[2])*t];batch.beam(last,p,.032,.032,color);last=p;}}
export function crate(batch,x,y,z,size=.85,rotation=0){
  const cs=Math.cos(rotation),sn=Math.sin(rotation),put=(dx,dy,dz,w,h,d,c)=>batch.box(x+dx*cs+dz*sn,y+dy,z-dx*sn+dz*cs,w,h,d,c,rotation);
  put(0,size*.48,0,size,size*.95,size,palette.timberDark);
  for(let i=0;i<5;i++){const p=(i-2)*size*.192;put(p,size*.5,size*.506,size*.18,size*.86,.04,i%2?palette.timberLight:palette.timber);put(size*.506,size*.5,p,.04,size*.86,size*.18,palette.timber);put(p,size*.98,0,size*.18,.05,size*.94,palette.timberLight);}
  for(const f of [-1,1])for(const s of [-1,1]){put(s*size*.42,size*.5,f*size*.54,size*.075,size,.055,palette.timberLight);put(0,size*(s===1?.9:.15),f*size*.54,size,.075,.065,palette.timberLight);}
  for(const f of [-1,1])for(const s of [-1,1])put(s*size*.42,size*.9,f*size*.575,.055,.055,.018,palette.iron);
  put(0,size*.5,size*.555,size*.45,size*.30,.015,0xb1aa8e);
  put(0,size*.5,size*.57,size*.22,size*.025,.012,0x645f51);
}
export function barrel(batch,x,y,z,r=.45,h=1.1){
  const rows=7,segments=12;
  for(let row=0;row<rows;row++){const t=(row+.5)/rows,rr=r*(.81+Math.sin(t*Math.PI)*.19);for(let i=0;i<segments;i++){const a=i/segments*Math.PI*2;batch.box(x+Math.sin(a)*rr,y+(row+.5)*h/rows,z+Math.cos(a)*rr,r*.53,h/rows*.97,.085,i%3===0?palette.timberLight:palette.timber,a);}}
  for(const t of [.14,.80])batch.cylinder(x,y+h*t,z,r*(.85+Math.sin(t*Math.PI)*.18)+.025,r*(.85+Math.sin(t*Math.PI)*.18)+.025,.075,palette.iron,12);
  batch.cylinder(x,y+h-.035,z,r*.80,r*.80,.07,palette.timberLight,12);
  for(let i=-2;i<=2;i++)batch.box(x+i*r*.28,y+h+.006,z,.018,.014,Math.sqrt(Math.max(0,r*r*.6-i*i*r*r*.078))*2,palette.timberDark);
  batch.box(x+.12,y+h+.019,z+.09,.12,.035,.12,palette.timberDark);
}
export function sacks(batch,x,y,z,count=3){for(let i=0;i<count;i++){const xx=x+(i%2)*.46,yy=y+Math.floor(i/2)*.46,zz=z+(i%3)*.06;batch.box(xx,yy+.24,zz,.46,.48,.57,i%2?0xa6a18a:0xb8b199);batch.box(xx,yy+.49,zz,.31,.08,.39,0xa49c83);batch.box(xx,yy+.55,zz,.15,.06,.16,0x8c836e);batch.box(xx,yy+.25,zz+.291,.03,.36,.015,0x898673);}}
export function lantern(batch,x,y,z){batch.box(x,y+.1,z,.27,.05,.27,palette.iron);batch.box(x,y+.35,z,.2,.46,.2,0xd4b38b);for(const a of [-1,1])for(const b of [-1,1])batch.box(x+a*.12,y+.35,z+b*.12,.035,.5,.035,palette.iron);batch.box(x,y+.62,z,.32,.09,.32,palette.iron);batch.box(x,y+.70,z,.18,.08,.18,palette.iron);batch.box(x,y+.78,z,.06,.12,.06,palette.iron);}
export function stoneWall(batch,x,z,length,height,alongZ=false,ground=0,rand=seeded(2)){
  for(let row=0;row<Math.ceil(height/.38);row++){const offset=row%2*.47;for(let col=-length/2;col<length/2;col+=.91){const p=col+.44+offset;if(p>length/2)continue;batch.box(x+(alongZ?0:p),ground+row*.38+.19,z+(alongZ?p:0),alongZ?.48:.88,.35,alongZ?.88:.48,rand()>.7?palette.stoneLight:palette.stone,0,.91+rand()*.09);}}
  for(let p=-length/2+.5;p<length/2;p+=.96)batch.box(x+(alongZ?0:p),ground+height+.09,z+(alongZ?p:0),alongZ?.65:.94,.18,alongZ?.94:.65,palette.stoneLight);
}

export function quilt(batch,x,y,z,w=1.2,d=.72,color=0x987668,folded=true){
  const rows=folded?3:1;for(let row=0;row<rows;row++){batch.box(x,y+.045+row*.073,z,w-row*.025,.065,d,color);for(let i=-w/2+.1;i<w/2;i+=.19)batch.box(x+i,y+.081+row*.073,z+d/2+.007,.027,.018,.025,0xb5ad96);}
  for(let i=0;i<4;i++)for(let j=0;j<3;j++)if((i+j)%2===0)batch.box(x+(i-1.5)*w/4,y+rows*.073+.012,z+(j-1)*d/3,w*.235,.014,d*.30,color===0x987668?0xa28a78:0x919c8e);
  batch.box(x,y+rows*.073+.023,z,.035,.014,d+.02,0xb5ad96);
}
export function fishBasket(batch,x,y,z,r=.36){
  batch.cylinder(x,y+.05,z,r*.75,r*.75,.09,0x6c705e,12);
  for(let row=0;row<8;row++){const rr=r*(.77+row*.033),yy=y+.1+row*.048;for(let i=0;i<14;i++){const a=i/14*Math.PI*2,b=(i+1)/14*Math.PI*2;batch.beam([x+Math.cos(a)*rr,yy,z+Math.sin(a)*rr],[x+Math.cos(b)*rr,yy,z+Math.sin(b)*rr],.028,.028,row%2?0x9e9a7f:0x868b70);}}
  for(let i=0;i<10;i++){const a=i/10*Math.PI*2;batch.beam([x+Math.cos(a)*r*.76,y+.05,z+Math.sin(a)*r*.76],[x+Math.cos(a)*r,y+.47,z+Math.sin(a)*r],.025,.028,0xa4a080);}
  for(let i=0;i<4;i++){const xx=x+(i-1.5)*.11,zz=z+(i%2)*.13-.08;batch.box(xx,y+.37,zz,.08,.07,.33,i%2?0xa0ada6:0xb7bdb1,.3);batch.box(xx-.045,y+.38,zz-.19,.12,.032,.09,0x849590,.3);batch.box(xx+.04,y+.40,zz+.11,.012,.018,.018,0x3f4b47);}
}
export function ropeCoil(batch,x,y,z,r=.35){for(let ring=0;ring<4;ring++){const rr=r-ring*.055;let last=[x+rr,y+.04+ring*.008,z];for(let i=1;i<=28;i++){const a=i/28*Math.PI*2,p=[x+Math.cos(a)*rr,y+.04+ring*.008,z+Math.sin(a)*rr];batch.beam(last,p,.036,.034,ring%2?0xa4a18a:0x918f77);last=p;}}rope(batch,[x+r,y+.055,z],[x+r+.45,y+.05,z+.35],0,0xa4a18a,5);}
