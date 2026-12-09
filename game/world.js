import * as THREE from './vendor/three.module.js';
import { addGroundDetail, addTerrainSkin, weatheredSettColor, terrainColor, addPlankWear, addTidalTraces, addDrainDeposits, addFieldRemnants, addWorkRemnants } from './ground-detail.js';
import { addHandSetPaving, mortarColor, soilDeposit, addCoastalBeds, addHarborVignettes, addPavingJoint, naturalTuft, addQuayCap, addQuayFace, addApronDetails, addLivingMargins } from './ground-landscape.js';
import { createMineralMaterial, addMineralUVs } from './ground-material.js';
import { Batch, seeded, palette as P, rope, crate, barrel, sacks, lantern, stoneWall, quilt, fishBasket, ropeCoil } from './world-art.js';

// Marlbank is an authored working shore. Coordinates stay in world metres; characters are ~2m tall.
const SHORE=[[-22,-32],[-14,-36],[-4,-37],[7,-35],[15,-31],[20,-23],[23,-11],[23,1],[20,11],[14,17],[5,19],[-6,19],[-15,17],[-19,10],[-21,1],[-24,-13],[-24,-24]];
const HOUSE_SITES=[[-10,5,6.3,5.1,3.7,0],[9.2,6.1,6.5,5.3,3.9,1],[-15,-14.4,6.5,5.8,4.0,2],[15,-14.6,5.7,5.3,3.5,3]];
const GROUND = (x,z) => z>=0 ? 0 : z<=-6 ? .8 : -z*.8/6;
function inside(x,z,poly=SHORE){let yes=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[i],b=poly[j];if((a[1]>z)!==(b[1]>z)&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])yes=!yes;}return yes;}
function fillShape(batch,poly,yFn,color){const vertices=poly.map(p=>new THREE.Vector2(p[0],p[1])),tris=THREE.ShapeUtils.triangulateShape(vertices,[]);for(const tri of tris){const [a,b,c]=tri.map(i=>[poly[i][0],yFn(poly[i][0],poly[i][1]),poly[i][1]]);batch.triangle(a,c,b,color);}}
function rock(batch,x,y,z,s,rand,color=P.stoneDark){
  // Split sedimentary shoulders have angular planes and thin ledges, rather than stacked cubes.
  const sides=7,angle=rand()*6.283,radii=Array.from({length:sides},()=>.42+rand()*.19),rings=[];
  for(let row=0;row<5;row++){const k=row/4,scale=1-k*.50,yy=y+s*(k*.82+(row===4?-.06:0)),ring=[];for(let i=0;i<sides;i++){const a=angle+i/sides*Math.PI*2;ring.push([x+Math.cos(a)*radii[i]*s*scale+k*s*.11,yy+(i%3)*s*.025,z+Math.sin(a)*radii[i]*s*scale]);}rings.push(ring);}
  for(let row=0;row<4;row++)for(let i=0;i<sides;i++){const j=(i+1)%sides;batch.quad(rings[row][j],rings[row][i],rings[row+1][i],rings[row+1][j],row===1?P.stoneDark:color,.79+row*.055+(i%3)*.025);}
  for(let i=1;i<sides-1;i++)batch.triangle(rings[4][0],rings[4][i+1],rings[4][i],color,1.04);
  if(s>.5){const yy=y+s*.69;batch.box(x+s*.09,yy,z,s*.32,.045*s,s*.2,P.stoneLight,angle,.92);}
}
function pathAt(x,z){return (z>2&&z<18&&x>-16.6&&x<15.1)||(Math.abs(x+Math.sin(z*.10)*1.5)<4.5&&z>-28&&z<10)||(x>-12&&x<0&&z>-8&&z<-3)||(x>2&&x<15&&z>-2&&z<3)||(x>-10&&x<11&&z>-31&&z<-19);}
function pavingMargin(x,z){
  const rect=(cx,cz,w,d)=>Math.min(w/2-Math.abs(x-cx),d/2-Math.abs(z-cz));
  let margin;
  if(z>2)margin=Math.max(rect(-.5,13.45,30,4.3),rect(-.5,17.45,29.5,2.1),rect(-10,9.45,8.1,4.4),rect(9.2,10.2,7.5,4.0),3.6-Math.abs(x+Math.sin(z*.1)*1.5));
  else if(z<-19)margin=Math.max(rect(0,-27.5,11.7,7.2),rect(-1,-23.5,17.3,6.5),3.8-Math.abs(x));
  else margin=Math.max(3.5-Math.abs(x+Math.sin(z*.1)*1.5),rect(-6.5,-5.5,11,3.6),rect(9,-.1,12,2.4));
  return margin+Math.sin(x*1.19+z*.39)*.22+Math.sin(z*1.71-x*.24)*.12;
}
function contactPatch(batch,x,z,w,d,color=0x5e6464,seed=0){
  const points=[];for(let i=0;i<9;i++){const a=i/9*Math.PI*2;let rr=.83+Math.sin(i*2.19+seed)*.14,xx=x+Math.cos(a)*w*.5*rr,zz=z+Math.sin(a)*d*.5*rr;for(let j=0;j<4&&!inside(xx,zz);j++){rr*=.65;xx=x+Math.cos(a)*w*.5*rr;zz=z+Math.sin(a)*d*.5*rr;}points.push([xx,zz]);}fillShape(batch,points,(xx,zz)=>GROUND(xx,zz)+.052,color);
}

