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
    flatRibbon(batch,[a[0],a[2]],[b[0],b[2]],.011,()=>y+.004,0x545e5d);
    flatRibbon(batch,[b[0],b[2]],[c[0],c[2]],.009,()=>y+.004,0x56615e);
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


// Fleshy coastal rosettes and curved grass blades replace the former vertical
// cuboids. A compact blade mesh needs less geometry than a stack of boxes.
export function naturalTuft(batch,{x,z,scale,rand,heightAt,seedHeads=false,quality='high'}){
  const n=quality==='balanced'?4:6,reed=rand()>.76;
  const colors=reed?[0x8c8865,0x99936d,0x747d5c]:[0x637b56,0x788961,0x8a9268,0x566b51];
  const y=heightAt(x,z);
  for(let j=0;j<n;j++){
    const a=rand()*TAU,h=scale*(.72+rand()*.68),r=rand()*.085;
    blade(batch,x+Math.cos(a)*r,z+Math.sin(a)*r,y+.009,a,.025+rand()*.035,h,.07+rand()*.12,pick(colors,rand));
  }
  if(seedHeads){
    for(let j=0;j<2;j++){
      const a=rand()*TAU,px=x+Math.cos(a)*.055,pz=z+Math.sin(a)*.055,h=.23+rand()*.14;
      blade(batch,px,pz,y+.01,a,.019,h,.04,0x7e815d);
      const dx=Math.cos(a)*.036,dz=Math.sin(a)*.036;
      const p=[px+dx,y+h-.025,pz+dz],q=[px+dx,y+h+.035,pz+dz];
      batch.triangle([p[0]-.024,p[1],p[2]],q,[p[0]+.024,p[1],p[2]],0xa79f78);
      batch.triangle([p[0]+.024,p[1],p[2]],q,[p[0]-.024,p[1],p[2]],0xa79f78);
      batch.triangle([p[0],p[1],p[2]-.024],q,[p[0],p[1],p[2]+.024],0xa79f78);
      batch.triangle([p[0],p[1],p[2]+.024],q,[p[0],p[1],p[2]-.024],0xa79f78);
    }
  }
}

// Full-width raised, weathered coping stones. Each block keeps its existing
// dimensions and top elevation, with bevels and subtle per-face colour changes.
export function addQuayCap(batch,{x,z,y,w,d,h,rand}){
  const color=pick([0x89958e,0x9b9e91,0x7d8b86,0xa4a597,0x94998c],rand);
  const corners=[[-1,-1],[-1,1],[1,1],[1,-1]];
  const lower=corners.map(([u,v])=>[x+u*w*.5,y-h,z+v*d*.5]);
  const shoulder=corners.map(([u,v])=>[x+u*(w*.5-.010),y-.033,z+v*(d*.5-.010)]);
  const top=corners.map(([u,v])=>[x+u*(w*.5-.045-rand()*.014),y,z+v*(d*.5-.048-rand()*.014)]);
  const c=[x,y+.001,z];
  for(let j=0;j<4;j++){
    const k=(j+1)%4;
    batch.quad(lower[j],lower[k],shoulder[k],shoulder[j],mix(color,0x5e6b66,.25),.84);
    batch.quad(shoulder[j],shoulder[k],top[k],top[j],color,.93);
    batch.triangle(c,top[j],top[k],color,.95+rand()*.07);
  }
}

