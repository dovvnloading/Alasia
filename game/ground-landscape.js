// Close and middle-distance landscape art for Marlbank. No gameplay state.
// Dimensions in metres, using the same authored ground height as the world.
const TAU=Math.PI*2;
const mix=(a,b,t)=>{const c=s=>Math.round(((a>>s)&255)*(1-t)+((b>>s)&255)*t);return (c(16)<<16)|(c(8)<<8)|c(0);};
const pick=(values,rand)=>values[Math.floor(rand()*values.length)];
const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
const smooth=(a,b,v)=>{const t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t);};

export function settPalette(x,z,color){
  // Broad, asymmetric repair zones make construction history readable at ARPG scale.
  const old= .5+.5*Math.sin(x*.38+z*.24+Math.sin(z*.29)*1.6);
  const apron=smooth(3,9,z)*(1-smooth(16,19,z));
  const salt=smooth(15.2,18,z);
  const ridge=1-smooth(-25,-17,z);
  const repairs=smooth(.35,.84,.5+.5*Math.sin(x*.88-z*.44+Math.cos(z*.35)*1.2));
  const cart=14.4-2.7*smooth(3,13,z);
  const wheel=(1-smooth(.12,.48,Math.abs(Math.abs(x-cart)-.91)))*smooth(3,6,z)*(1-smooth(15,18,z));
  let c=mix(color,0x827966,.42*old);
  c=mix(c,0x899596,.25*apron*(1-old));
  c=mix(c,0x596663,.25*ridge+.20*repairs);
  c=mix(c,0xa8a18b,.24*salt);
  c=mix(c,0x5e6158,.30*wheel);
  return c;
}

export function mortarColor(x,z){
  const t=.5+.5*Math.sin(x*.82+z*.62+Math.sin(z*.49));
  return mix(0x4d5758,0x687064,t);
}

// An eight-cornered, irregular bevel with shaded shoulders and faceted tops.
// Faces are wound upwards/outwards; all stones fit within the old sett cell.
// The random stream is independent of gameplay's placement stream.
function stone(batch,{x,y,z,w,d,color,angle,rand,broken=false}){
  const cs=Math.cos(angle),sn=Math.sin(angle);
  const dx=w/2,dz=d/2;
  const cut=()=>Math.min(w,d)*(.085+rand()*.18);
  const c0=cut(),c1=cut(),c2=cut(),c3=cut();
  // Ring winds clockwise viewed from above (positive Y normal).
  const ring=[
    [-dx,-dz+c0],[-dx,dz-c1],[-dx+c1,dz],[dx-c2,dz],
    [dx,dz-c2],[dx,-dz+c3],[dx-c3,-dz],[-dx+c0,-dz]
  ];
  const world=(u,v,h)=>[x+u*cs+v*sn,y+h,z-u*sn+v*cs];
  const top=ring.map(([u,v])=>world(u*.87,v*.86,0));
  const base=ring.map(([u,v])=>world(u,v,-.039));
  const center=world((rand()-.5)*w*.15,(rand()-.5)*d*.13,.0015);
  const highlight=pick([0x9da399,0xb1ada0,0x7f8e8a],rand);
  const dark=mix(color,0x4b5657,.20+rand()*.20);
  for(let j=0;j<8;j++){
    const k=(j+1)%8;
    batch.triangle(center,top[j],top[k],mix(color,highlight,.04+rand()*.12),.94+rand()*.10);
    batch.quad(base[j],base[k],top[k],top[j],dark,.79+(j%4)*.048);
  }
  // Dark, narrow surface fractures on select large slabs, clipped to the inner top.
  if(broken){
    const a=world(-w*.30,-d*.17,.004),b=world(-w*.06,d*.04,.004),c=world(w*.24,-d*.11,.004);
    const edge=p=>[p[0]+.008*cs,p[1],p[2]-.008*sn];
    batch.quad(a,b,edge(b),edge(a),0x545e5d);
    batch.quad(b,c,edge(c),edge(b),0x56615e);
  }
}

export function addHandSetPaving(batch,{x,y,z,w,d,color,angle,rand,allowSplit=true}){
  const repaired=allowSplit&&rand()<.20;
  const tone=settPalette(x,z,color);
  const top=y+(rand()-.5)*.009;
  // Leave a wider recessed bed visible, not an edge-to-edge tiled floor.
  const ww=w*(.87+rand()*.08),dd=d*(.83+rand()*.12);
  if(repaired){
    const split=.40+rand()*.20, gap=.022;
    const left=ww*split-gap/2,right=ww-left-gap;
    stone(batch,{x:x-ww/2+left/2,y:top,z,w:left,d:dd,color:mix(tone,0x766d60,.28),angle:0,rand});
    stone(batch,{x:x+ww/2-right/2,y:top-.002,z,w:right,d:dd*.92,color:mix(tone,0x98a29b,.24),angle:0,rand});
  }else{
    stone(batch,{x,y:top,z,w:ww,d:dd,color:tone,angle:angle+(rand()-.5)*.025,rand,broken:rand()<.24});
  }
  return repaired?2:1;
}

