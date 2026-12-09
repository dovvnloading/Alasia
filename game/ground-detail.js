// Ground dressing for Marlbank. All lengths are metres; no colliders or gameplay state.
// Keep the muted working-shore palette and bake the marks and fragments into one Batch.
const TAU = Math.PI * 2;
const pick = (values, rand) => values[Math.floor(rand() * values.length)];
const stone = [0x777f80, 0x858c89, 0x969b94, 0x626c70];
const shell = [0xa3a69a, 0x949c94, 0xb0afa2];
const mud = [0x636d6b, 0x686f69, 0x797a71, 0x707773];
const moss = [0x727e70, 0x68766a, 0x818976];

function outline(x, z, rx, rz, angle, sides, rand) {
  const cs = Math.cos(angle), sn = Math.sin(angle);
  return Array.from({ length: sides }, (_, i) => {
    const a = i * TAU / sides, r = .78 + rand() * .22;
    const dx = Math.cos(a) * rx * r, dz = Math.sin(a) * rz * r;
    return [x + dx * cs - dz * sn, z + dx * sn + dz * cs];
  });
}

// Sample the height at every vertex, not just the centre of the stamp.
function stamp(batch, x, z, rx, rz, angle, surface, color, rand, sides = 7) {
  const ring = outline(x, z, rx, rz, angle, sides, rand);
  const centre = [x, surface(x, z), z];
  const points = ring.map(([px, pz]) => [px, surface(px, pz), pz]);
  for (let i = 0; i < sides; i++) {
    batch.triangle(centre, points[(i + 1) % sides], points[i], color, .94 + rand() * .06);
  }
}

function ribbon(batch, a, b, width, surface, color) {
  const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz);
  if (len < .001) return;
  const nx = -dz / len * width / 2, nz = dx / len * width / 2;
  const pt = (p, side) => {
    const x = p[0] + nx * side, z = p[1] + nz * side;
    return [x, surface(x, z), z];
  };
  batch.quad(pt(a, 1), pt(b, 1), pt(b, -1), pt(a, -1), color);
}

// Apply weathering to the actual top of each surviving sett, before any special
// chalk/repair marks. Stay inside its footprint even with the existing rotation.
export function addPavingWear(batch, { x, y, z, rand }) {
  const wet = Math.sin(x * .57 + z * .29) + Math.sin(z * .83 - x * .24);
  const roll = rand(), angle = rand() * TAU;
  if (roll < .43) {
    const color = wet > .45 ? 0x697575 : wet < -.65 ? 0x929a94 : 0x79837f;
    stamp(batch, x + (rand() - .5) * .13, z + (rand() - .5) * .07,
      .08 + rand() * .080, .045 + rand() * .035, angle, () => y + .004, color, rand, 6);
  }
  if (roll > .83) {
    // Short, dark hairline fractures: deliberately unlike the pale stress seams.
    const a = [x - .18, z + (rand() - .5) * .14];
    const b = [x - .045, z + (rand() - .5) * .17];
    const c = [x + .10, z + (rand() - .5) * .16];
    ribbon(batch, a, b, .012, () => y + .006, 0x626e71);
    ribbon(batch, b, c, .009, () => y + .006, 0x687376);
    if (rand() < .4) ribbon(batch, b, [x + .015, z + .12], .009, () => y + .006, 0x697578);
  }
  if (roll > .57 && roll < .75) {
    // A nick or shell fleck at the edge, not a bright collectible.
    stamp(batch, x + (rand() - .5) * .30, z + (rand() > .5 ? .115 : -.115),
      .028 + rand() * .055, .017 + rand() * .019, angle, () => y + .008,
      pick([0x9ca49f, 0x929b97, 0x737f79], rand), rand, 4);
  }
}

function distanceToShore(x, z, shore) {
  let nearest = Infinity;
  for (let i = 0; i < shore.length; i++) {
    const a = shore[i], b = shore[(i + 1) % shore.length];
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)));
    nearest = Math.min(nearest, Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz));
  }
  return nearest;
}

