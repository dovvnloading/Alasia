import * as THREE from './vendor/three.module.js';
import { Batch, seeded, palette as P, rope, crate, barrel, sacks, lantern, stoneWall, quilt, fishBasket, ropeCoil } from './world-art.js';

// Marlbank is an authored working shore. Coordinates stay in world metres; characters are ~2m tall.
const SHORE=[[-22,-32],[-14,-36],[-4,-37],[7,-35],[15,-31],[20,-23],[23,-11],[23,1],[20,11],[14,17],[5,19],[-6,19],[-15,17],[-19,10],[-21,1],[-24,-13],[-24,-24]];
const GROUND = (x,z) => z>=0 ? 0 : z<=-6 ? .8 : -z*.8/6;
function inside(x,z,poly=SHORE){let yes=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[i],b=poly[j];if((a[1]>z)!==(b[1]>z)&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])yes=!yes;}return yes;}
function clipped(poly,edge,keepAbove){const out=[];for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length],ina=keepAbove?a[1]>=edge:a[1]<=edge,inb=keepAbove?b[1]>=edge:b[1]<=edge;if(ina)out.push(a);if(ina!==inb){const t=(edge-a[1])/(b[1]-a[1]);out.push([a[0]+t*(b[0]-a[0]),edge]);}}return out;}
function fillShape(batch,poly,yFn,color){const vertices=poly.map(p=>new THREE.Vector2(p[0],p[1])),tris=THREE.ShapeUtils.triangulateShape(vertices,[]);for(const tri of tris){const [a,b,c]=tri.map(i=>[poly[i][0],yFn(poly[i][0],poly[i][1]),poly[i][1]]);batch.triangle(a,c,b,color);}}
function rock(batch,x,y,z,s,rand,color=P.stoneDark){const rows=4;for(let i=0;i<rows;i++){const k=1-i/rows;batch.box(x+(rand()-.5)*s*.12,y+s*.16+i*s*.24,z+(rand()-.5)*s*.12,s*(.55+k*.45),s*.27,s*(.5+k*.45),color,(rand()-.5)*.25,.86+rand()*.14);}}
function pathAt(x,z){return (z>2&&z<18&&x>-16.6&&x<15.1)||(Math.abs(x+Math.sin(z*.10)*1.5)<4.5&&z>-28&&z<10)||(x>-12&&x<0&&z>-8&&z<-3)||(x>2&&x<15&&z>-2&&z<3)||(x>-10&&x<11&&z>-31&&z<-19);}