function makeHouse(scene,material,colliders,occluders,x,z,w,d,h,rand,variant=0){
  const b=new Batch(),y=GROUND(x,z);colliders.push({x,z,w:w+.25,d:d+.25});
  b.box(x,y+.42,z,w+.18,.84,d+.18,P.stoneDark);
  for(let row=0;row<3;row++){for(let xx=-w/2+.36;xx<w/2;xx+=.72){const pos=xx+(row%2)*.28;if(pos>w/2-.15)continue;for(const side of [-1,1])b.box(x+pos,y+.16+row*.28,z+side*(d/2+.035),.67,.25,.14,rand()>.5?P.stone:P.stoneLight);}for(let zz=-d/2+.4;zz<d/2;zz+=.77)for(const side of [-1,1])b.box(x+side*(w/2+.04),y+.16+row*.28,z+zz,.14,.25,.70,P.stone);}
  const plaster=[P.plaster,0xa7aaa8,0xb8b9b1,0x969fa0][variant];b.box(x,y+.8+(h-.8)/2,z,w,h-.8,d,plaster);
  for(let i=0;i<65;i++){const xx=x+(rand()-.5)*(w-.3),zz=z+d/2+.012,yy=y+.88+rand()*(h-.95);b.box(xx,yy,zz,.08+rand()*.48,.05+rand()*.28,.025,rand()>.5?0x9ea4a0:0xc0c3bb);}
  for(const xx of [-w/2,0,w/2])for(const zz of [-d/2,d/2])b.box(x+xx,y+h/2,z+zz,.16,h+.1,.18,P.timberDark);
  for(const yy of [.82,h*.56,h])b.box(x,y+yy,z+d/2+.05,w+.13,.13,.17,P.timberDark);
  for(const side of [-1,1])b.box(x+side*w/2,y+h,z,.18,.20,d+.16,P.timberDark);
  const front=z+d/2+.10;
  b.box(x-.55,y+1.36,front,.94,2.02,.09,P.timberDark);
  for(let i=0;i<6;i++)b.box(x-.96+i*.164,y+1.32,front+.06,.145,1.91,.08,i%2?P.timber:P.timberLight);
  b.box(x-.55,y+2.39,front+.04,1.12,.16,.16,P.stoneLight);for(const side of [-1,1])b.box(x-.55+side*.56,y+1.36,front+.04,.13,2.05,.16,P.stoneLight);
  b.box(x-.25,y+1.37,front+.13,.06,.15,.06,P.iron);b.box(x-.55,y+.14,front+.36,1.44,.28,.75,P.stoneLight);
  const win=(wx,wz,side=false)=>{const yy=y+2.40;const put=(dx,dy,dz,ww,hh,dd,c)=>b.box(wx+dx,yy+dy,wz+dz,ww,hh,dd,c);
    if(!side){put(0,0,0,1.1,1.24,.11,P.timberDark);put(0,0,.07,.83,1.02,.03,variant===1?0x969b8e:0xc2b799);put(0,0,.1,.075,1.14,.04,P.timberDark);put(0,.05,.1,.97,.07,.04,P.timberDark);put(0,-.67,.06,1.27,.13,.28,P.timber);for(const ss of [-1,1]){put(ss*.79,0,.015,.43,1.27,.08,variant===1?0x78827b:0x7d8270);for(let ii=0;ii<5;ii++)put(ss*.79,-.48+ii*.23,.066,.4,.03,.025,P.timberDark);}}
    else{put(0,0,0,.11,1.2,1.05,P.timberDark);put(.06,0,0,.035,1.0,.83,0xb7b396);put(.09,0,0,.035,1.05,.06,P.timberDark);put(.09,0,0,.035,.06,.95,P.timberDark);put(.04,-.66,0,.3,.12,1.25,P.timber);}
  };
  win(x+w*.29,front+.02);if(w>6.7)win(x-w*.31,front+.02);win(x+w/2+.04,z+.55,true);
  // Gable courses and overlapping irregular shingles use a fine step, never unit-scale cubes.
  const pitch=[.50,.76,.72,.43][variant],over=.48,hw=w/2+over,peak=hw*pitch;
  for(let yy=.12;yy<peak;yy+=.18){const ww=(peak-yy)/pitch*2;for(const end of [-1,1])b.box(x,y+h+yy,z+end*d/2,ww,.18,.18,plaster);}
  for(const end of [-1,1]){b.beam([x-hw,y+h,z+end*(d/2+.25)],[x,y+h+peak,z+end*(d/2+.25)],.16,.19,P.timberDark);b.beam([x+hw,y+h,z+end*(d/2+.25)],[x,y+h+peak,z+end*(d/2+.25)],.16,.19,P.timberDark);}
  for(let sx=-hw+.18;sx<hw;sx+=.35){const yy=y+h+peak-Math.abs(sx)*pitch;for(let sz=-d/2-.45;sz<d/2+.45;sz+=.48){const variation=rand(),patch=variant===1&&sx>.7&&sz<.8&&sz>-.9,cc=patch?(variation>.7?0x9d8278:0x806b65):variant===3?(variation>.75?0x7f8685:0x616e71):(variation>.78?P.roofLight:P.roof);b.box(x+sx,yy+.055+(rand()-.5)*.025,z+sz+(Math.floor((sx+hw)/.35)%2)*.07,.37,.10,.52,cc,0,.92+rand()*.08);}}
  for(let zz=-d/2-.38;zz<d/2+.5;zz+=.45)b.box(x,y+h+peak+.14,z+zz,.40,.20,.43,P.roofLight);
  const cx=x+w*.29,cz=z-d*.16;for(let j=0;j<7;j++)b.box(cx,y+h+peak*.64+j*.25,cz,.6,.23,.65,j%3?P.stoneDark:P.stone);b.box(cx,y+h+peak*.64+1.68,cz,.82,.12,.86,P.stoneDark);b.box(cx,y+h+peak*.64+1.76,cz,.46,.08,.51,0x333b39);
  // Every building has its own working silhouette; additions stay over its solid footprint.
  if(variant===0){
    const zz=z+d/2+.13;for(let i=-4;i<=4;i++)b.box(x+i*.18,y+h+.52,zz,.13,.72,.10,P.timberDark);b.box(x,y+h+.12,zz,1.9,.11,.18,P.timberLight);b.box(x,y+h+.93,zz,1.9,.11,.18,P.timberLight);
    for(let row=0;row<4;row++)b.box(x+w/2+.11,y+.95+row*.20,z-.8,.09,.14,2.8,0x838e8e);
  }else if(variant===1){
    const zz=z+d/2+.17;for(let i=0;i<10;i++)b.box(x-.83+i*.185,y+h+.72,zz,.17,1.36,.13,i%3?P.timber:P.timberLight);for(const yy of [h+.17,h+1.28])b.box(x,y+yy,zz+.09,1.95,.10,.10,P.timberDark);
    b.beam([x-.86,y+h+.19,zz+.15],[x+.86,y+h+1.27,zz+.15],.09,.09,P.iron);b.box(x,y+h+1.63,zz+.33,.18,.18,1.14,P.timberDark);rope(b,[x,y+h+1.55,zz+.81],[x,y+h+.48,zz+.81],0,0x8b8c84,7);b.box(x,y+h+.43,zz+.81,.19,.12,.16,P.iron);
    for(let i=0;i<4;i++)b.box(x-w/2-.03,y+1.2+i*.48,z,.12,.12,d+.1,P.timberDark);
  }else if(variant===2){
    const tx=x-.55,tz=z-.50,ty=y+h+peak;for(const a of [-1,1])for(const c of [-1,1])b.box(tx+a*.54,ty+.48,tz+c*.54,.12,1.18,.12,P.timberDark);
    b.box(tx,ty+.03,tz,1.38,.15,1.36,P.stoneLight);for(let row=0;row<4;row++)for(const side of [-1,1])b.box(tx,ty+.25+row*.19,tz+side*.58,1.05,.09,.13,P.timber);for(let i=0;i<7;i++)b.box(tx,ty+1.13+(3-Math.abs(i-3))*.11,tz+(i-3)*.22,1.57,.13,.24,P.roof);
    b.box(tx,ty+1.65,tz,.07,.55,.07,P.iron);b.box(tx-.22,ty+1.84,tz,.56,.15,.04,P.iron);b.box(tx,ty+.55,tz,.33,.59,.33,P.iron);
    for(const end of [-1,1])for(let step=0;step<6;step++){const xx=x+end*(hw-.18-step*.49),yy=y+h+step*.49*pitch;b.box(xx,yy+.18,z+d/2+.24,.57,.32,.42,P.stoneLight);}
  }else{
    const ty=y+h+peak; b.box(x,ty+.18,z,1.3,.52,2.9,P.timberDark);for(let i=0;i<8;i++)for(const side of [-1,1])b.box(x+side*.68,ty+.20,z-1.21+i*.35,.08,.10,.27,P.stoneLight);b.box(x,ty+.53,z,1.65,.13,3.2,P.roofLight);
    b.box(x-w*.28,y+h+.70,z-d*.24,.65,2.15,.65,P.stoneDark);for(let row=0;row<8;row++)b.box(x-w*.28,y+h-.18+row*.27,z-d*.24,.70,.06,.71,P.mortar);b.box(x-w*.28,y+h+1.83,z-d*.24,.94,.15,.94,P.stoneLight);
  }
  for(const side of [-1,1]){b.box(x+side*(hw-.05),y+h-.04,z,.14,.15,d+.86,P.iron);b.box(x+side*(w/2+.12),y+h*.47,z-d*.36,.09,h*.92,.09,P.iron);for(let j=0;j<3;j++)b.box(x+side*(w/2+.14),y+.5+j*h*.28,z-d*.36,.14,.065,.15,P.timberDark);}
  // Repairs, salt blooms and a practical canopy give the buildings their working history.
  for(let i=0;i<20;i++)b.box(x+(rand()-.5)*(w-.4),y+.85+rand()*.4,front+.02,.10+rand()*.25,.04+rand()*.13,.025,P.chalk);
  const ax=x+w*.27,az=front+1.03;for(const side of [-1,1])b.box(ax+side*.94,y+1.37,az+.44,.09,2.74,.09,P.timberDark);
  for(let j=0;j<8;j++){const xx=ax-.9+j*.26,canopy=variant===1?(j%3?0x806c62:0x9b8478):(j%4===0?0x89938f:0xb0b3a8);b.box(xx,y+2.92,az-.1,.28,.08,1.63,canopy);b.box(xx,y+2.76,az+.72,.28,.3,.065,canopy);}
  lantern(b,x-w*.30,y+1.85,front+.24);
  const m=b.mesh('Marlbank house — plaster, framing and individual shingles',material);m.userData.occluder=true;scene.add(m);occluders.push(m);
  return {x,z,w,d,h};
}