function fragment(batch, x, z, rx, rz, height, surface, color, rand) {
  const ring = outline(x, z, rx, rz, rand() * TAU, 5, rand);
  const base = ring.map(([px, pz]) => [px, surface(px, pz) + .008, pz]);
  const top = ring.map(([px, pz], i) => {
    const tx = x + (px - x) * .64, tz = z + (pz - z) * .64;
    return [tx, surface(tx, tz) + height * (i % 2 ? .73 : 1), tz];
  });
  const peak = [x, surface(x, z) + height * 1.08, z];
  for (let i = 0; i < ring.length; i++) {
    const j = (i + 1) % ring.length;
    batch.quad(base[i], top[i], top[j], base[j], color, .78 + (i % 3) * .07);
    batch.triangle(peak, top[j], top[i], color, .96);
  }
}

function tuft(batch, x, z, surface, rand) {
  for (let i = 0; i < 5; i++) {
    const a = rand() * TAU, r = .018 + rand() * .045;
    const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
    const y = surface(px, pz) + .012, w = .012 + rand() * .013;
    const left = [px - Math.sin(a) * w, y, pz + Math.cos(a) * w];
    const right = [px + Math.sin(a) * w, y, pz - Math.cos(a) * w];
    const tip = [px + Math.cos(a) * .06, y + .09 + rand() * .095, pz + Math.sin(a) * .06];
    const color = pick([0x73806a, 0x848b72, 0x92927e], rand);
    // Thin two-sided blades, without requiring a second material or draw call.
    batch.triangle(left, right, tip, color);
    batch.triangle(right, left, tip, color, .86);
  }
}

// Stratified scatter with coherent density and local clusters. Reject the whole
// footprint at the shore, paved lanes, obstacles and authored feature footprints.
export function addGroundDetail(batch, {
  shore, inside, heightAt, pathAt, pavingMargin, colliders, exclusions = [],
  surfaceBreaks = [], quality = 'high', rand, paintPatch = null
}) {
  const step = quality === 'balanced' ? 1.9 : 1.45;
  const minX = Math.min(...shore.map(p => p[0])), maxX = Math.max(...shore.map(p => p[0]));
  const minZ = Math.min(...shore.map(p => p[1])), maxZ = Math.max(...shore.map(p => p[1]));
  const blocked = [...colliders, ...exclusions];
  const allowed = (x, z, radius) => {
    if (surfaceBreaks.some(edge => Math.abs(z - edge) < radius)) return false;
    if (blocked.some(c => Math.abs(x - c.x) < c.w / 2 + radius + .10 &&
                          Math.abs(z - c.z) < c.d / 2 + radius + .10)) return false;
    const clear = (px, pz) => inside(px, pz) && !(pathAt(px, pz) && pavingMargin(px, pz) > -.55);
    if (!clear(x, z)) return false;
    // Extra shore clearance prevents even small fragments from overhanging the sea.
    if (distanceToShore(x, z, shore) < radius + .14) return false;
    for (let i = 0; i < 8; i++) {
      const a = i * TAU / 8;
      if (!clear(x + Math.cos(a) * radius, z + Math.sin(a) * radius)) return false;
    }
    return true;
  };

  const stats = { patches: 0, fragments: 0, tufts: 0, offcuts: 0 };
  for (let gz = minZ; gz < maxZ; gz += step) for (let gx = minX; gx < maxX; gx += step) {
    const x = gx + rand() * step, z = gz + rand() * step;
    const field = Math.sin(x * .29 + z * .38) + Math.cos(x * .63 - z * .19);
    if (rand() > .73 + field * .10 || !allowed(x, z, .23)) continue;
    const coastal = distanceToShore(x, z, shore) < 3.6;
    const reedward = x > 12 && z > -13 && z < 5;
    const working = z > 2 || (z < -21 && Math.abs(x) < 14) || (x < -9 && z > -9 && z < 2);
    const radius = .43 + rand() * .57, angle = rand() * TAU;
    // Metre-scale damp clay and silt islands beneath the centimetre-scale detail.
    if (allowed(x, z, radius)) {
      const color = reedward || field > .75 ? pick(moss, rand) : pick(mud, rand);
      const rz=radius*(.48+rand()*.35);
      if(paintPatch)paintPatch({x,z,rx:radius,rz,angle,color,rand});
      else{
        stamp(batch,x,z,radius,rz,angle,(px,pz)=>heightAt(px,pz)+.006,mixColor(terrainColor(x,z),color,.45),rand,9);
        stamp(batch,x,z,radius*.53,radius*.32,angle+.2,(px,pz)=>heightAt(px,pz)+.010,mixColor(terrainColor(x,z),reedward?0x526a52:0x5a655d,.49),rand,7);
      }
      stats.patches++;
    }
    // Shells near the salt line, angular spalls inland; gather rather than sprinkle.
    const pieces = 3 + Math.floor(rand() * (coastal ? 5 : 3));
    for (let j = 0; j < pieces; j++) {
      const a = rand() * TAU, r = Math.sqrt(rand()) * .47;
      const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
      const size = .032 + rand() * .088;
      if (!allowed(px, pz, size)) continue;
      const isShell = coastal && rand() < .65;
      fragment(batch, px, pz, size, size * (.45 + rand() * .35),
        isShell ? .019 + rand() * .012 : .025 + rand() * .040,
        heightAt, pick(isShell ? shell : stone, rand), rand);
      stats.fragments++;
    }
    if ((reedward || field > .45) && rand() < .68 && allowed(x, z, .16)) {
      tuft(batch, x, z, heightAt, rand);
      stats.tufts++;
    }
    if (working && rand() < .18 && allowed(x, z, .28)) {
      // Driftwood slivers and rope fibres beside working areas, never in the lane.
      const a = rand() * TAU, len = .13 + rand() * .13;
      const end = [x + Math.cos(a) * len, z + Math.sin(a) * len];
      ribbon(batch, [x, z], end, .025, (px, pz) => heightAt(px, pz) + .035, 0x857c6a);
      ribbon(batch, [x, z], [end[0] - Math.sin(a) * .022, end[1] + Math.cos(a) * .022],
        .012, (px, pz) => heightAt(px, pz) + .039, 0x9b947f);
      stats.offcuts++;
    }
  }
  return stats;
}