function makeHouse(scene,material,colliders,occluders,x,z,w,d,h,rand,variant=0){
  const b=new Batch(),y=GROUND(x,z);colliders.push({x,z,w:w+.25,d:d+.25});
  b.box(x,y+.42,z,w+.18,.84,d+.18,P.stoneDark);
  for(let row=0;row<3;row++){for(let xx=-w/2+.36;xx<w/2;xx+=.72){const pos=xx+(row%2)*.28;if(pos>w/2-.15)continue;for(const side of [-1,1])b.box(x+pos,y+.16+row*.28,z+side*(d/2+.035),.67,.25,.14,rand()>.5?P.stone:P.stoneLight);}for(let zz=-d/2+.4;zz<d/2;zz+=.77)for(const side of [-1,1])b.box(x+side*(w/2+.04),y+.16+row*.28,z+zz,.14,.25,.70,P.stone);}
  b.box(x,y+.8+(h-.8)/2,z,w,h-.8,d,variant===2?0xa4a69a:P.plaster);
  for(let i=0;i<65;i++){const xx=x+(rand()-.5)*(w-.3),zz=z+d/2+.012,yy=y+.88+rand()*(h-.95);b.box(xx,yy,zz,.08+rand()*.48,.05+rand()*.28,.025,rand()>.5?0xa3a596:0xbfc0ae);}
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
  const pitch=.66,over=.48,hw=w/2+over,peak=hw*pitch;
  for(let yy=.12;yy<peak;yy+=.24){const ww=(peak-yy)/pitch*2;for(const end of [-1,1])b.box(x,y+h+yy,z+end*d/2,ww,.24,.18,P.plaster);}
  for(const end of [-1,1]){b.beam([x-hw,y+h,z+end*(d/2+.25)],[x,y+h+peak,z+end*(d/2+.25)],.16,.19,P.timberDark);b.beam([x+hw,y+h,z+end*(d/2+.25)],[x,y+h+peak,z+end*(d/2+.25)],.16,.19,P.timberDark);}
  for(let sx=-hw+.18;sx<hw;sx+=.35){const yy=y+h+peak-Math.abs(sx)*pitch;let col=0;for(let sz=-d/2-.45;sz<d/2+.45;sz+=.48){const variation=rand(),cc=variant===1?(variation>.72?0x8b8073:0x74746a):(variation>.78?P.roofLight:P.roof);b.box(x+sx,yy+.055+(rand()-.5)*.035,z+sz+(Math.floor((sx+hw)/.35)%2)*.07,.37,.14,.52,cc,0,.92+rand()*.08);col++;}}
  for(let zz=-d/2-.38;zz<d/2+.5;zz+=.45)b.box(x,y+h+peak+.14,z+zz,.40,.20,.43,P.roofLight);
  const cx=x+w*.29,cz=z-d*.16;for(let j=0;j<7;j++)b.box(cx,y+h+peak*.64+j*.25,cz,.6,.23,.65,j%3?P.stoneDark:P.stone);b.box(cx,y+h+peak*.64+1.68,cz,.82,.12,.86,P.stoneDark);b.box(cx,y+h+peak*.64+1.76,cz,.46,.08,.51,0x333b39);
  // Repairs, salt blooms and a practical canopy give the buildings their working history.
  for(let i=0;i<20;i++)b.box(x+(rand()-.5)*(w-.4),y+.85+rand()*.4,front+.02,.10+rand()*.25,.04+rand()*.13,.025,P.chalk);
  const ax=x+w*.27,az=front+1.03;for(const side of [-1,1])b.box(ax+side*.94,y+1.37,az+.44,.09,2.74,.09,P.timberDark);
  for(let j=0;j<8;j++){const xx=ax-.9+j*.26;b.box(xx,y+2.92,az-.1,.28,.08,1.63,j%4===0?0x8a8b79:0xaaa994);b.box(xx,y+2.76,az+.72,.28,.3,.065,j%4===0?0x8a8b79:0xaaa994);}
  lantern(b,x-w*.30,y+1.85,front+.24);
  const m=b.mesh('Marlbank house — plaster, framing and individual shingles',material);m.userData.occluder=true;scene.add(m);occluders.push(m);
  return {x,z,w,d,h};
}