function distanceToEdge(x,z,shore){
  let best=Infinity;
  for(let i=0;i<shore.length;i++){
    const a=shore[i],b=shore[(i+1)%shore.length],dx=b[0]-a[0],dz=b[1]-a[1];
    const t=clamp(((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz),0,1);
    best=Math.min(best,Math.hypot(x-a[0]-t*dx,z-a[1]-t*dz));
  }
  return best;
}
function clear(options,x,z,r,avoidPaving=true){
  const {shore,inside,pathAt,pavingMargin,colliders,exclusions=[],surfaceBreaks=[]}=options;
  if(surfaceBreaks.some(e=>Math.abs(z-e)<r))return false;
  if(distanceToEdge(x,z,shore)<r+.22)return false;
  if([...colliders,...exclusions].some(c=>Math.abs(x-c.x)<c.w/2+r+.12&&Math.abs(z-c.z)<c.d/2+r+.12))return false;
  const valid=(px,pz)=>inside(px,pz)&&(!avoidPaving||!pathAt(px,pz)||pavingMargin(px,pz)<-.65);
  if(!valid(x,z))return false;
  for(let i=0;i<8;i++){const a=i*TAU/8;if(!valid(x+Math.cos(a)*r,z+Math.sin(a)*r))return false;}
  return true;
}

// Soft, irregular deposits graded into the substrate instead of hard square
// decals. The perimeter uses the underlying colour field, the middle is mottled.
export function soilDeposit(batch,{x,z,rx,rz,angle,baseY,heightAt,baseColor,color,rand}){
  const n=9,cs=Math.cos(angle),sn=Math.sin(angle);
  const points=Array.from({length:n},(_,i)=>{
    const a=-i*TAU/n,r=.75+rand()*.25,u=Math.cos(a)*rx*r,v=Math.sin(a)*rz*r;
    return [x+u*cs-v*sn,z+u*sn+v*cs];
  });
  const center=[x,heightAt(x,z)+baseY,z];
  const inner=points.map(([px,pz])=>[x+(px-x)*.57,z+(pz-z)*.57]);
  const pt=([px,pz],c)=>batch.vertex(px,heightAt(px,pz)+baseY,pz,0,1,0,c);
  const ci=batch.vertex(...center,0,1,0,color);
  const inIds=inner.map(p=>pt(p,mix(baseColor(p[0],p[1]),color,.80)));
  const outIds=points.map(p=>pt(p,mix(baseColor(p[0],p[1]),color,.10)));
  for(let i=0;i<n;i++){const j=(i+1)%n;batch.indices.push(ci,inIds[i],inIds[j],inIds[i],outIds[i],outIds[j],inIds[i],outIds[j],inIds[j]);}
}

function flatRibbon(batch,a,b,w,surface,color){
  const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
  if(len<.0001)return;
  const nx=-dz/len*w/2,nz=dx/len*w/2;
  const p=(v,s)=>[v[0]+s*nx,surface(v[0]+s*nx,v[1]+s*nz),v[1]+s*nz];
  batch.quad(p(a,1),p(b,1),p(b,-1),p(a,-1),color);
}
function pebble(batch,x,z,r,surface,rand,color){
  const a=rand()*TAU,h=.032+r*.32;
  const ring=Array.from({length:5},(_,i)=>{
    const t=a-i*TAU/5,k=r*(.65+rand()*.35);
    const px=x+Math.cos(t)*k,pz=z+Math.sin(t)*k*.75;
    return [px,surface(px,pz),pz];
  });
  const peak=[x+r*.16,surface(x,z)+h,z-r*.10];
  for(let i=0;i<5;i++)batch.triangle(peak,ring[i],ring[(i+1)%5],color,.82+rand()*.17);
}
function blade(batch,x,z,y,a,w,h,bend,color){
  const cs=Math.cos(a),sn=Math.sin(a);
  const l=[x-sn*w/2,y,z+cs*w/2],r=[x+sn*w/2,y,z-cs*w/2];
  const ml=[x+cs*bend*.35-sn*w*.31,y+h*.59,z+sn*bend*.35+cs*w*.31];
  const mr=[x+cs*bend*.35+sn*w*.31,y+h*.59,z+sn*bend*.35-cs*w*.31];
  const tip=[x+cs*bend,y+h,z+sn*bend];
  batch.quad(l,r,mr,ml,color,.82);batch.triangle(ml,mr,tip,color);
  batch.quad(r,l,ml,mr,color,.73);batch.triangle(mr,ml,tip,color,.89);
}
function grassCluster(batch,x,z,heightAt,rand,quality,reed){
  const blades=quality==='balanced'?5:9;
  const colors=reed?[0x7a8060,0x9b9670,0x626f56,0x898a68]:[0x5c7058,0x6c825f,0x7b8966,0x92906d];
  for(let i=0;i<blades;i++){
    const a=rand()*TAU,r=Math.sqrt(rand())*.115,px=x+Math.cos(a)*r,pz=z+Math.sin(a)*r;
    const h=reed?.23+rand()*.26:.12+rand()*.18;
    blade(batch,px,pz,heightAt(px,pz)+.015,a,.032+rand()*.028,h,.055+rand()*.12,pick(colors,rand));
  }
}

// Dense belts rather than evenly scattered single grass cubes. Interleave
// open ground and pockets of coastal plants. The full footprint is checked.
export function addCoastalBeds(batch,options){
  const {heightAt,rand,quality='high'}=options;
  const regions=[
    [-19,1,3.9,9,'grass'],[-18.4,-10,4.5,10,'reed'],[-19.4,-25,3.6,8,'grass'],
    [19,-5,3.4,11,'reed'],[17.3,7,4.2,10,'grass'],[11.8,-17.5,4.8,7,'grass'],
    [13.2,-26,5.3,7,'reed'],[-13.3,-24,5.8,6,'grass'],[-10.4,-10,3.5,5,'grass'],
    [-14.6,2.2,4,5,'grass'],[-15.5,12.5,4.4,4.5,'reed'],[18.5,-22.6,4.6,7,'grass']
  ];
  const stats={beds:0,grassClumps:0,shingle:0},reserved=[];
  for(const [cx,cz,w,d,kind] of regions){
    let bedCount=0;
    const step=quality==='balanced'?.78:.53;
    for(let v=-d/2;v<d/2;v+=step)for(let u=-w/2;u<w/2;u+=step){
      const x=cx+u+(rand()-.5)*step*.8,z=cz+v+(rand()-.5)*step*.8;
      const field=.5+.5*Math.sin(x*1.15+z*.84+Math.sin(z*.61)*1.4);
      if(rand()>.44+field*.40||!clear(options,x,z,.30))continue;
      grassCluster(batch,x,z,heightAt,rand,quality,kind==='reed');
      stats.grassClumps++;bedCount++;
      reserved.push({x,z,w:.33,d:.33});
      if(rand()<.30){
        const px=x+.10,pz=z-.10;
        pebble(batch,px,pz,.065+rand()*.06,(a,b)=>heightAt(a,b)+.014,rand,pick([0x747b72,0x9b9c87,0x666e68],rand));
        stats.shingle++;
      }
    }
    if(bedCount>0)stats.beds++;
  }
  return {stats,reserved};
}

// Repeated working arrangements: they are deliberate places, not just litter.
// All are low-profile; existing physics and interactable identities stay intact.
export function addHarborVignettes(batch,options){
  const {heightAt,rand,quality='high'}=options;
  const sites=[
    {x:-15.7,z:11.6,kind:'net'}, {x:-17.2,z:4.8,kind:'net'},
    {x:15.7,z:10.8,kind:'cargo'},{x:18.1,z:5.8,kind:'cargo'},
    {x:12.6,z:-8.8,kind:'reeds'},{x:18.6,z:-10.5,kind:'reeds'},
    {x:-12.8,z:-23.3,kind:'mason'},{x:11.9,z:-28.2,kind:'mason'},
    {x:-10.4,z:-10.3,kind:'mason'},{x:-15.8,z:-6.5,kind:'net'}
  ];
  const stats={netMats:0,cargoPatches:0,reedMats:0,stoneRepairs:0},reserved=[];
  for(const site of sites){
    let center;
    for(let j=0;j<28;j++){
      const x=site.x+(rand()-.5)*4.6,z=site.z+(rand()-.5)*4.6;
      if(clear({...options,exclusions:[...(options.exclusions||[]),...reserved]},x,z,1.06)){
        center={x,z};break;
      }
    }
    if(!center)continue;
    const {x,z}=center,a=rand()*TAU,cs=Math.cos(a),sn=Math.sin(a);
    const point=(u,v)=>[x+u*cs-v*sn,z+u*sn+v*cs];
    const surface=(px,pz)=>heightAt(px,pz)+.039;
    if(site.kind==='net'){
      // Two worn drying panels with staggered woven rows, heavy edge weights,
      // a folded-over corner and net needles lying on the wood.
      for(const v of [-.31,.29]){
        for(let u=-.69;u<=.70;u+=.17)flatRibbon(batch,point(u,v-.25),point(u+.07,v+.25),.033,surface,0x9c9275);
        for(let q=-.23;q<=.24;q+=.09)flatRibbon(batch,point(-.72,v+q),point(.72,v+q+.025),.022,(p,s)=>surface(p,s)+.006,0x827c66);
        for(let u=-.63;u<=.64;u+=.21){
          const [px,pz]=point(u,v-.28);pebble(batch,px,pz,.085,surface,rand,0x69736e);
        }
      }
      for(let i=0;i<5;i++){const v=.56+i*.065;flatRibbon(batch,point(-.48,v),point(.36,v-.03),.045,surface,0x786957);}
      stats.netMats++;
    }else if(site.kind==='cargo'){
      // Pallet boards, frayed packing strips and a loose rope ring.
      for(let j=0;j<7;j++){
        const v=-.52+j*.17;
        const [px,pz]=point(0,v);
        batch.box(px,heightAt(px,pz)+.059,pz,1.45,.075,.147,pick([0x796b5a,0x9e8b71,0x8b7d67],rand),-a);
        for(const u of [-.58,.58]){
          const [nx,nz]=point(u,v);batch.box(nx,heightAt(nx,nz)+.102,nz,.038,.013,.038,0x4b5050);
        }
      }
      for(let j=0;j<3;j++){
        const radius=.15+j*.052;
        for(let k=0;k<18;k++){
          const p=k*TAU/18,q=(k+1)*TAU/18;
          flatRibbon(batch,point(.25+Math.cos(p)*radius,-.14+Math.sin(p)*radius),point(.25+Math.cos(q)*radius,-.14+Math.sin(q)*radius),.035,(p,s)=>heightAt(p,s)+.110,0xb1a185);
        }
      }
      stats.cargoPatches++;
    }else if(site.kind==='reeds'){
      // Split-woven panels and bundled dry stems grouped beside field work.
      for(let j=0;j<12;j++)flatRibbon(batch,point(-.75,-.45+j*.080),point(.73,-.43+j*.080),.061,surface,pick([0x98916f,0x807e60,0xa99a76],rand));
      for(let j=0;j<6;j++)flatRibbon(batch,point(-.66+j*.26,-.51),point(-.64+j*.26,.49),.042,(p,s)=>surface(p,s)+.009,0x6d705a);
      for(let j=0;j<7;j++)flatRibbon(batch,point(-.7,.59+j*.034),point(.70,.57+j*.034+(rand()-.5)*.08),.032,surface,0xa19776);
      stats.reedMats++;
    }else{
      // Rough fitted replacement stones around a pile of dark split masonry.
      for(let v=-.5;v<=.5;v+=.34)for(let u=-.65;u<=.65;u+=.32){
        if(rand()<.16)continue;
        const [px,pz]=point(u,v);
        addHandSetPaving(batch,{x:px,y:heightAt(px,pz)+.088,z:pz,w:.28,d:.30,color:pick([0x8b9390,0x7d837a,0x687472],rand),angle:-a,rand,allowSplit:false});
      }
      for(let j=0;j<10;j++){
        const [px,pz]=point((rand()-.5)*1.2,.59+rand()*.19);
        pebble(batch,px,pz,.06+rand()*.07,surface,rand,0x858c85);
      }
      stats.stoneRepairs++;
    }
    reserved.push({x,z,w:2.12,d:2.12});
  }
  return {stats,reserved};
}

// Small mortar joint moss/grit concentrations at paving transitions. Surface
// marks remain below the attack indicators and do not raise the player's floor.
export function addPavingJoint(batch,{x,z,y,rand,quality}){
  const count=quality==='balanced'?2:4;
  for(let j=0;j<count;j++){
    const px=x+(rand()-.5)*.45,pz=z+.215+(rand()-.5)*.022,r=.018+rand()*.04;
    pebble(batch,px,pz,r,()=>y+.025,rand,pick([0x687960,0x83906b,0x95967d,0x777e75],rand));
  }
}