function makeWillow(batch,x,z,scale,rand){
  const y=GROUND(x,z),height=3.3*scale;
  batch.wind=0;for(let i=0;i<7;i++){const k=i/7;batch.box(x+Math.sin(k*2.8)*.24*scale,y+(i+.5)*height/7,z+Math.sin(k*4)*.12*scale,(.45-k*.19)*scale,height/7*1.06,(.4-k*.16)*scale,i%2?0x5b605d:0x77776d);}
  const branches=[[-1.3,.4,.4],[1.15,.6,.3],[.2,.85,-1.3],[-.3,.7,1.15]];
  for(let j=0;j<branches.length;j++){const q=branches[j],cx=x+q[0]*scale,cz=z+q[2]*scale,cy=y+height+q[1]*scale;batch.wind=0;batch.beam([x+.2*scale,y+height*.66,z],[cx,cy,cz],.14*scale,.15*scale,0x5b605d);const rx=(1.65+rand()*.25)*scale,rz=(1.30+rand()*.3)*scale,ry=(.75+rand()*.35)*scale,step=.32*scale;
    for(let ix=-rx;ix<=rx;ix+=step)for(let iz=-rz;iz<=rz;iz+=step)for(let iy=-ry;iy<=ry;iy+=step){const dd=(ix*ix)/(rx*rx)+(iz*iz)/(rz*rz)+(iy*iy)/(ry*ry);if(dd>1||rand()<.18)continue;const edge=dd>.6,cc=iy>0?(rand()>.5?P.leafLight:0x7d8c80):rand()>.5?P.leaf:0x586e62;batch.wind=(edge?.045:.02)*scale;batch.box(cx+ix+(rand()-.5)*.14,cy+iy,cz+iz,step*(edge?.9:1.15),step*.76,step*(edge?.9:1.1),cc,0,.88+rand()*.12);}
    for(let k=0;k<5;k++){const a=k*1.33+j*.4,xx=cx+Math.cos(a)*rx*.8,zz=cz+Math.sin(a)*rz*.8,drop=(.7+rand())*scale;for(let p=0;p<drop;p+=.24*scale){batch.wind=(.035+p*.04)*scale;batch.box(xx+Math.sin(p*2)*.12*scale,cy-.1-p,zz,.18*scale,.25*scale,.23*scale,p>.6?0x7c8a7e:0x63796c);}}
  }
  batch.wind=.025;
}
function makeBoat(batch,x,z,rand,scale=1,moored=true){const by=-.43;
  for(let i=0;i<19;i++){const t=(i+.5)/19,zz=z+(t-.5)*6.5*scale,rr=Math.pow(Math.sin(t*Math.PI),.53)*1.5*scale;for(let row=0;row<5;row++){const yy=by+row*.22*scale,half=rr*(.60+row*.10);for(const s of [-1,1])batch.box(x+s*half,yy,zz,.18*scale,.20*scale,.36*scale,row===4?P.timberLight:row%2?0x676c64:0x535d58);}if(i>1&&i<17)batch.box(x,by+.17,zz,rr*1.43,.10,.32*scale,0x837a66);}
  for(let i=0;i<4;i++)batch.box(x,by+.72,z+(-1.55+i*1.05)*scale,2.26*scale,.12,.36*scale,P.timberLight);
  batch.box(x,by+.5,z-3.20*scale,.20,1.30,.24,P.timberDark);batch.box(x,by+.9,z-3.33*scale,.55,.15,.55,P.timberLight);
  for(const side of [-1,1]){batch.beam([x+side*.96,by+.72,z-.65],[x+side*2.22,by+.43,z+2.13],.07,.085,P.timberLight);batch.beam([x+side*2.18,by+.43,z+2.01],[x+side*2.48,by+.36,z+2.62],.20,.07,P.timber);}
  if(moored)rope(batch,[x-1.12,by+.85,z-2.0],[x-2.1,.55,z-3.8],.24);barrel(batch,x+.5,by+.22,z+.8,.3,.70);sacks(batch,x-.5,by+.23,z-1.45,2);
  // The ferry's broken heron figurehead retains only the carved foot from the manuscript.
  batch.box(x,by+1.08,z-3.37,.30,.20,.43,0x9a8b70);for(let i=-1;i<=1;i++)batch.box(x+i*.14,by+1.0,z-3.65,.09,.11,.43,0x9a8b70);
}
function makeDocks(batch,colliders,rand,floorDetail,deckRand){
  for(let z=16.0;z<22;z+=.29){batch.box(-10,.02,z,3.40,.17,.265,rand()>.5?P.timberLight:P.timber);addPlankWear(floorDetail,{x:-10,y:.105,z,length:3.4,width:.265,alongX:true,rand:deckRand});}
  for(const x of [-11.4,-8.6]){batch.box(x,-.3,19.0,.22,.4,6.3,P.timberDark);for(let z=16.3;z<22;z+=2.5){batch.box(x,-.5,z,.31,2.9,.31,P.timberDark);batch.box(x,.98,z,.39,.10,.39,P.timberLight);for(let i=0;i<4;i++)batch.box(x,.66+i*.07,z,.36,.035,.36,0x9e977e);}}
  for(const x of [-11.40,-8.60]){batch.beam([x,-1.0,17],[x,-.15,19],.12,.14,P.timberDark);batch.beam([x,-1.0,20],[x,-.15,21.8],.12,.14,P.timberDark);}
  for(let j=0;j<3;j++)batch.box(-10+(j-1)*.25,.13,18.8,1.0,.09,.22,P.timberLight,.23);
  // Smaller work jetty to the east with a hoist and tied stores.
  for(let x=8.5;x<15.0;x+=.29){batch.box(x,-.04,18.6,.265,.17,2.3,P.timber);addPlankWear(floorDetail,{x,y:.045,z:18.6,length:2.3,width:.265,alongX:false,rand:deckRand});}
  for(const x of [9,11.7,14.5])for(const z of [17.8,19.3])batch.box(x,-.8,z,.27,2.7,.27,P.timberDark);
  batch.box(13.7,1.65,18.1,.30,3.7,.30,P.timberDark);batch.beam([13.7,3.3,18.1],[11.8,3.3,19.8],.22,.24,P.timberDark);batch.beam([13.7,1.7,18.1],[12.3,3.3,19.4],.13,.13,P.timber);rope(batch,[12.0,3.3,19.7],[12.0,.45,19.7],0,0xa39d86,10);crate(batch,12.0,.0,19.7,.70);crate(batch,9.2,.05,18.6,.72,.08);
}
function createSea(scene,quality){
  const sea=new THREE.Mesh(new THREE.PlaneGeometry(320,320,quality==='low'?55:120,quality==='low'?55:120),new THREE.ShaderMaterial({
    uniforms:{uTime:{value:0},uBase:{value:new THREE.Color(0x52616d)},uLight:{value:new THREE.Color(0xa5adb1)}},
    vertexShader:`uniform float uTime;varying vec3 vWorld;varying float vWave;
      void main(){vec3 p=position;float h=sin(p.x*.23+uTime*.5)*.055+sin(p.y*.32+p.x*.09+uTime*.32)*.045+sin(p.x*.81+p.y*.45+uTime*.7)*.012;p.z+=h;vWave=h;vWorld=(modelMatrix*vec4(p,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
    fragmentShader:`uniform float uTime;uniform vec3 uBase;uniform vec3 uLight;varying vec3 vWorld;varying float vWave;
      void main(){vec2 p=vWorld.xz;float t=uTime;float drift=sin(p.x*.13-p.y*.08+t*.09)*sin(p.y*.19+t*.07);float ripple=sin(p.x*2.8+p.y*.65+sin(p.y*.7-t*.32)*1.8+t*.7);float crossWave=sin(p.x*.9-p.y*1.7+t*.38);float fine=sin(p.x*8.4+p.y*3.1+sin(p.y*2.4+t*.4)+t*1.1);float crest=smoothstep(.95,1.,ripple)*smoothstep(-.3,.8,crossWave);float flecks=smoothstep(.93,1.,fine)*smoothstep(.3,.95,ripple)*.025;float shade=.12+drift*.055+vWave*.48+crest*.045+flecks;vec3 color=mix(uBase,uLight,shade);gl_FragColor=vec4(color,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`,side:THREE.DoubleSide}));
  sea.rotation.x=-Math.PI/2;sea.position.y=-1.12;sea.receiveShadow=false;sea.name='The Inner Sound — intersecting grey tidal currents';scene.add(sea);return sea;
}
function createSurf(scene){
  const positions=[],uv=[],indices=[];let along=0;
  for(let edge=0;edge<SHORE.length;edge++){const a=SHORE[edge],b=SHORE[(edge+1)%SHORE.length],dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz),nx=dz/length,nz=-dx/length,steps=Math.ceil(length/.85);
    for(let step=0;step<steps;step++){const offset=positions.length/3;for(const [t,r] of [[step/steps,0],[(step+1)/steps,0],[(step+1)/steps,1],[step/steps,1]]){const wave=.25+Math.sin((along+t*length)*1.2)*.11,spread=wave+r*(1.15+Math.sin((along+t*length)*.63)*.34);positions.push(a[0]+dx*t+nx*spread,-1.08,a[1]+dz*t+nz*spread);uv.push(along+t*length,r);}indices.push(offset,offset+2,offset+1,offset,offset+3,offset+2);}along+=length;
  }
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geometry.setIndex(indices);geometry.computeBoundingSphere();
  const material=new THREE.ShaderMaterial({uniforms:{uTime:{value:0},uFoam:{value:new THREE.Color(0xbdc4c3)}},transparent:true,depthWrite:false,side:THREE.DoubleSide,
    vertexShader:`uniform float uTime;varying vec2 vUv;void main(){vUv=uv;vec3 p=position;p.y=-1.096+sin(p.x*.23+uTime*.5)*.055+sin(-p.z*.32+p.x*.09+uTime*.32)*.045+sin(p.x*.81-p.z*.45+uTime*.7)*.012;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
    fragmentShader:`uniform float uTime;uniform vec3 uFoam;varying vec2 vUv;void main(){float broken=sin(vUv.x*3.4+sin(vUv.x*.67-uTime*.32)*2.1);float wash=sin(vUv.y*18.-uTime*1.05+sin(vUv.x*.75)*1.8);float line=smoothstep(.67,.98,wash)*smoothstep(-.3,.8,broken);float fringe=(1.-smoothstep(.50,1.,vUv.y))*smoothstep(0.,.12,vUv.y);float alpha=line*fringe*.42;gl_FragColor=vec4(uFoam,alpha);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`});
  const mesh=new THREE.Mesh(geometry,material);mesh.name='Moving saltwash around the Marlbank shoreline';scene.add(mesh);return mesh;
}
function createBreezeMaterial(material){
  const breeze=material.clone(),time={value:0};breeze.userData.breezeTime=time;
  breeze.onBeforeCompile=shader=>{shader.uniforms.uBreezeTime=time;shader.vertexShader=`attribute float aSway;uniform float uBreezeTime;\n${shader.vertexShader}`.replace('#include <begin_vertex>',`#include <begin_vertex>
    float breezePhase=position.x*.38+position.z*.29+uBreezeTime*1.65;
    transformed.x+=sin(breezePhase)*aSway;transformed.z+=cos(breezePhase*.73+uBreezeTime*.21)*aSway*.65;transformed.y+=sin(breezePhase*1.3)*aSway*.14;`);};
  breeze.customProgramCacheKey=()=> 'marlbank-shore-breeze-1';return breeze;
}
function addSign(scene,x,y,z,text,angle=0){const canvas=document.createElement('canvas');canvas.width=512;canvas.height=128;const ctx=canvas.getContext('2d');ctx.fillStyle='#59646b';ctx.fillRect(0,0,512,128);ctx.strokeStyle='#9fa8a8';ctx.lineWidth=3;ctx.strokeRect(7,7,498,114);ctx.font='600 31px Georgia, serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#d4d8d5';ctx.fillText(text.toUpperCase(),256,66);const tex=new THREE.CanvasTexture(canvas);tex.colorSpace=THREE.SRGBColorSpace;const m=new THREE.Mesh(new THREE.PlaneGeometry(2.25,.56),new THREE.MeshStandardMaterial({map:tex,roughness:1}));m.position.set(x,y,z);m.rotation.y=angle;scene.add(m);return m;}

export function createWorld(scene,{quality='high'}={}){
  const rand=seeded(473819),mat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.96,metalness:.015}),breezeMat=createBreezeMaterial(mat),ground=new Batch(),stone=new Batch(),detail=new Batch(),plants=new Batch(),north=new Batch(),colliders=[],occluders=[],animated=[];
  // Independent seed: additional art must never change existing world placement.
  const floorDetail=new Batch(),floorRand=seeded(91472),wetDetail=new Batch(),edgeRand=seeded(84713);
  const settRand=seeded(77291),soilRand=seeded(18291),jointRand=seeded(11928),tuftRand=seeded(51333),quayRand=seeded(85319);
  let handSetStones=0,jointClusters=0;
  const mineralMat=createMineralMaterial(mat,quality),wetMat=mat.clone();wetMat.name='Still tidal puddles';wetMat.roughness=.29;
  const bounds={minX:-27,maxX:27,minZ:-39,maxZ:29};
  // Land mass is a continuous cut coastline, with strata and a gentle repaired rise.
  fillShape(ground,SHORE,()=>-2.65,0x4d5961);
  const terrainTriangles=addTerrainSkin(ground,{shore:SHORE,heightAt:GROUND,surfaceBreaks:[-6,0]});
  for(let i=0;i<SHORE.length;i++){const a=SHORE[i],b=SHORE[(i+1)%SHORE.length],dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz),nx=dz/length,nz=-dx/length;ground.quad([a[0],-.09+GROUND(...a),a[1]],[a[0],-2.65,a[1]],[b[0],-2.65,b[1]],[b[0],-.09+GROUND(...b),b[1]],0x626b70,.9);
    for(let p=.25;p<length;p+=.64){const t=p/length,x=a[0]+dx*t,z=a[1]+dz*t,h=GROUND(x,z);for(let row=0;row<3;row++){const inset=(row-1)*.13,ww=.53+rand()*.45;stone.box(x+nx*inset,h-.20-row*.45,z+nz*inset,ww,.30+rand()*.22,.53+rand()*.4,row===0?P.stone:row===1?0x626d73:0x485960,rand()*.3);}if(rand()>.68)rock(stone,x+nx*.75,-1.19,z+nz*.75,.62+rand()*.62,rand);
      if(z<12&&Math.floor(p*10)%3===0){const xx=x-nx*.38,zz=z-nz*.38;contactPatch(ground,xx,zz,.85+rand()*.6,.54,0x626b65,i+p);for(let k=0;k<3;k++){const px=xx+(rand()-.5)*.55,pz=zz+(rand()-.5)*.5;stone.slab(px,GROUND(px,pz)+.04,pz,.11+rand()*.21,.10+rand()*.18,rand()>.5?P.stoneDark:P.stoneLight,rand,rand(),.06);}}
    }
  }
  // Worn routes and distinct working aprons leave damp mortar between broken edges.
  for(let z=-31;z<18;z+=.48)for(let x=-17;x<16;x+=.64){
    const xx=x+(Math.floor((z+31)/.48)%2)*.30;if(!inside(xx,z)||!pathAt(xx,z)||HOUSE_SITES.some(([hx,hz,w,d])=>Math.abs(xx-hx)<w/2+.1&&Math.abs(z-hz)<d/2+.1))continue;
    const margin=pavingMargin(xx,z),v=rand(),y=GROUND(xx,z),worn=Math.sin(xx*.8-z*.51)*Math.sin(z*.44+xx*.19);
    if(margin>-.65){const bed=y+.023+Math.sin(xx*.5+z*.8)*.004,cc=mortarColor(xx,z);ground.quad([xx-.32,bed,z-.24],[xx-.32,bed,z+.24],[xx+.32,bed,z+.24],[xx+.32,bed,z-.24],cc);}
    if(margin<-.2||(margin<.38&&v<.50)||(margin<1.2&&worn>.58&&v<.8)){
      if(margin>-.8&&margin<1.2)for(let j=0;j<3;j++){const px=xx+Math.sin(xx*7+z*3+j*2.8)*.23,pz=z+Math.cos(z*5-xx*2+j*1.9)*.17,s=.021+(j%2)*.014,yy=y+.034;ground.triangle([px-s,yy,pz-s],[px-s*.7,yy,pz+s],[px+s,yy,pz+s*.5],j%2?0x9ca5a2:0x899392);}
      continue;
    }
    const cc=v>.94?0xb0b2ac:v>.72?0x969e9e:v>.32?0x828b8d:0x727d81;
    const w=.61+rand()*.025,d=.44+rand()*.025,angle=(rand()-.5)*.030;
    const protectedSurface=v>.988||(z>=-6&&z<=0&&Math.abs(xx)<4.4)||(z<-21&&Math.abs(xx)<.9)||(z>8&&Math.abs(xx-5.3)<.6);
    if(protectedSurface){
      ground.slab(xx,y+.048,z,w,d,weatheredSettColor(cc,xx,z),rand,angle,.09);
    }else{
      // Preserve precisely the eight random corner draws consumed by the old slab.
      for(let j=0;j<8;j++)rand();
      handSetStones+=addHandSetPaving(ground,{x:xx,y:y+.048,z,w,d,color:weatheredSettColor(cc,xx,z),angle,rand:settRand});
      if(margin<.9&&jointRand()<.47){addPavingJoint(floorDetail,{x:xx,y,z,rand:jointRand,quality});jointClusters++;}
    }
    if(v>.988){ground.box(xx+.08,y+.055,z+.08,.17,.014,.065,P.chalk);ground.box(xx-.12,y+.058,z-.09,.014,.012,.22,P.stoneDark,.18);}
  }
  for(const x of [-4.85,4.85])for(let z=-25;z<2;z+=.57)if(Math.sin(z*.83+x)>.12)ground.slab(x+Math.sin(z*.1)*-.8,GROUND(x,z)+.085,z,.20,.52,P.stoneLight,rand,0,.12);
  // Recessed channels and repaired setts carry water toward the dock; all are underfoot.
  for(let z=8.0;z<17.6;z+=.42){const x=5.3+Math.sin(z*.21)*.16;ground.box(x,.052,z,.30,.018,.40,0x4f5b60);for(const side of [-1,1])ground.slab(x+side*.25,.075,z,.17,.38,P.stoneDark,rand,.02,.07);const grated=z<11.1||z>15.5;if(grated)for(let j=0;j<3;j++)detail.box(x,.077,z+(j-1)*.095,.29,.035,.038,P.iron);addDrainDeposits(floorDetail,{x,z,rand:edgeRand,grated});}
  // Gauge Steps: six broad repaired courses; side stair cheeks expose the failed survey cut.
  for(let i=0;i<6;i++){const z=-.5-i*.9,y=GROUND(0,z);ground.box(-.3,y-.035,z,7.8,.17,.86,i%2?P.stone:P.stoneLight);for(const x of [-4.45,4.05])stone.box(x,y+.24,z,.48,.55,.88,P.stone);}
  for(const x of [-4.45,4.05]){stone.box(x,.70,-4.1,.51,.07,2.9,P.chalk);stone.box(x,.49,-1.0,.51,.07,1.4,P.chalk);}
  // Quay wall, tie posts and flood marks.
  for(let x=-14.5;x<14.5;x+=.74){if(x>-12&&x<-8)continue;stone.box(x,-.28,18.2,.70,.53,.58,P.stone);addQuayCap(stone,{x,z:18.2,y:.12,w:.73,d:.72,h:.16,rand:quayRand});addQuayFace(floorDetail,{x,z:18.2,y:0,rand:quayRand,quality});if(Math.round(x*100)%3===0)stone.box(x,-.44,18.52,.42,.035,.02,P.chalk);}
  for(const x of [-14.5,-6,1.5,6.8,15]){const z=17.3;colliders.push({x,z,w:.38,d:.38});detail.box(x,.52,z,.28,1.12,.29,P.timberDark);detail.box(x,1.13,z,.34,.10,.36,P.timberLight);for(let i=0;i<5;i++)detail.box(x,.48+i*.065,z,.33,.037,.34,0xa79f86);}
  rope(detail,[-6,1.0,17.3],[1.5,1.0,17.3],.40);rope(detail,[1.5,1.0,17.3],[6.8,1.0,17.3],.34);
  // A small hauling capstan ties the eastern cargo apron to its hoist and mooring posts.
  const capX=14.55,capZ=14.25;ground.slab(capX,.11,capZ,1.65,1.65,P.stoneDark,rand,.08,.14);contactPatch(ground,capX,capZ,2.6,2.4,0x5f696c,12);
  detail.cylinder(capX,.29,capZ,.56,.61,.27,P.iron,12);detail.cylinder(capX,.66,capZ,.36,.39,.61,P.timber,12);
  for(let i=0;i<12;i++){const a=i/12*Math.PI*2;detail.box(capX+Math.sin(a)*.38,.65,capZ+Math.cos(a)*.38,.11,.57,.07,i%3?P.timberLight:P.timber,a);}
  for(const yy of [.42,.85])detail.cylinder(capX,yy,capZ,.44,.44,.09,P.iron,12);detail.cylinder(capX,1.00,capZ,.50,.47,.16,P.iron,12);
  detail.box(capX,1.12,capZ,1.76,.11,.13,P.timberLight,.32);detail.box(capX,1.12,capZ,.13,.11,1.76,P.timberLight,.32);detail.box(capX,1.19,capZ,.19,.12,.19,P.iron);
  for(const xx of [-.62,.62])for(const zz of [-.62,.62])detail.box(capX+xx,.14,capZ+zz,.08,.065,.08,P.iron);ropeCoil(detail,capX-.55,.12,capZ+.62,.22);
  colliders.push({x:capX,z:capZ,w:1.95,d:1.95});
  makeDocks(detail,colliders,rand,floorDetail,seeded(63191));
  const ferryBatch=new Batch();makeBoat(ferryBatch,0,0,rand,1,false);const ferryMesh=ferryBatch.mesh('Marlbank ferry — the long board',mat);ferryMesh.position.set(-10,0,25);scene.add(ferryMesh);
  makeBoat(detail,18,26,rand,.76);
  // Harbour houses stay beside broad combat lanes.
  for(const [x,z,w,d,h,variant] of HOUSE_SITES)makeHouse(scene,mat,colliders,occluders,x,z,w,d,h,rand,variant);
  for(const [x,z,w,d] of HOUSE_SITES){
    for(const side of [-1,1])for(let j=0;j<6;j++){const zz=z-d*.44+j*d*.18,xx=x+side*(w/2+.20);contactPatch(ground,xx,zz,.62+rand()*.45,.72,rand()>.5?0x636d6d:0x75807b,j);for(let k=0;k<3;k++){const px=xx+side*rand()*.19,pz=zz+(rand()-.5)*.55;detail.slab(px,GROUND(px,pz)+.08,pz,.08+rand()*.12,.10+rand()*.14,P.stoneDark,rand,rand(),.035);}}
    contactPatch(ground,x-.55,z+d/2+.6,1.8,1.45,0x717b7c,z);for(let j=0;j<7;j++)detail.box(x-w*.39+j*.15,GROUND(x,z)+.07,z+d/2+.31,.12,.055,.24,j%2?P.stoneDark:P.stone);
  }
  // An open netmaker's lean-to left of the gauge, with weighted hanging nets.
  for(const x of [-15.8,-11.2])for(const z of [-5,-1.5])detail.box(x,1.65,z,.17,3.3,.17,P.timberDark);
  for(let x=-16;x<-11;x+=.29)detail.box(x,3.37,-3.25,.31,.09,4.0,rand()>.6?0x969b83:0xa6aa93);
  for(let x=-15.7;x<=-11.2;x+=.25)rope(detail,[x,2.8,-4.95],[x,1.0+Math.sin(x)*.18,-4.95],.04,0x8f9982,5);
  for(let y=1.2;y<2.9;y+=.23)rope(detail,[-15.7,y,-4.95],[-11.2,y,-4.95],.07,0x8f9982,8);
  for(let x=-15.5;x<-11.1;x+=.55)detail.box(x,1.05,-4.95,.10,.17,.10,0x5a6660);
  colliders.push({x:-13.5,z:-4.95,w:4.9,d:.35});
  // The fishhouse has a scaling bench, hanging catch and net weights, all inside the shelter.
  const benchX=-13.8,benchZ=-2.4,benchY=GROUND(benchX,benchZ);detail.box(benchX,benchY+.92,benchZ,3.25,.14,.78,P.timberDark);
  for(let i=0;i<13;i++)detail.box(benchX-1.49+i*.25,benchY+1.01,benchZ,.23,.065,.82,i%3?P.timberLight:P.timber);
  for(const sx of [-1,1])for(const sz of [-1,1])detail.box(benchX+sx*1.4,benchY+.46,benchZ+sz*.28,.12,.91,.12,P.timberDark);
  colliders.push({x:benchX,z:benchZ,w:3.35,d:.92});contactPatch(ground,benchX,benchZ,4.3,1.8,0x606969,4);
  for(let i=0;i<6;i++){const xx=benchX-1.15+i*.44,zz=benchZ+.04;rope(detail,[xx,2.95,zz],[xx,2.12+(i%2)*.1,zz],0,0x91988f,3);detail.box(xx,1.95+(i%2)*.1,zz,.12,.42,.10,i%2?0xb1bab5:0x8e9f9d);detail.box(xx,1.69+(i%2)*.1,zz,.20,.10,.06,0x697c80);detail.box(xx+.025,2.09+(i%2)*.1,zz+.055,.025,.025,.018,P.iron);}
  detail.box(benchX-.8,benchY+1.07,benchZ+.08,.55,.035,.38,0x747c77);detail.box(benchX-.75,benchY+1.11,benchZ+.1,.34,.025,.07,P.stoneLight,.3);detail.box(benchX-.98,benchY+1.11,benchZ+.17,.16,.06,.075,P.timberDark,.3);ropeCoil(detail,benchX+.97,benchY+1.07,benchZ,.17);
  // Supply tables, crate stacks, barrels, baskets and hand tools ground the fiction in work.
  const crates=[[-6.0,5.8,.8],[-6.6,5.8,.7],[-14.3,8.1,.85],[13.6,6,.8],[13.5,7,.7],[-14.0,-9.8,.8],[12.2,-10,.65],[13.4,-1.3,.8],[14.2,-1.3,.75],[13.6,-2.2,.7],[16.0,-23,.7],[-16.5,-24.5,.8]];
  for(const [x,z,s] of crates){crate(detail,x,GROUND(x,z)+.06,z,s,(rand()-.5)*.16);colliders.push({x,z,w:s+.1,d:s+.1});}
  crate(detail,-6.1,.85,5.8,.62,.05);crate(detail,13.7,.85,-1.3,.57,-.14);
  for(const [x,z,r] of [[-14,10.2,.47],[-14.8,10,.4],[13.5,10.5,.48],[14.4,9.8,.4],[-11.1,-9.5,.48],[11.4,-10.4,.46],[13.7,.1,.45],[-19,-18,.44],[-6.2,7,.42]]){barrel(detail,x,GROUND(x,z)+.03,z,r,1.03);colliders.push({x,z,w:r*1.9,d:r*1.9});}
  sacks(detail,12.3,.08,1.1,5);sacks(detail,-12.8,.06,9.0,3);sacks(detail,11.8,.85,-11.4,3);
  detail.box(12.6,.95,-.35,2.2,.13,.95,P.timberLight);for(const x of [11.7,13.5])for(const z of [-.7,.02])detail.box(x,.46,z,.10,.91,.10,P.timberDark);colliders.push({x:12.6,z:-.35,w:2.25,d:1});
  for(let i=0;i<5;i++){detail.box(11.95+i*.25,1.07,-.35,.19,.12,.50,i%2?0xa8ad99:0x858f7e);detail.box(11.95+i*.25,1.15,-.35,.08,.05,.18,P.iron);}
  // A repaired cart rests against the right cottage, rather than cluttering the playable lane.
  const cartX=14.4,cartZ=3.1;detail.box(cartX,.60,cartZ,1.5,.16,2.2,P.timberDark);for(let i=0;i<7;i++)detail.box(cartX-.65+i*.22,.72,cartZ,.20,.09,2.1,P.timberLight);for(const side of [-1,1])for(let row=0;row<3;row++)detail.box(cartX+side*.76,.89+row*.21,cartZ,.09,.16,2.15,P.timber);for(const side of [-1,1]){for(let i=0;i<12;i++){const a=i*Math.PI/6;detail.box(cartX+side*.91,.60+Math.sin(a)*.49,cartZ+Math.cos(a)*.49,.13,.20,.20,P.timberDark);}for(let a=0;a<Math.PI;a+=Math.PI/4)detail.beam([cartX+side*.91,.60-Math.sin(a)*.42,cartZ-Math.cos(a)*.42],[cartX+side*.91,.60+Math.sin(a)*.42,cartZ+Math.cos(a)*.42],.07,.07,P.timberLight);detail.box(cartX+side*.55,.70,cartZ+1.9,.09,.09,2.0,P.timber);}
  sacks(detail,cartX-.4,.78,cartZ-.6,4);colliders.push({x:cartX,z:cartZ+.2,w:2.0,d:2.8});
  // Dry bedding, fishing gear and repairs show the daily life behind the shore work.
  quilt(detail,-6.1,1.50,5.8,.61,.58,0x987668);quilt(detail,13.7,1.45,-1.3,.58,.55,0x7b8984);
  quilt(detail,cartX+.25,1.10,cartZ+.48,.85,.78,0x987668);quilt(detail,-12.8,.60,9,.75,.70,0x7b8984);
  for(const [x,z] of [[-14.3,11.2],[-13.6,11.5],[13.7,11.3],[-11.0,-1.8],[-9.5,20.2]])fishBasket(detail,x,GROUND(x,z)+.10,z,.32);
  for(const [x,z] of [[-10.7,19.2],[-8.9,17.7],[-13.4,12.2],[12.9,17.7],[-5.7,7.8]])ropeCoil(detail,x,.10,z,.27);
  // Quilts dry beside homes, off the central lane. Tiny seams and faded panels are geometry.
  for(const [ax,az,bx,bz] of [[12.7,4.0,16.5,6.0],[-13.4,1.0,-17.5,3.0]]){
    const ay=GROUND(ax,az)+3.25,by=GROUND(bx,bz)+3.25;detail.box(bx,by/2,bz,.11,by,.11,P.timberDark);rope(detail,[ax,ay,az],[bx,by,bz],.21);
    colliders.push({x:bx,z:bz,w:.22,d:.22});
    for(let j=0;j<3;j++){const t=.25+j*.22,cx=ax+(bx-ax)*t,cz=az+(bz-az)*t,cy=ay+(by-ay)*t-Math.sin(t*Math.PI)*.21,angle=-Math.atan2(bz-az,bx-ax),cc=j===1?0x98796f:0x8e9a9d;
      for(let row=0;row<5;row++)for(let col=0;col<4;col++){const xx=(col-1.5)*.19,yy=cy-.13-row*.22;plants.wind=.012+Math.pow(row/4,1.4)*.082;plants.box(cx+Math.cos(angle)*xx,yy,cz-Math.sin(angle)*xx,.20,.23,.055,(row+col)%4===0?(j===1?0xa58d82:0xb0b8b6):cc,angle);}
      for(const side of [-1,1])detail.box(cx+Math.cos(angle)*side*.26,cy+.025,cz-Math.sin(angle)*side*.26,.045,.12,.07,P.timberLight,angle);
    }
  }
  plants.wind=.025;
  // A shallow timber patch crosses an old pavement settlement without blocking movement.
  for(const [x,z,w,d] of [[-1.2,7.3,2.0,1.45],[2.8,15.9,1.7,1.1]]){detail.box(x,.052,z,w+.12,.025,d+.12,0x58665e);for(let zz=-d/2+.10;zz<d/2;zz+=.20){detail.box(x,.079,z+zz,w,.055,.18,rand()>.5?P.timber:P.timberLight,.025);for(const side of [-1,1])detail.box(x+side*w*.42,.111,z+zz,.026,.012,.026,P.iron);}}
  // Damp clay, shell grit and moss collect outside intact paving and never obstruct a lane.
  for(let i=0;i<1150;i++){const x=-23+rand()*46,z=-35+rand()*53;if(!inside(x,z)||(pathAt(x,z)&&pavingMargin(x,z)>.15)||colliders.some(c=>Math.abs(x-c.x)<c.w/2+.1&&Math.abs(z-c.z)<c.d/2+.1))continue;const v=rand(),w=.24+rand()*.96,d=.20+rand()*.86,yy=GROUND(x,z)-.013;if(inside(x-w*.5,z-d*.5)&&inside(x+w*.5,z+d*.5)&&Math.abs(z)>d*.6&&Math.abs(z+6)>d*.6)soilDeposit(ground,{x,z,rx:w*.55,rz:d*.55,angle:soilRand()*6.283,baseY:-.013,heightAt:GROUND,baseColor:terrainColor,color:v>.65?0x837e65:v>.30?0x5a6c59:0x77745f,rand:soilRand});if(i%3===0)for(let j=0;j<4;j++){const xx=x+(rand()-.5)*w,zz=z+(rand()-.5)*d,s=.025+rand()*.045;ground.quad([xx-s,yy+.035,zz-s],[xx-s,yy+.035,zz+s],[xx+s,yy+.035,zz+s],[xx+s,yy+.035,zz-s],j%2?0xb0b2aa:0x939b98);}}
  for(const [x,z] of [[-13.4,3.7],[-6.5,3.7],[-13.4,7.8],[5.5,5.0],[12.6,3.1],[12.6,9.0],[-17.8,-10.7],[11.8,-14.0],[-16.0,-24.8],[10.3,-32.0]]){
    for(let j=0;j<34;j++){const a=rand()*6.283,r=Math.sqrt(rand())*.60,xx=x+Math.cos(a)*r,zz=z+Math.sin(a)*r,yy=GROUND(xx,zz)+.08+(1-r)*rand()*.45;plants.box(xx,yy,zz,.12+rand()*.14,.08+rand()*.14,.12+rand()*.14,rand()>.48?0x7b896c:0x65765f);if(j%7===0){plants.box(xx,yy+.18,zz,.025,.30,.025,0x7e896a);plants.box(xx,yy+.34,zz,.10,.06,.10,0xaaa88a);}}
  }
  // Sparse lichen and wear stay quieter than the combat telegraphs.
  for(let i=0;i<125;i++){const x=-15+rand()*30,z=3+rand()*14;if(!pathAt(x,z)||colliders.some(c=>Math.abs(x-c.x)<c.w/2&&Math.abs(z-c.z)<c.d/2))continue;for(let j=0;j<3;j++)ground.box(x+(rand()-.5)*.35,.055,z+(rand()-.5)*.28,.06+rand()*.16,.012,.035+rand()*.09,rand()>.5?0x798572:0xa5ad94);}
  // Survey instrument: chalk ticks, moving iron needle and fractured fitted stone.
  const gx=-8.55,gz=-5.35,gy=GROUND(gx,gz);stone.box(gx,gy+.28,gz,1.5,.56,1.2,P.stoneDark);stone.box(gx,gy+1.64,gz,.78,2.36,.65,P.stoneLight);stone.box(gx,gy+2.94,gz,1.0,.24,.82,P.chalk);detail.box(gx,gy+1.65,gz+.35,.38,2.1,.05,P.iron);
  for(let i=0;i<12;i++)detail.box(gx+(i%3===0?.03:.09),gy+.78+i*.15,gz+.391,i%3===0?.31:.18,.025,.012,P.chalk);
  detail.box(gx+.41,gy+1.27,gz+.1,.07,.14,.53,P.chalk);detail.box(gx+.43,gy+1.44,gz-.1,.07,.13,.23,P.chalk);
  const needleBatch=new Batch();needleBatch.box(.24,0,0,.65,.075,.07,0xc4bdaa);const needle=needleBatch.mesh('Gauge pointer',mat,false);needle.position.set(gx,gy+1.63,gz+.44);needle.rotation.z=-.4;scene.add(needle);animated.push(needle);colliders.push({x:gx,z:gz,w:1.5,d:1.3});
  // Retaining walls and Reedward drainage beds define routes without enclosing the player.
  stoneWall(stone,-18,-21,12,.65,true,.8,rand);stoneWall(stone,19,-10,11,.6,true,.8,rand);stoneWall(stone,-14,-26,7,.55,false,.8,rand);
  colliders.push({x:-18,z:-21,w:.72,d:12.7},{x:19,z:-10,w:.72,d:11.7},{x:-14,z:-26,w:7.7,d:.72});
  plants.wind=.045;for(let z=-8;z<2;z+=.8){detail.box(17.7,GROUND(17.7,z)+.07,z,2.25,.15,.74,0x586865);for(let j=0;j<8;j++){const x=16.7+rand()*2,zz=z+(rand()-.5)*.8;for(let k=0;k<3;k++)plants.box(x+(rand()-.5)*.11,GROUND(x,zz)+.25+rand()*.15,zz,.045,.44+rand()*.35,.045,P.reed);}}
  for(let z=-8;z<3;z+=1.25){detail.box(16.2,GROUND(16.2,z)+.48,z,.12,.95,.12,P.timberDark);if(z<1.75)detail.box(16.2,GROUND(16.2,z)+.64,z+.6,.055,.07,1.32,P.timber);}
  // South Cut's machine has an explicit load path: gate -> screw -> iron tie -> masonry.
  const sy=.8;for(const side of [-1,1]){const xx=side*4.2;for(let row=0;row<12;row++)for(let k=0;k<3;k++)north.box(xx+(k-1)*.65,sy+.26+row*.42,-31.5,.62,.39,2.2,row%3?P.stone:P.stoneLight);north.box(xx,sy+5.34,-31.5,2.4,.30,2.65,P.stoneLight);north.box(xx,sy+3.3,-30.31,1.9,.14,.11,P.iron);north.box(xx,sy+1.5,-30.31,1.9,.14,.11,P.iron);for(const yy of [1.5,3.3])for(const px of [-.7,0,.7])north.box(xx+px,sy+yy,-30.23,.09,.09,.07,P.rust);for(let j=0;j<15;j++)north.box(xx+side*.70,sy+.56+j*.24,-30.37,j%3===0?.35:.19,.035,.04,P.chalk);for(let j=0;j<9;j++)north.box(xx+(rand()-.5)*1.6,sy+.3+rand()*.65,-30.37,.08+rand()*.25,.06+rand()*.18,.025,0x566564);colliders.push({x:xx,z:-31.5,w:2.3,d:2.65});}
  north.box(0,sy+4.6,-31.3,7.5,.38,.60,P.timberDark);north.box(0,sy+4.95,-31.3,8,.16,.85,P.timber);
  for(let x=-2.9;x<3.2;x+=.32)north.box(x,sy+1.7,-32.1,.27,3.3,.20,0x5d6a63);for(const yy of [.6,2.7])north.box(0,sy+yy,-31.94,6.2,.17,.16,P.iron);
  for(const xx of [-1.7,1.7]){north.box(xx,sy+3.4,-31.4,.14,3.0,.16,P.iron);for(let i=0;i<14;i++)north.box(xx,sy+2.05+i*.21,-31.4,.25,.07,.28,0x7b7d70);north.box(xx,sy+1.1,-28.7,.28,.6,2.0,P.iron);north.beam([xx,sy+1.4,-29.7],[xx,sy+3.5,-31.4],.18,.22,P.iron);}
  const wheelBatch=new Batch();for(let i=0;i<20;i++){const a=i/20*Math.PI*2;wheelBatch.box(Math.cos(a)*1.06,Math.sin(a)*1.06,0,.25,.25,.18,P.iron,a);if(i%5===0)wheelBatch.beam([0,0,0],[Math.cos(a)*1.0,Math.sin(a)*1.0,0],.10,.10,0x8e8c78);}wheelBatch.box(0,0,0,.30,.30,.28,0x8e8c78);const wheel=wheelBatch.mesh('South Cut handwheel',mat);wheel.position.set(0,sy+2.2,-30.2);scene.add(wheel);
  colliders.push({x:0,z:-31.55,w:6.7,d:1.1});
  // Stress seams stay pale and sparse, attached to the machine rather than ambient magic.
  for(let k=0;k<13;k++){const z=-29.2+k*.63,x=Math.sin(k*.8)*.25;north.box(x,sy+.08,z,.045,.025,.47,P.chalk,.18*Math.sin(k));if(k%3===1)north.box(x+.30,sy+.085,z+.18,.62,.025,.035,P.chalk,.35);}
  for(const side of [-1,1])for(let z=-29;z<-22;z+=.6)north.box(side*7.7,sy+.1,z,.40,.18,.55,P.stoneDark);
  // Weathered marker posts and practical lanterns are small accents, not neon collectibles.
  for(const [x,z] of [[-5.1,12.1],[4.9,1.5],[-5.6,-15.1],[7.2,-22.4],[-8.9,-25.6]]){const y=GROUND(x,z);detail.box(x,y+1.3,z,.13,2.6,.13,P.timberDark);detail.box(x+.23,y+2.51,z,.58,.1,.12,P.timberDark);lantern(detail,x+.40,y+1.7,z);colliders.push({x,z,w:.35,d:.35});}
  // Willows and shore growth occupy margins, so silhouettes frame rather than hide combat.
  for(const [x,z,s] of [[-17,13,.82],[17,13,.88],[-19,-8,.9],[19,-2,.82],[-20,-26,1.05],[20,-25,.9],[10,-34,.9],[-9,-34,.77]]){makeWillow(plants,x,z,s,rand);colliders.push({x,z,w:.70*s,d:.70*s});}
  for(let i=0;i<630;i++){const x=-23+rand()*46,z=-35+rand()*52;if(!inside(x,z)||pathAt(x,z)||colliders.some(c=>Math.abs(c.x-x)<c.w*.65&&Math.abs(c.z-z)<c.d*.65))continue;const s=.12+rand()*.13;for(let j=0;j<12;j++)rand();naturalTuft(plants,{x,z,scale:s*1.36,rand:tuftRand,heightAt:GROUND,seedHeads:i%5===0,quality});}
  for(let i=0;i<85;i++){const a=rand()*Math.PI*2,r=17+rand()*7,x=Math.sin(a)*r,z=-9+Math.cos(a)*r;if(!inside(x,z)||pathAt(x,z)||colliders.some(c=>Math.abs(c.x-x)<c.w/2+1&&Math.abs(c.z-z)<c.d/2+1))continue;const s=.28+rand()*.65;rock(stone,x,GROUND(x,z)-.08,z,s,rand,rand()>.5?P.stoneDark:P.stone);if(s>.4)colliders.push({x,z,w:s*1.16,d:s*1.16});}
  // Fill the exposed margins only after all existing colliders have been authored.
  const groundOptions={
    shore:SHORE,inside,heightAt:GROUND,pathAt,pavingMargin,colliders,quality,
    surfaceBreaks:[-6,0],
    exclusions:[
      {x:5.3,z:12.8,w:1.3,d:10.4}, // drainage channel
      {x:-.3,z:-2.75,w:9.0,d:6.0}, // gauge stairs and cheeks
      {x:-1.2,z:7.3,w:2.3,d:1.75},{x:2.8,z:15.9,w:2.0,d:1.4}, // timber repair mats
      {x:17.7,z:-3,w:2.9,d:10.5}, // Reedward boardwalk
      {x:14.55,z:14.25,w:2.6,d:2.4}, // capstan and rope coil
      {x:0,z:-25.3,w:2.2,d:8.4}, // South Cut stress seams
      {x:-10,z:19.0,w:3.5,d:6.5},{x:11.8,z:18.6,w:7.0,d:2.5}, // dock planks
      {x:-13.5,z:-3.25,w:5.1,d:4.0}, // netmaker shelter
      {x:12.5,z:1.1,w:1.7,d:1.3},{x:-12.6,z:9,w:1.5,d:1.2},{x:12,z:-11.4,w:1.5,d:1.2} // sacks
    ]
  };
  const fields=addFieldRemnants(floorDetail,{...groundOptions,rand:seeded(80241)});
  groundOptions.exclusions.push(...fields.reserved);
  const work=addWorkRemnants(floorDetail,{...groundOptions,rand:seeded(52319)});
  groundOptions.exclusions.push(...work.reserved);
  const vignettes=addHarborVignettes(floorDetail,{...groundOptions,rand:seeded(31991)});
  groundOptions.exclusions.push(...vignettes.reserved);
  const apron=addApronDetails(floorDetail,{...groundOptions,rand:seeded(91129)});
  groundOptions.exclusions.push(...apron.reserved);
  const beds=addCoastalBeds(floorDetail,{...groundOptions,rand:seeded(22479)});
  // Plants are visual ground cover; do not exclude entire areas from the lower-level shell scatter.
  const livingMargins=addLivingMargins(floorDetail,{...groundOptions,rand:seeded(31821),soilBatch:ground,baseColor:terrainColor,
    exclusions:[...groundOptions.exclusions,...[[-9.8,-10.3],[-3.7,-13.7],[4.2,-12.1],[8.6,-18.8],[-5.9,-22.7],[0,-24.3]].map(([x,z])=>({x,z,w:1.6,d:1.6}))]});
  const groundDetail=addGroundDetail(floorDetail,{...groundOptions,rand:floorRand,paintPatch:patch=>soilDeposit(ground,{...patch,baseY:.006,heightAt:GROUND,baseColor:terrainColor})});
  Object.assign(groundDetail,fields.stats,work.stats,vignettes.stats,apron.stats,beds.stats,livingMargins,{handSetStones,jointClusters},addTidalTraces(floorDetail,{...groundOptions,rand:seeded(29219),wetBatch:wetDetail}));
  groundDetail.terrainTriangles=terrainTriangles;
  groundDetail.surfaceTriangles=ground.indices.length/3;
  groundDetail.wetTriangles=wetDetail.indices.length/3;
  groundDetail.triangles=floorDetail.indices.length/3+groundDetail.wetTriangles;
  if(groundDetail.wetTriangles)scene.add(wetDetail.mesh('Still water in tidal hollows',wetMat,false));
  scene.add(floorDetail.mesh('Ground detail — tidal silt, worn setts, jetty wear and reed shoots',mat,false));
  // Worn survey signs are physically set into their streets.
  addSign(scene,-10,3.0,7.65,'Low Quay');addSign(scene,9.2,3.35,8.78,'Marlbank stores');addSign(scene,0,5.37,-30.88,'South Cut');
  const mineralGround=ground.mesh('Broken paving aprons, damp mortar and shell grit',mineralMat,false);addMineralUVs(mineralGround.geometry,2.9);
  scene.add(mineralGround,stone.mesh('Coastal masonry, survey steps and fractured mineral strata',mat),detail.mesh('Working harbour props, fishing bench, rope and timber',mat),plants.mesh('Wind-stirred willows, drying cloth and shore planting',breezeMat),north.mesh('South Cut tidal machine and load-bearing piers',mat));
  const sea=createSea(scene,quality),foam=createSurf(scene);
  // Distant rock shoulders keep the horizon inhabited without adding collision obligations.
  const horizon=new Batch();for(const [cx,cz,scale] of [[-53,-51,1.0],[49,-57,.8],[-63,5,.65],[60,23,.65],[14,-74,1.3]]){for(let j=0;j<7;j++){const xx=cx+(rand()-.5)*18*scale,zz=cz+(rand()-.5)*8*scale;rock(horizon,xx,-1.25,zz,(4+rand()*5)*scale,rand,0x77858b);}}
  const horizonMesh=horizon.mesh('Far shores of the Inner Sound',mat,false);scene.add(horizonMesh);
  const states={gauge:false,sluice:false,ferry:false};let departure=0;
  return {
    spawn:{x:0,z:14}, bounds, colliders, occluders,
    interactables:[{id:'siv',x:2,z:12,label:'Siv',kind:'npc'},{id:'ada',x:-3,z:12,label:'Ada Sen',kind:'npc'},{id:'ferry',x:-10,z:15,label:'Ferry boarding',kind:'repair'},{id:'gauge',x:-7,z:-5,label:'Read the fallen gauge',kind:'inspect'},{id:'supply',x:11,z:0,label:'Marlbank stores',kind:'supply'},{id:'sluice',x:0,z:-27,label:'South Cut handwheel',kind:'repair'}],
    enemySpawns:[{kind:'drowned',x:-9.8,z:-10.3},{kind:'drowned',x:-3.7,z:-13.7},{kind:'drowned',x:4.2,z:-12.1},{kind:'drowned',x:8.6,z:-18.8},{kind:'drowned',x:-5.9,z:-22.7},{kind:'warden',x:0,z:-24.3}],
    landmarks:[{name:'Low Quay',x:0,z:13},{name:'Gauge Steps',x:-6,z:-5},{name:'Reedward',x:15,z:-3},{name:'South Cut',x:0,z:-27}],
    heightAt:GROUND,
    isWalkable(x,z){return inside(x,z)||(x>-11.55&&x<-8.45&&z>16&&z<21.9)||(x>8.5&&x<15&&z>17.55&&z<19.65);},
    setMechanismState(id,active=true){states[id]=active;},
    update(dt,time){sea.material.uniforms.uTime.value=time;foam.material.uniforms.uTime.value=time;breezeMat.userData.breezeTime.value=time;needle.rotation.z=states.gauge?-.08:-.4+Math.sin(time*1.2)*.012;if(states.sluice)wheel.rotation.z+=dt*.22;if(states.ferry)departure=Math.min(1,departure+dt/24);const ease=departure*departure*(3-2*departure);ferryMesh.position.set(-10-Math.sin(ease*1.1)*6,Math.sin(time*.74)*.025,25+ease*20);ferryMesh.rotation.y=-ease*.45;ferryMesh.rotation.z=Math.sin(time*.59)*.007;},
    materials:[mat,breezeMat,mineralMat,wetMat,sea.material,foam.material],
    artStats:{coast:'Authored Marlbank harbour — fractured tidal shore and working aprons',seed:473819,staticBatches:19+(groundDetail.wetTriangles>0?1:0),groundDetail}
  };
}