function makeWillow(batch,x,z,scale,rand){
  const y=GROUND(x,z),height=3.3*scale;
  for(let i=0;i<7;i++){const k=i/7;batch.box(x+Math.sin(k*2.8)*.24*scale,y+(i+.5)*height/7,z+Math.sin(k*4)*.12*scale,(.45-k*.19)*scale,height/7*1.06,(.4-k*.16)*scale,i%2?0x635f50:0x77705c);}
  const branches=[[-1.3,.4,.4],[1.15,.6,.3],[.2,.85,-1.3],[-.3,.7,1.15]];
  for(let j=0;j<branches.length;j++){const q=branches[j],cx=x+q[0]*scale,cz=z+q[2]*scale,cy=y+height+q[1]*scale;batch.beam([x+.2*scale,y+height*.66,z],[cx,cy,cz],.14*scale,.15*scale,0x645e50);const rx=(1.65+rand()*.25)*scale,rz=(1.30+rand()*.3)*scale,ry=(.75+rand()*.35)*scale,step=.32*scale;
    for(let ix=-rx;ix<=rx;ix+=step)for(let iz=-rz;iz<=rz;iz+=step)for(let iy=-ry;iy<=ry;iy+=step){const dd=(ix*ix)/(rx*rx)+(iz*iz)/(rz*rz)+(iy*iy)/(ry*ry);if(dd>1||rand()<.16)continue;const edge=dd>.6,cc=iy>0?(rand()>.5?P.leafLight:0x7e8c73):rand()>.5?P.leaf:0x63775e;batch.box(cx+ix+(rand()-.5)*.14,cy+iy,cz+iz,step*(edge?.9:1.15),step*.76,step*(edge?.9:1.1),cc,0,.88+rand()*.12);}
    for(let k=0;k<5;k++){const a=k*1.33+j*.4,xx=cx+Math.cos(a)*rx*.8,zz=cz+Math.sin(a)*rz*.8,drop=(.7+rand())*scale;for(let p=0;p<drop;p+=.24*scale)batch.box(xx+Math.sin(p*2)*.12*scale,cy-.1-p,zz,.18*scale,.25*scale,.23*scale,p>.6?0x7d8a71:0x6c7e65);}
  }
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
function makeDocks(batch,colliders,rand){
  for(let z=16.0;z<22;z+=.29)batch.box(-10,.02,z,3.40,.17,.265,rand()>.5?P.timberLight:P.timber);
  for(const x of [-11.4,-8.6]){batch.box(x,-.3,19.0,.22,.4,6.3,P.timberDark);for(let z=16.3;z<22;z+=2.5){batch.box(x,-.5,z,.31,2.9,.31,P.timberDark);batch.box(x,.98,z,.39,.10,.39,P.timberLight);for(let i=0;i<4;i++)batch.box(x,.66+i*.07,z,.36,.035,.36,0x9e977e);}}
  for(const x of [-11.40,-8.60]){batch.beam([x,-1.0,17],[x,-.15,19],.12,.14,P.timberDark);batch.beam([x,-1.0,20],[x,-.15,21.8],.12,.14,P.timberDark);}
  for(let j=0;j<3;j++)batch.box(-10+(j-1)*.25,.13,18.8,1.0,.09,.22,P.timberLight,.23);
  // Smaller work jetty to the east with a hoist and tied stores.
  for(let x=8.5;x<15.0;x+=.29)batch.box(x,-.04,18.6,.265,.17,2.3,P.timber);
  for(const x of [9,11.7,14.5])for(const z of [17.8,19.3])batch.box(x,-.8,z,.27,2.7,.27,P.timberDark);
  batch.box(13.7,1.65,18.1,.30,3.7,.30,P.timberDark);batch.beam([13.7,3.3,18.1],[11.8,3.3,19.8],.22,.24,P.timberDark);batch.beam([13.7,1.7,18.1],[12.3,3.3,19.4],.13,.13,P.timber);rope(batch,[12.0,3.3,19.7],[12.0,.45,19.7],0,0xa39d86,10);crate(batch,12.0,.0,19.7,.70);crate(batch,9.2,.05,18.6,.72,.08);
}
function createSea(scene,quality){
  const sea=new THREE.Mesh(new THREE.PlaneGeometry(320,320,quality==='low'?55:120,quality==='low'?55:120),new THREE.ShaderMaterial({uniforms:{uTime:{value:0},uBase:{value:new THREE.Color(0x657983)},uLight:{value:new THREE.Color(0x9faeb0)}},vertexShader:`uniform float uTime; varying vec3 vWorld; varying float vWave; void main(){ vec3 p=position; float t=uTime; float h=sin(p.x*.23+t*.5)*.055+sin(p.y*.32+p.x*.09+t*.32)*.045+sin(p.x*.81+p.y*.45+t*.7)*.012; p.z+=h; vWave=h; vWorld=(modelMatrix*vec4(p,1.)).xyz; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }`,fragmentShader:`uniform float uTime;uniform vec3 uBase;uniform vec3 uLight; varying vec3 vWorld;varying float vWave;void main(){vec2 p=vWorld.xz; float broad=sin(p.x*.15+p.y*.11+uTime*.11)*.5+.5;float r=sin(p.x*2.1+p.y*.40+sin(p.y*.7+uTime*.24)*1.3+uTime*.6);float ripple=smoothstep(.86,.99,r)*.055;float glint=smoothstep(.985,1.,sin(p.x*1.6+p.y*2.2+uTime*.3))*smoothstep(.50,.97,broad)*.08; vec3 color=mix(uBase,uLight,.10+broad*.09+vWave*.55+ripple+glint);gl_FragColor=vec4(color,1.);#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}`,side:THREE.DoubleSide}));
  // GLSL preprocessor directives must begin their own line.
  sea.material.fragmentShader=sea.material.fragmentShader.replace(';#include',';\n#include');sea.rotation.x=-Math.PI/2;sea.position.y=-1.12;sea.receiveShadow=false;sea.name='The Inner Sound — slow grey tidal water';scene.add(sea);return sea;
}
function addSign(scene,x,y,z,text,angle=0){const canvas=document.createElement('canvas');canvas.width=512;canvas.height=128;const ctx=canvas.getContext('2d');ctx.fillStyle='#62675e';ctx.fillRect(0,0,512,128);ctx.strokeStyle='#a5aa95';ctx.lineWidth=3;ctx.strokeRect(7,7,498,114);ctx.font='600 31px Georgia, serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#dfdfcb';ctx.fillText(text.toUpperCase(),256,66);const tex=new THREE.CanvasTexture(canvas);tex.colorSpace=THREE.SRGBColorSpace;const m=new THREE.Mesh(new THREE.PlaneGeometry(2.25,.56),new THREE.MeshStandardMaterial({map:tex,roughness:1}));m.position.set(x,y,z);m.rotation.y=angle;scene.add(m);return m;}

export function createWorld(scene,{quality='high'}={}){
  const rand=seeded(473819),mat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.96,metalness:.015}),ground=new Batch(),stone=new Batch(),detail=new Batch(),plants=new Batch(),north=new Batch(),colliders=[],occluders=[],animated=[];
  const bounds={minX:-27,maxX:27,minZ:-39,maxZ:29};
  // Land mass is a continuous cut coastline, with strata and a gentle repaired rise.
  fillShape(ground,SHORE,()=>-2.65,0x59645f);
  for(let z=-38;z<20;z+=2){let strip=clipped(clipped(SHORE,z,true),z+2,false);if(strip.length>2)fillShape(ground,strip,(x,zz)=>GROUND(x,zz)-.08,P.earth);}
  for(let i=0;i<SHORE.length;i++){const a=SHORE[i],b=SHORE[(i+1)%SHORE.length],dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz),nx=dz/length,nz=-dx/length;ground.quad([a[0],-.09+GROUND(...a),a[1]],[a[0],-2.65,a[1]],[b[0],-2.65,b[1]],[b[0],-.09+GROUND(...b),b[1]],0x656e66,.9);
    for(let p=.25;p<length;p+=.64){const t=p/length,x=a[0]+dx*t,z=a[1]+dz*t,h=GROUND(x,z);for(let row=0;row<3;row++){const inset=(row-1)*.13,ww=.53+rand()*.45;stone.box(x+nx*inset,h-.20-row*.45,z+nz*inset,ww,.30+rand()*.22,.53+rand()*.4,row===0?P.stone:0x68736b,rand()*.3);}if(rand()>.76)rock(stone,x+nx*.65,-1.04,z+nz*.65,.6+rand()*.55,rand);}
  }
  // Individual uneven paving stones, inset edges and scattered repair plates.
  for(let z=-31;z<18;z+=.48)for(let x=-17;x<16;x+=.64){const xx=x+(Math.floor((z+31)/.48)%2)*.30;if(!inside(xx,z)||!pathAt(xx,z))continue;const y=GROUND(xx,z),v=rand(),cc=v>.91?0xa9ab9d:v>.68?0x90978b:v>.30?0x838c83:0x7a847b;ground.box(xx,y-.005,z,.59+rand()*.045,.105,.435+rand()*.025,cc,(rand()-.5)*.035,.96+rand()*.04);if(v>.978)ground.box(xx+.08,y+.053,z+.08,.17,.014,.065,P.chalk);}
  for(const x of [-4.85,4.85])for(let z=-25;z<2;z+=.57)ground.box(x+Math.sin(z*.1)*-.8,GROUND(x,z)+.035,z,.20,.14,.53,P.stoneLight);
  // Gauge Steps: six broad repaired courses; side stair cheeks expose the failed survey cut.
  for(let i=0;i<6;i++){const z=-.5-i*.9,y=GROUND(0,z);ground.box(-.3,y-.035,z,7.8,.17,.86,i%2?P.stone:P.stoneLight);for(const x of [-4.45,4.05])stone.box(x,y+.24,z,.48,.55,.88,P.stone);}
  for(const x of [-4.45,4.05]){stone.box(x,.70,-4.1,.51,.07,2.9,P.chalk);stone.box(x,.49,-1.0,.51,.07,1.4,P.chalk);}
  // Quay wall, tie posts and flood marks.
  for(let x=-14.5;x<14.5;x+=.74){if(x>-12&&x<-8)continue;stone.box(x,-.28,18.2,.70,.53,.58,P.stone);stone.box(x,.04,18.2,.73,.16,.72,P.stoneLight);if(Math.round(x*100)%3===0)stone.box(x,-.44,18.52,.42,.035,.02,P.chalk);}
  for(const x of [-14.5,-6,1.5,6.8,15]){const z=17.3;colliders.push({x,z,w:.38,d:.38});detail.box(x,.52,z,.28,1.12,.29,P.timberDark);detail.box(x,1.13,z,.34,.10,.36,P.timberLight);for(let i=0;i<5;i++)detail.box(x,.48+i*.065,z,.33,.037,.34,0xa79f86);}
  rope(detail,[-6,1.0,17.3],[1.5,1.0,17.3],.40);rope(detail,[1.5,1.0,17.3],[6.8,1.0,17.3],.34);
  makeDocks(detail,colliders,rand);
  const ferryBatch=new Batch();makeBoat(ferryBatch,0,0,rand,1,false);const ferryMesh=ferryBatch.mesh('Marlbank ferry — the long board',mat);ferryMesh.position.set(-10,0,25);scene.add(ferryMesh);
  makeBoat(detail,18,26,rand,.76);
  // Harbour houses stay beside broad combat lanes.
  makeHouse(scene,mat,colliders,occluders,-10,5.0,6.3,5.1,3.7,rand,0);
  makeHouse(scene,mat,colliders,occluders,9.2,6.1,6.5,5.3,3.9,rand,1);
  makeHouse(scene,mat,colliders,occluders,-15,-14.4,6.5,5.8,4.0,rand,2);
  makeHouse(scene,mat,colliders,occluders,15,-14.6,5.7,5.3,3.5,rand,0);
  // An open netmaker's lean-to left of the gauge, with weighted hanging nets.
  for(const x of [-15.8,-11.2])for(const z of [-5,-1.5])detail.box(x,1.65,z,.17,3.3,.17,P.timberDark);
  for(let x=-16;x<-11;x+=.29)detail.box(x,3.37,-3.25,.31,.09,4.0,rand()>.6?0x969b83:0xa6aa93);
  for(let x=-15.7;x<=-11.2;x+=.25)rope(detail,[x,2.8,-4.95],[x,1.0+Math.sin(x)*.18,-4.95],.04,0x8f9982,5);
  for(let y=1.2;y<2.9;y+=.23)rope(detail,[-15.7,y,-4.95],[-11.2,y,-4.95],.07,0x8f9982,8);
  for(let x=-15.5;x<-11.1;x+=.55)detail.box(x,1.05,-4.95,.10,.17,.10,0x5a6660);
  colliders.push({x:-13.5,z:-4.95,w:4.9,d:.35});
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
    for(let j=0;j<3;j++){const t=.25+j*.22,cx=ax+(bx-ax)*t,cz=az+(bz-az)*t,cy=ay+(by-ay)*t-Math.sin(t*Math.PI)*.21,angle=-Math.atan2(bz-az,bx-ax),cc=j===1?0x98796c:0x939b88;
      for(let row=0;row<5;row++)for(let col=0;col<4;col++){const xx=(col-1.5)*.19,yy=cy-.13-row*.22;detail.box(cx+Math.cos(angle)*xx,yy,cz-Math.sin(angle)*xx,.20,.23,.055,(row+col)%4===0?(j===1?0xa38b7c:0xa8ae9a):cc,angle);}
      for(const side of [-1,1])detail.box(cx+Math.cos(angle)*side*.26,cy+.025,cz-Math.sin(angle)*side*.26,.045,.12,.07,P.timberLight,angle);
    }
  }
  // A shallow timber patch crosses an old pavement settlement without blocking movement.
  for(const [x,z,w,d] of [[-1.2,7.3,2.0,1.45],[2.8,15.9,1.7,1.1]]){detail.box(x,.052,z,w+.12,.025,d+.12,0x58665e);for(let zz=-d/2+.10;zz<d/2;zz+=.20){detail.box(x,.079,z+zz,w,.055,.18,rand()>.5?P.timber:P.timberLight,.025);for(const side of [-1,1])detail.box(x+side*w*.42,.111,z+zz,.026,.012,.026,P.iron);}}
  // Low, irregular patches break the meadow surface into damp soil, moss and wiry growth.
  for(let i=0;i<950;i++){const x=-23+rand()*46,z=-35+rand()*53;if(!inside(x,z)||pathAt(x,z)||colliders.some(c=>Math.abs(x-c.x)<c.w/2+.1&&Math.abs(z-c.z)<c.d/2+.1))continue;const v=rand();ground.box(x,GROUND(x,z)-.025,z,.18+rand()*.85,.035,.15+rand()*.7,v>.65?0x7d826c:v>.30?0x6a7565:0x838570,(rand()-.5)*.45,.97);}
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
  for(let z=-8;z<2;z+=.8){detail.box(17.7,GROUND(17.7,z)+.07,z,2.25,.15,.74,0x657264);for(let j=0;j<8;j++){const x=16.7+rand()*2,zz=z+(rand()-.5)*.8;for(let k=0;k<3;k++)plants.box(x+(rand()-.5)*.11,GROUND(x,zz)+.25+rand()*.15,zz,.045,.44+rand()*.35,.045,P.reed);}}
  for(let z=-8;z<3;z+=1.25){detail.box(16.2,GROUND(16.2,z)+.48,z,.12,.95,.12,P.timberDark);if(z<1.75)detail.box(16.2,GROUND(16.2,z)+.64,z+.6,.055,.07,1.32,P.timber);}
  // South Cut's machine has an explicit load path: gate -> screw -> iron tie -> masonry.
  const sy=.8;for(const side of [-1,1]){const xx=side*4.2;for(let row=0;row<12;row++)for(let k=0;k<3;k++)north.box(xx+(k-1)*.65,sy+.26+row*.42,-31.5,.62,.39,2.2,row%3?P.stone:P.stoneLight);north.box(xx,sy+5.34,-31.5,2.4,.30,2.65,P.stoneLight);north.box(xx,sy+3.3,-30.31,1.9,.14,.11,P.iron);north.box(xx,sy+1.5,-30.31,1.9,.14,.11,P.iron);colliders.push({x:xx,z:-31.5,w:2.3,d:2.65});}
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
  for(let i=0;i<630;i++){const x=-23+rand()*46,z=-35+rand()*52;if(!inside(x,z)||pathAt(x,z)||colliders.some(c=>Math.abs(c.x-x)<c.w*.65&&Math.abs(c.z-z)<c.d*.65))continue;const y=GROUND(x,z),s=.12+rand()*.13;for(let j=0;j<3;j++)plants.box(x+(rand()-.5)*.25,y+s*.7,z+(rand()-.5)*.25,.065,s*(.9+rand()),.06,rand()>.5?P.grass:0x8b9276);if(i%5===0){plants.box(x+.07,y+.28,z,.035,.4,.035,0x7a846d);plants.box(x+.07,y+.50,z,.12,.09,.12,0xb3b39a);}}
  for(let i=0;i<85;i++){const a=rand()*Math.PI*2,r=17+rand()*7,x=Math.sin(a)*r,z=-9+Math.cos(a)*r;if(!inside(x,z)||pathAt(x,z)||colliders.some(c=>Math.abs(c.x-x)<c.w/2+1&&Math.abs(c.z-z)<c.d/2+1))continue;rock(stone,x,GROUND(x,z)-.08,z,.28+rand()*.65,rand,rand()>.5?P.stoneDark:P.stone);}
  // Worn survey signs are physically set into their streets.
  addSign(scene,-10,3.0,7.65,'Low Quay');addSign(scene,9.2,3.35,8.78,'Marlbank stores');addSign(scene,0,5.37,-30.88,'South Cut');
  const foam=new Batch();for(let i=0;i<160;i++){const x=-35+rand()*70,z=19+rand()*18;if((x>-13&&x<-7&&z<29)||rand()>.6)continue;foam.box(x,-1.04+(rand()-.5)*.03,z,.24+rand()*1.4,.012,.025+rand()*.04,0xb0beb9,.05+rand()*.08);}
  scene.add(ground.mesh('Continuous terrain and individually laid paving',mat,false),stone.mesh('Coastal masonry, survey steps and mineral strata',mat),detail.mesh('Working harbour props, ferry, rope and timber',mat),plants.mesh('Fine voxel willows and shore planting',mat),north.mesh('South Cut tidal machine and load-bearing piers',mat),foam.mesh('Broken surf traces',mat,false));
  const sea=createSea(scene,quality);
  // Distant rock shoulders keep the horizon inhabited without adding collision obligations.
  const horizon=new Batch();for(const [cx,cz,scale] of [[-53,-51,1.0],[49,-57,.8],[-63,5,.65],[60,23,.65],[14,-74,1.3]]){for(let j=0;j<7;j++){const xx=cx+(rand()-.5)*18*scale,zz=cz+(rand()-.5)*8*scale;rock(horizon,xx,-1.25,zz,(4+rand()*5)*scale,rand,0x7e8b80);}}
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
    update(dt,time){sea.material.uniforms.uTime.value=time;needle.rotation.z=states.gauge?-.08:-.4+Math.sin(time*1.2)*.012;if(states.sluice)wheel.rotation.z+=dt*.22;if(states.ferry)departure=Math.min(1,departure+dt/24);const ease=departure*departure*(3-2*departure);ferryMesh.position.set(-10-Math.sin(ease*1.1)*6,Math.sin(time*.74)*.025,25+ease*20);ferryMesh.rotation.y=-ease*.45;ferryMesh.rotation.z=Math.sin(time*.59)*.007;},
    materials:[mat,sea.material],
    artStats:{coast:'Authored Marlbank harbour',seed:473819,staticBatches:18}
  };
}