// Tidal band on the *outer* face of the masonry. Offsets are small, algae
// streaks hug the actual wall surface, shell colonies sit between stone courses.
export function addQuayFace(batch,{x,z,y,rand,quality}){
  // Actual quay wall front is at z+0.29; coping extends slightly beyond it.
  const face=z+.294;
  for(let j=0;j<(quality==='balanced'?3:6);j++){
    const px=x+(rand()-.5)*.61,top=y-.13-rand()*.16,len=.07+rand()*.15;
    const ww=.035+rand()*.055, bottom=top-len;
    const cc=pick([0x61736b,0x52675e,0x798376,0x6b796d],rand);
    const a=[px-ww*.5,bottom,face],b=[px+ww*.42,bottom+.025,face],c=[px+ww*.28,top,face],d=[px-ww*.46,top-.022,face];
    batch.quad(a,b,c,d,cc);
  }
  // Discrete barnacle clusters on the damp band, without bright magical cues.
  if(rand()<.72)for(let j=0;j<(quality==='balanced'?3:6);j++){
    const px=x+(rand()-.5)*.53,py=y-.30+(rand()-.5)*.15,s=.018+rand()*.022;
    const a=[px-s,py-s,face],b=[px+s,py-s,face],c=[px+s,py+s,face],d=[px-s,py+s,face],p=[px,py,face+.018];
    const cc=pick([0xa3aa9a,0x9da596,0x7f8b81],rand);
    batch.triangle(a,b,p,cc,.81);batch.triangle(b,c,p,cc);batch.triangle(c,d,p,cc);batch.triangle(d,a,p,cc,.86);
  }
}

// Ground-level working objects along the paved apron's outside edges. All
// footprints are deliberately low, away from the main lane and objective sites.
export function addApronDetails(batch,options){
  const {heightAt,rand,quality='high',pathAt,pavingMargin}=options;
  const sites=[
    [-12.8,12.3,'rope'],[-11.7,10.1,'fish'],[-14.8,14.7,'fish'],[-13.5,16.5,'rope'],
    [12.4,12.4,'cargo'],[12.1,16.6,'rope'],[14.1,11.6,'cargo'],[8.7,10.6,'cargo'],
    [-7.6,8.5,'repair'],[7.6,8.8,'repair'],[-10.2,3.0,'repair'],[13.2,2.3,'rope']
  ];
  const stats={apronClusters:0,ropeGear:0,fishBoards:0,cargoGear:0,repairTools:0},reserved=[];
  for(const [cx,cz,kind] of sites){
    let place;
    for(let k=0;k<24;k++){
      const x=cx+(rand()-.5)*2.4,z=cz+(rand()-.5)*2.4;
      if(Math.abs(x)<6.8||z>17.1||z<.6||!pathAt(x,z)||pavingMargin(x,z)<-.28)continue;
      if(clear({...options,exclusions:[...(options.exclusions||[]),...reserved]},x,z,.64,false)){
        place={x,z};break;
      }
    }
    if(!place)continue;
    const {x,z}=place,a=rand()*TAU,cs=Math.cos(a),sn=Math.sin(a);
    const p=(u,v)=>[x+u*cs-v*sn,z+u*sn+v*cs];
    const surface=(px,pz)=>heightAt(px,pz)+.062;
    // Dark contact rectangle with a few rough edges integrates the low props
    // with the stones. No circular interaction-shaped marks.
    if(kind==='rope'){
      const colors=[0x9f9175,0x84775f,0xb09f7f];
      for(let i=0;i<4;i++){
        const r=.12+i*.051;
        for(let j=0;j<22;j++){
          const u=j*TAU/22,v=(j+1)*TAU/22;
          flatRibbon(batch,p(-.09+r*Math.cos(u),r*Math.sin(u)*.81),p(-.09+r*Math.cos(v),r*Math.sin(v)*.81),.044,(px,pz)=>surface(px,pz)+.016,pick(colors,rand));
        }
      }
      flatRibbon(batch,p(.18,.06),p(.48,.25),.045,(px,pz)=>surface(px,pz)+.013,0x9f9175);
      for(let j=0;j<3;j++){
        const [px,pz]=p(.25+j*.087,-.18);
        pebble(batch,px,pz,.058,surface,rand,0x717f79);
      }
      stats.ropeGear++;
    }else if(kind==='fish'){
      for(let j=0;j<4;j++){
        const [px,pz]=p(0,-.25+j*.16);
        batch.box(px,surface(px,pz)+.032,pz,.95,.055,.142,j%2?0x8c7a61:0x9b8b70,-a);
      }
      // Small tapered fish silhouettes, tails and muted silver bodies.
      for(let j=0;j<(quality==='balanced'?4:6);j++){
        const u=-.34+j*.13,v=(j%2)*.17-.10;
        const pt=(du,dv,h)=>{const [px,pz]=p(u+du,v+dv);return [px,surface(px,pz)+h,pz];};
        const l=pt(-.048,-.12,.072),r=pt(.048,-.12,.072),tail=pt(0,.14,.074),peak=pt(0,-.04,.100);
        batch.triangle(l,tail,peak,0x899d97);batch.triangle(tail,r,peak,0x657e7c);
        batch.triangle(r,l,peak,0x9aaca3);
        batch.triangle(pt(-.052,.18,.072),pt(.052,.18,.072),tail,0x6e8480);
      }
      stats.fishBoards++;
    }else if(kind==='cargo'){
      for(let j=0;j<5;j++){
        const [px,pz]=p(0,-.32+j*.145);
        batch.box(px,surface(px,pz)+.030,pz,.99,.053,.13,pick([0x978368,0x756753,0x897963],rand),-a);
      }
      // A small folded patch of waxed cloth and cross straps, never a loot marker.
      const [px,pz]=p(-.19,.02);batch.box(px,surface(px,pz)+.086,pz,.45,.055,.43,0x878e77,-a);
      for(const side of [-1,1]){
        const [qx,qz]=p(-.19+side*.13,.02);batch.box(qx,surface(qx,qz)+.120,qz,.038,.014,.45,0xa29b83,-a);
      }
      for(let j=0;j<4;j++){
        const [px,pz]=p(.25+(rand()-.5)*.24,-.1+j*.10);
        batch.box(px,surface(px,pz)+.07,pz,.14,.026,.036,0x777c74,-a+.35*j);
      }
      stats.cargoGear++;
    }else{
      const [px,pz]=p(-.08,.04);
      batch.box(px,surface(px,pz)+.025,pz,.70,.05,.49,0x807967,-a);
      for(let j=0;j<3;j++){
        const [px,pz]=p(-.22+j*.18,.03);
        batch.box(px,surface(px,pz)+.066,pz,.05,.032,.34,0x9b8a70,-a+.18);
        const [hx,hz]=p(-.22+j*.18,-.14);
        batch.box(hx,surface(hx,hz)+.075,hz,.12,.056,.10,0x4e5e5c,-a+.18);
      }
      for(let j=0;j<5;j++){
        const [px,pz]=p((rand()-.5)*.8,.29);
        pebble(batch,px,pz,.045+rand()*.026,surface,rand,0x93998c);
      }
      stats.repairTools++;
    }
    stats.apronClusters++;
    reserved.push({x,z,w:1.28,d:1.28});
  }
  return {stats,reserved};
}