// Large-scale colour variation is anchored to the terrain, not to random tiles.
// Sample the same field at shared vertices so the ground has no checkerboard seams.
const clamp01 = v => Math.max(0, Math.min(1, v));
const smooth = (lo, hi, v) => { const t = clamp01((v - lo) / (hi - lo)); return t * t * (3 - 2 * t); };
function mixColor(a, b, t) {
  const channel = shift => Math.round(((a >> shift) & 255) * (1 - t) + ((b >> shift) & 255) * t);
  return (channel(16) << 16) | (channel(8) << 8) | channel(0);
}
export function terrainColor(x, z) {
  const mottled = .5 + .25 * Math.sin(x * .31 + z * .21) + .25 * Math.cos(z * .53 - x * .19);
  const clay = .5 + .5 * Math.sin(x * .19 - z * .13 + Math.sin(z * .43));
  const lowQuay = smooth(4, 17, z);
  const reedward = smooth(9, 18, x) * (1 - smooth(1, 9, z)) * smooth(-20, -8, z);
  const upland = 1 - smooth(-24, -11, z);
  let color = mixColor(0x4b6055, 0x877a62, mottled);
  color = mixColor(color, 0x8a7b61, upland * (.28 + clay * .27));
  color = mixColor(color, 0x616f71, lowQuay * (.38 + clay * .22));
  color = mixColor(color, 0x536e52, reedward * (.45 + clay * .28));
  return mixColor(color, 0x777d74, (.5 + .5 * Math.sin(x * 1.25 + z * .79)) * .09);
}

// Intersect the convex authored shore with a coarse grid. Slope breaks are
// explicit cell edges, so neither interpolation nor triangles flatten the rise.
function clipAxis(poly, axis, edge, above) {
  const out = [];
  const keep = p => above ? p[axis] >= edge : p[axis] <= edge;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], ina = keep(a), inb = keep(b);
    if (ina) out.push(a);
    if (ina !== inb) {
      const t = (edge - a[axis]) / (b[axis] - a[axis]);
      const p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      p[axis] = edge;
      out.push(p);
    }
  }
  return out;
}
export function addTerrainSkin(batch, { shore, heightAt, surfaceBreaks = [], step = 2 }) {
  const minX = Math.floor(Math.min(...shore.map(p => p[0])) / step) * step;
  const maxX = Math.max(...shore.map(p => p[0]));
  const minZ = Math.floor(Math.min(...shore.map(p => p[1])) / step) * step;
  const maxZ = Math.max(...shore.map(p => p[1]));
  const rows = [minZ, maxZ, ...surfaceBreaks.filter(z => z > minZ && z < maxZ)];
  for (let z = minZ + step; z < maxZ; z += step) rows.push(z);
  const edges = [...new Set(rows)].sort((a,b) => a-b);
  let triangles = 0;
  for (let row = 0; row < edges.length - 1; row++) {
    const strip = clipAxis(clipAxis(shore, 1, edges[row], true), 1, edges[row+1], false);
    for (let x = minX; x < maxX; x += step) {
      const poly = clipAxis(clipAxis(strip, 0, x, true), 0, x + step, false);
      for (let i = 1; i < poly.length - 1; i++) {
        const a = poly[0], b = poly[i], c = poly[i+1];
        const cross = (b[1]-a[1])*(c[0]-a[0]) - (b[0]-a[0])*(c[1]-a[1]);
        if (Math.abs(cross) < 1e-9) continue;
        const points = (cross > 0 ? [a,b,c] : [a,c,b]).map(([px,pz]) => [px,heightAt(px,pz)-.025,pz]);
        const [p,q,r] = points, u = q.map((v,j) => v-p[j]), v = r.map((n,j) => n-p[j]);
        const n = [u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
        const len = Math.hypot(...n);
        const indices = points.map(([px,py,pz]) =>
          batch.vertex(px,py,pz,n[0]/len,n[1]/len,n[2]/len,terrainColor(px,pz)));
        batch.indices.push(...indices);
        triangles++;
      }
    }
  }
  return triangles;
}

// The wider foot-polished and runoff bands still retain every sett's individual
// original colour; the contrast is subdued to leave combat indicators dominant.
export function weatheredSettColor(color, x, z) {
  const drain = 5.3 + Math.sin(z * .21) * .16;
  const runoff = (1 - smooth(.25, 1.8, Math.abs(x-drain))) * smooth(6, 9, z) * (1-smooth(17.5,19,z));
  const salt = smooth(13, 18, z);
  const lane = 1 - smooth(.5, 2.8, Math.abs(x + Math.sin(z*.1)*1.5));
  const walked = lane * smooth(-29,-25,z) * (1-smooth(13,17,z));
  const cartLine=14.4-2.7*smooth(3,13,z);
  const track=(1-smooth(.12,.42,Math.abs(Math.abs(x-cartLine)-.91)))*smooth(2,5,z)*(1-smooth(15,18,z));
  let result = mixColor(color, 0x687579, .15 + .20*runoff);
  result=mixColor(result,0x6c6b60,track*.30);
  result = mixColor(result, 0x989e95, .12*salt + .11*walked);
  return result;
}

// Working timbers: a few long grain splits and iron fasteners on each actual
// plank top, rather than random fragments hovering above an assumed ground Y.
export function addPlankWear(batch, { x, y, z, length, width, alongX, rand }) {
  const point = (u,v) => alongX ? [x+u,z+v] : [x+v,z+u];
  const face = () => y + .003;
  const grain = [.55, .75, .92];
  for (let i = 0; i < grain.length; i++) {
    const half = length * grain[i] * .5;
    const u = (rand()-.5)*length*.045, v = (i-1)*width*.21 + (rand()-.5)*width*.08;
    const a = point(u-half,v), b = point(u+half*.07,v + (rand()-.5)*width*.11), c = point(u+half,v + (rand()-.5)*width*.07);
    const color = i===1 ? 0x918777 : 0x625f56;
    ribbon(batch,a,b,.012,face,color);
    ribbon(batch,b,c,.010,face,color);
  }
  for (const end of [-1,1]) for (const side of [-1,1]) {
    const [px,pz] = point(end*(length*.5-.14),side*width*.25);
    stamp(batch,px,pz,.025,.020,0,() => y+.006,0x454e50,rand,5);
  }
  if (rand() < .30) {
    const u = (rand()-.5)*length*.5, v = (rand()-.5)*width*.3;
    const a = point(u,v), b = point(u+.15,v+width*.15), c = point(u+.32,v+width*.12);
    ribbon(batch,a,b,.016,() => y+.005,0x555951);
    ribbon(batch,b,c,.010,() => y+.005,0x626158);
  }
}

// Tidal pools and long dark silt runnels in the shoulders. These deliberately
// sit below scattered fragments and only occur on flat, exposed ground.
export function addTidalTraces(batch, { shore, heightAt, inside, pathAt, pavingMargin,
  colliders, exclusions = [], surfaceBreaks = [], rand, quality = 'high', wetBatch = batch }) {
  const blocked = [...colliders,...exclusions];
  const clear = (x,z,r) => {
    if (surfaceBreaks.some(edge=>Math.abs(z-edge)<r)) return false;
    if (distanceToShore(x,z,shore)<r+.18) return false;
    if (blocked.some(c=>Math.abs(x-c.x)<c.w/2+r+.12 && Math.abs(z-c.z)<c.d/2+r+.12)) return false;
    const valid = (px,pz) => inside(px,pz) && !(pathAt(px,pz)&&pavingMargin(px,pz)>-.75) &&
      Math.abs(heightAt(px,pz)-heightAt(x,z))<.001;
    if (!valid(x,z)) return false;
    for (let i=0;i<12;i++) { const a=i*TAU/12; if(!valid(x+Math.cos(a)*r,z+Math.sin(a)*r)) return false; }
    return true;
  };
  // Keep pools sparse and stretched with the prevailing drainage direction.
  const regions = [
    {x:-17.2,z:9.8,w:5,d:12,angle:.13},
    {x:17.4,z:7.8,w:5,d:11,angle:1.52},
    {x:19.1,z:-5.2,w:4,d:14,angle:1.48},
    {x:-17.4,z:-22,w:6,d:12,angle:.28},
    {x:12.8,z:-27,w:5,d:10,angle:1.38}
  ];
  const centres = [], stats = { pools:0, runnels:0 };
  const attempts = quality === 'balanced' ? 14 : 23;
  for (const site of regions) for(let i=0;i<attempts;i++){
    const x=site.x+(rand()-.5)*site.w,z=site.z+(rand()-.5)*site.d;
    const radius=.40+rand()*.48, angle=site.angle+(rand()-.5)*.45;
    if(!clear(x,z,radius) || centres.some(c=>Math.hypot(x-c.x,z-c.z)<radius+c.r+.22)) continue;
    centres.push({x,z,r:radius});
    const isPool = rand()<.64;
    stamp(batch,x,z,radius,radius*(isPool?.53:.25),angle,
      (px,pz)=>heightAt(px,pz)+.015,isPool?0x5f6e70:0x626f69,rand,9);
    stamp(isPool?wetBatch:batch,x,z,radius*.67,radius*(isPool?.28:.12),angle+.10,
      (px,pz)=>heightAt(px,pz)+.019,isPool?0x647478:0x6b746b,rand,7);
    stats[isPool?'pools':'runnels']++;
  }
  return stats;
}


// Surface-bound dock and drain detail. Actual cap/slab/deck heights are supplied
// by the world builder; none of these deposits become a new gameplay obstacle.
export function addDrainDeposits(batch, {x,z,rand,grated}) {
  const y=.064, surface=()=>y;
  for(const side of [-1,1]){
    const px=x+side*.105;
    ribbon(batch,[px-.012,z-.17],[px+.012,z+.16],.024,surface,0x6f776b);
    if(rand()<.65)stamp(batch,px,z+(rand()-.5)*.2,.030,.073,0,
      ()=>.068,0x858576,rand,5);
  }
  if(!grated){
    ribbon(batch,[x-.06,z-.18],[x-.025,z+.17],.032,()=>.065,0x66787b);
    if(rand()<.42)stamp(batch,x+.033,z,.037,.080,.15,()=>.068,0x777f73,rand,6);
  }
  // Salt and lichen on the adjoining coping tops.
  for(const side of [-1,1])if(rand()<.82){
    stamp(batch,x+side*.25,z+(rand()-.5)*.19,.043,.054+rand()*.055,0,
      ()=>.079,pick([0x879187,0xa0a49a,0x727f72],rand),rand,6);
  }
}

export function addQuayCopingWear(batch,{x,z,y,rand}) {
  for(let j=0;j<3;j++){
    const px=x+(j-1)*.18+(rand()-.5)*.05,pz=z+.21+(rand()-.5)*.08;
    stamp(batch,px,pz,.055+rand()*.055,.026+rand()*.043,rand()*.5,
      ()=>y+.004,pick([0x939b91,0xadb1a7,0x7e8a81],rand),rand,6);
  }
  if(rand()<.36)ribbon(batch,[x-.12,z-.24],[x+.07,z-.05],.017,()=>y+.005,0x6c7777);
}

function shoulderClear(options,x,z,radius) {
  const {shore,inside,heightAt,pathAt,pavingMargin,colliders,exclusions=[],surfaceBreaks=[]}=options;
  if(surfaceBreaks.some(edge=>Math.abs(z-edge)<radius))return false;
  if(distanceToShore(x,z,shore)<radius+.16)return false;
  if([...colliders,...exclusions].some(c=>Math.abs(x-c.x)<c.w/2+radius+.14&&Math.abs(z-c.z)<c.d/2+radius+.14))return false;
  const clear=(px,pz)=>inside(px,pz)&&!(pathAt(px,pz)&&pavingMargin(px,pz)>-.65);
  if(!clear(x,z))return false;
  for(let i=0;i<12;i++){const a=i*TAU/12;if(!clear(x+Math.cos(a)*radius,z+Math.sin(a)*radius))return false;}
  return true;
}

// Low agricultural rows taper toward the drain. A segment is emitted only
// where its full footprint is clear. No terrain or navigation is displaced.
export function addFieldRemnants(batch, options) {
  const {heightAt,rand,quality='high'}=options;
  const sites=[
    {x:12.4,z:-8.8,w:3.8,d:3.7,angle:.08},
    {x:10.4,z:-16.8,w:3.4,d:4.1,angle:-.10},
    {x:-13.0,z:-18.8,w:4.2,d:3.6,angle:.13},
    {x:15.0,z:-23.6,w:3.4,d:3.8,angle:-.16}
  ];
  const stats={fieldRows:0,fieldSegments:0,stubble:0};
  const reserved=[];
  for(const site of sites){
    const cs=Math.cos(site.angle),sn=Math.sin(site.angle);
    const point=(u,v)=>[site.x+u*cs-v*sn,site.z+u*sn+v*cs];
    for(let v=-site.d/2+.3;v<site.d/2-.2;v+=.48){
      let drawn=false;
      for(let u=-site.w/2+.24;u<site.w/2-.18;u+=.43){
        const [x,z]=point(u,v+.045*Math.sin(u*1.9));
        if(!shoulderClear(options,x,z,.34))continue;
        // Actual raised, weathered furrow profile, rather than flat coloured strips.
        const row=[[-.17,.021],[-.10,.057],[-.035,.103],[.055,.088],[.12,.038],[.18,.021]];
        const ends=row.map(([dv,h])=>{
          const a=point(u-.218,v+dv),b=point(u+.218,v+dv+.025*Math.sin(u*2));
          return [[a[0],heightAt(...a)+h,a[1]],[b[0],heightAt(...b)+h,b[1]]];
        });
        const rowColors=[0x56645a,0x77725d,0x928268,0x7f765f,0x5d6a5b];
        for(let j=0;j<ends.length-1;j++){
          const [a,b]=ends[j],[c,d]=ends[j+1];
          batch.quad(a,c,d,b,rowColors[j],.91+rand()*.09);
        }
        stats.fieldSegments++;drawn=true;
        reserved.push({x,z,w:.46,d:.46});
        if(rand()<(quality==='balanced'?.46:.82)){
          const [px,pz]=point(u+(rand()-.5)*.16,v-.035);
          for(let j=0;j<(quality==='balanced'?3:5);j++){
            const angle=rand()*TAU,dx=Math.cos(angle),dz=Math.sin(angle),y=heightAt(px,pz)+.105;
            const a=[px-dz*.018,y,pz+dx*.018],b=[px+dz*.018,y,pz-dx*.018],c=[px+dx*.055,y+.055+rand()*.045,pz+dz*.055];
            batch.triangle(a,b,c,0x929475);batch.triangle(b,a,c,0x727e60);
          }
          stats.stubble++;
        }
      }
      if(drawn)stats.fieldRows++;
    }
  }
  return {stats,reserved};
}

// Readable little work-site vignettes, not evenly spaced clutter. Only sites
// with sufficient empty shoulder space receive a vignette.
export function addWorkRemnants(batch,options){
  const {heightAt,rand}=options;
  const sites=[
    {x:-16.7,z:12.5,kind:'net'},{x:-16.6,z:6.8,kind:'pottery'},
    {x:-13.5,z:-.3,kind:'net'},{x:15.9,z:9.8,kind:'pottery'},
    {x:14.0,z:-9.2,kind:'reed'},{x:19.0,z:-8.7,kind:'reed'},
    {x:-11.8,z:-16.2,kind:'repair'},{x:13.4,z:-24.4,kind:'repair'},
    {x:-10.9,z:-27.0,kind:'repair'},{x:16.4,z:2.0,kind:'reed'},
    {x:18.4,z:11.1,kind:'net'},{x:-18.3,z:-11.0,kind:'pottery'}
  ];
  const reserved=[],stats={nets:0,pottery:0,reedBundles:0,repairKits:0};
  for(const site of sites){
    let place=null;
    for(let attempt=0;attempt<18;attempt++){
      const x=site.x+(rand()-.5)*3.0,z=site.z+(rand()-.5)*3.0,r=.69;
      if(shoulderClear({...options,exclusions:[...(options.exclusions||[]),...reserved]},x,z,r)){
        place={x,z};break;
      }
    }
    if(!place)continue;
    const {x,z}=place,angle=rand()*TAU,cs=Math.cos(angle),sn=Math.sin(angle);
    const point=(u,v)=>[x+u*cs-v*sn,z+u*sn+v*cs];
    const surface=(px,pz)=>heightAt(px,pz)+.038;
    if(site.kind==='net'){
      // Folded hemp mesh with heavy stone sinkers and an irregular outline.
      stamp(batch,x,z,.57,.39,angle,(px,pz)=>heightAt(px,pz)+.025,0x626b64,rand,8);
      for(let u=-.45;u<=.46;u+=.15){
        ribbon(batch,point(u,-.26),point(u+.06,.24),.024,surface,0x918c76);
      }
      for(let v=-.26;v<=.26;v+=.105){
        ribbon(batch,point(-.46,v),point(.46,v+.03),.024,(px,pz)=>surface(px,pz)+.006,0x9a957e);
      }
      for(let u=-.42;u<=.43;u+=.21){
        const [px,pz]=point(u,-.30);
        fragment(batch,px,pz,.073,.047,.067,heightAt,0x7c8380,rand);
      }
      stats.nets++;
    }else if(site.kind==='pottery'){
      // A broken storage vessel: curved rim sections around a missing centre.
      const potR=.18;
      for(let i=0;i<8;i++){
        if(i===3||i===4||i===7)continue;
        const a=i*TAU/8,b=(i+.88)*TAU/8;
        const at=(theta,r,h)=>{const [px,pz]=point(Math.cos(theta)*r,Math.sin(theta)*r);return [px,heightAt(px,pz)+h,pz];};
        batch.quad(at(a,potR,.016),at(a,potR,.115),at(b,potR,.115),at(b,potR,.016),0x957c6c);
        batch.quad(at(b,potR-.035,.018),at(b,potR-.035,.115),at(a,potR-.035,.115),at(a,potR-.035,.018),0x74675c);
        batch.quad(at(a,potR-.035,.115),at(b,potR-.035,.115),at(b,potR,.115),at(a,potR,.115),0xa0927e);
      }
      for(let j=0;j<7;j++){
        const a=rand()*TAU,r=.26+rand()*.25,[px,pz]=point(Math.cos(a)*r,Math.sin(a)*r);
        fragment(batch,px,pz,.043+rand()*.048,.048,.026,heightAt,pick([0x9a8572,0x826f62,0xa29480],rand),rand);
      }
      stats.pottery++;
    }else if(site.kind==='reed'){
      // Cut stalks bound in a flattened bundle, with snapped ends.
      for(let j=0;j<12;j++){
        const v=(j-5.5)*.025,u=(rand()-.5)*.13;
        ribbon(batch,point(-.42+u,v),point(.43+u,v+(rand()-.5)*.06),.024,surface,pick([0x8e8c70,0x9c9679,0x777c65],rand));
      }
      for(const u of [-.22,.22])ribbon(batch,point(u,-.17),point(u,.17),.045,(px,pz)=>surface(px,pz)+.008,0x68695d);
      stats.reedBundles++;
    }else{
      // Mason's wedge pile and a discarded punched iron tie.
      for(let j=0;j<6;j++){
        const [px,pz]=point((rand()-.5)*.6,(rand()-.5)*.48);
        fragment(batch,px,pz,.074+rand()*.073,.065,.048+rand()*.035,heightAt,pick(stone,rand),rand);
      }
      ribbon(batch,point(-.35,-.23),point(.35,-.19),.065,surface,0x686d68);
      for(const u of [-.26,.26]){
        const [px,pz]=point(u,-.21);
        stamp(batch,px,pz,.025,.022,0,(px,pz)=>surface(px,pz)+.006,0x454e51,rand,5);
      }
      stats.repairKits++;
    }
    reserved.push({x,z,w:1.4,d:1.4});
  }
  return {stats,reserved};
}