// Low, broad, fleshy leaves create visually continuous masses at the gameplay
// camera distance. They are shallow enough to walk over and have no colliders.
function rosette(batch,x,z,heightAt,rand,scale,quality) {
  const leaves=quality==='balanced'?5:8;
  for(let i=0;i<leaves;i++){
    const a=i*TAU/leaves+rand()*.33,cs=Math.cos(a),sn=Math.sin(a);
    const len=scale*(.17+rand()*.20),w=scale*(.055+rand()*.06);
    const y=heightAt(x,z)+.024;
    const root=[x,y,z];
    const p=(u,v,h)=>[x+cs*u-sn*v,y+h,z+sn*u+cs*v];
    const mid=p(len*.53,0,.09*scale),left=p(len*.55,-w,.045*scale),right=p(len*.55,w,.047*scale),tip=p(len,0,.021*scale);
    const color=pick([0x728d61,0x819668,0x566f4f,0x627f54,0x9b9c70],rand);
    for(const [a,b,c,s] of [[root,mid,left,.87],[root,right,mid,.99],[left,mid,tip,.83],[mid,right,tip,1.04]]){
      batch.triangle(a,b,c,color,s);
      batch.triangle(c,b,a,color,s*.88);
    }
  }
}

// Larger field-margin growth and shingle bands, placed after the small authored
// scenes. The spatial mask preserves a continuous quiet strip along the lanes.
export function addLivingMargins(batch,options) {
  const {heightAt,rand,quality='high',soilBatch,baseColor}=options;
  const patches=[
    [9.3,-9.7,5.4,8.4],[9.4,-15.4,4.2,5.1],[13.4,-5.8,4.6,4.0],
    [-8.4,-10.7,4.5,6.3],[-13.8,-10.3,5.4,6.4],[-15.9,-19.1,4.8,7.0],
    [10.5,-22.7,4.5,6.0],[14.2,-26.1,5.7,6.4],[-11.4,-27.6,5.0,5.2],
    [17.5,8.0,4.7,6.3],[-17.3,8.2,4.5,7.1],[-17.8,-3.4,4.3,6.2]
  ];
  const placed=[],stats={leafMats:0,wrackBands:0,wrackFragments:0};
  const step=quality==='balanced'?.99:.69;
  const surface=(px,pz)=>heightAt(px,pz)+.015;
  for(const [cx,cz,w,d] of patches){
    for(let v=-d/2+.2;v<d/2;v+=step)for(let u=-w/2+.2;u<w/2;u+=step){
      const x=cx+u+(rand()-.5)*step*.54,z=cz+v+(rand()-.5)*step*.54;
      const field=.5+.5*Math.sin(x*.97+z*.53+Math.sin(z*.79));
      if(rand()>.35+field*.47||!clear(options,x,z,.40))continue;
      if(placed.some(p=>Math.hypot(p.x-x,p.z-z)<.43))continue;
      placed.push({x,z});
      if(soilBatch)soilDeposit(soilBatch,{x,z,rx:.37,rz:.28,angle:rand()*TAU,
        baseY:.013,heightAt,baseColor,color:pick([0x526c4b,0x586c49,0x687a52],rand),rand});
      rosette(batch,x,z,heightAt,rand,.88+rand()*.28,quality);
      if(rand()>.58){
        const a=rand()*TAU,px=x+Math.cos(a)*.15,pz=z+Math.sin(a)*.15;
        grassCluster(batch,px,pz,heightAt,rand,quality,false);
      }
      stats.leafMats++;
    }
  }
  // Washed shingle and straw-coloured tidal wrack follow the coastline rather
  // than being distributed independently across the whole map.
  const {shore}=options;
  for(let i=0;i<shore.length;i++){
    const a=shore[i],b=shore[(i+1)%shore.length],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
    const tx=dx/len,tz=dz/len,nx=-tz,nz=tx;
    for(let s=.65;s<len-.4;s+=quality==='balanced'?1.9:1.25){
      if(rand()>.73)continue;
      const ox=a[0]+tx*s,oz=a[1]+tz*s;
      const sign=options.inside(ox+nx,oz+nz)?1:-1;
      const off=.65+rand()*.47,x=ox+nx*off*sign,z=oz+nz*off*sign;
      if(!clear(options,x,z,.46))continue;
      if(soilBatch)soilDeposit(soilBatch,{x,z,rx:.46,rz:.23,angle:Math.atan2(tz,tx),baseY:.012,
        heightAt,baseColor,color:0x716d58,rand});
      const count=quality==='balanced'?5:9;
      for(let j=0;j<count;j++){
        const u=(rand()-.5)*.70,v=(rand()-.5)*.31,px=x+tx*u+nx*v,pz=z+tz*u+nz*v;
        const r=.027+rand()*.066;
        pebble(batch,px,pz,r,surface,rand,pick([0x929b8f,0x727e77,0xa1a292,0x737874,0x9d927b],rand));
        if(j%3===0){
          flatRibbon(batch,[px-.065*tx,pz-.065*tz],[px+.086*tx+.022*nx,pz+.086*tz+.022*nz],.022,
            (a,b)=>heightAt(a,b)+.037,0x95896b);
        }
        stats.wrackFragments++;
      }
      stats.wrackBands++;
    }
  }
  return stats;
}
