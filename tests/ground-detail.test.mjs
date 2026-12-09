import test from 'node:test';
import assert from 'node:assert/strict';
import { addGroundDetail, addPavingWear, addTerrainSkin, terrainColor, weatheredSettColor, addPlankWear, addTidalTraces, addDrainDeposits, addQuayCopingWear, addFieldRemnants, addWorkRemnants } from '../game/ground-detail.js';

function seeded(seed = 91472) {
  return () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return (seed >>> 0) / 4294967296; };
}
class RecordingBatch {
  triangles = [];
  triangle(a, b, c, color, shade = 1) { this.triangles.push({ points: [a, b, c], color, shade }); }
  quad(a, b, c, d, color, shade = 1) { this.triangle(a, b, c, color, shade); this.triangle(a, c, d, color, shade); }
}
const shore = [[-16,-16], [16,-16], [16,16], [-16,16]];
const inside = (x,z) => Math.abs(x) < 16 && Math.abs(z) < 16;
const heightAt = (x,z) => -.12 * z;
const pathAt = (x,z) => Math.abs(x) < 3;
const pavingMargin = (x,z) => 3 - Math.abs(x);
const colliders = [{ x: 7, z: 3, w: 3, d: 4 }];
const exclusions = [{ x: -8, z: -2, w: 2, d: 3 }];
function generate(quality = 'high') {
  const batch = new RecordingBatch();
  const stats = addGroundDetail(batch, {
    shore, inside, heightAt, pathAt, pavingMargin, colliders, exclusions,
    surfaceBreaks: [0], quality, rand: seeded()
  });
  return { batch, stats };
}

test('ground scatter is deterministic and quality has a bounded triangle budget', () => {
  const high = generate(), again = generate(), balanced = generate('balanced');
  assert.deepEqual(high.stats, again.stats);
  assert.deepEqual(high.batch.triangles, again.batch.triangles);
  assert.ok(high.stats.patches > 50 && high.stats.fragments > 100 && high.stats.tufts > 0 && high.stats.offcuts > 0);
  assert.ok(balanced.stats.patches > 20 && balanced.stats.fragments > 50);
  assert.ok(balanced.batch.triangles.length < high.batch.triangles.length);
  assert.ok(high.batch.triangles.length < 30000);
});

test('scatter conforms to slopes, stays ashore and clears paths and authored footprints', () => {
  const { batch } = generate();
  for (const { points, shade } of batch.triangles) {
    assert.ok(Number.isFinite(shade));
    for (const [x, y, z] of points) {
      assert.ok([x,y,z].every(Number.isFinite));
      assert.ok(inside(x,z));
      assert.ok(!pathAt(x,z));
      assert.ok(![...colliders,...exclusions].some(c =>
        Math.abs(x-c.x) < c.w/2 && Math.abs(z-c.z) < c.d/2));
      const rise = y-heightAt(x,z);
      assert.ok(rise >= .0059 && rise < .22, 'detail must remain close to the surface');
    }
    assert.ok(points.every(p => p[2] > 0) || points.every(p => p[2] < 0), 'no primitive may bridge a slope break');
  }
});

test('paving wear stays on its individual sett and below combat indicators', () => {
  const batch = new RecordingBatch(), rand = seeded();
  for (let i = 0; i < 150; i++) addPavingWear(batch, { x: 2, y: .848, z: -8, rand });
  assert.ok(batch.triangles.length > 200);
  for (const { points } of batch.triangles) {
    for (const [x,y,z] of points) {
      assert.ok(Math.abs(x-2) < .29 && Math.abs(z+8) < .20);
      assert.ok(y > .848 && y < .86);
    }
    const [a,b,c] = points;
    assert.ok((b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2]) > 0, 'surface normals face up');
  }
});


test('terrain skin exactly covers the authored coastline and has continuous vertex colours', () => {
  const shore = [[-22,-32],[-14,-36],[-4,-37],[7,-35],[15,-31],[20,-23],[23,-11],[23,1],[20,11],[14,17],[5,19],[-6,19],[-15,17],[-19,10],[-21,1],[-24,-13],[-24,-24]];
  const heightAt = (x,z) => z>=0 ? 0 : z<=-6 ? .8 : -z*.8/6;
  const batch = { vertices: [], indices: [], vertex(x,y,z,nx,ny,nz,color) {
    this.vertices.push({x,y,z,nx,ny,nz,color}); return this.vertices.length-1;
  }};
  const count=addTerrainSkin(batch,{shore,heightAt,surfaceBreaks:[-6,0]});
  assert.ok(count>500 && count<1800);
  assert.equal(batch.indices.length,count*3);
  const colors = new Map(), unique = new Set();
  let area=0;
  for(let i=0;i<batch.indices.length;i+=3) {
    const [a,b,c]=batch.indices.slice(i,i+3).map(j=>batch.vertices[j]);
    const cross=(b.z-a.z)*(c.x-a.x)-(b.x-a.x)*(c.z-a.z);
    assert.ok(cross>0);
    area+=cross/2;
    for(const p of [a,b,c]){
      assert.ok(p.ny>0 && Math.abs(Math.hypot(p.nx,p.ny,p.nz)-1)<1e-9);
      assert.ok(Math.abs(p.y-(heightAt(p.x,p.z)-.025))<1e-10);
      assert.equal(p.color,terrainColor(p.x,p.z));
      const key=p.x.toFixed(8)+','+p.z.toFixed(8);
      if(colors.has(key)) assert.equal(p.color,colors.get(key));
      colors.set(key,p.color); unique.add(p.color);
    }
    for(const z of [-6,0]) assert.ok(!([a,b,c].some(p=>p.z<z-1e-9) && [a,b,c].some(p=>p.z>z+1e-9)));
  }
  const shoreArea=Math.abs(shore.reduce((sum,a,i)=>{
    const b=shore[(i+1)%shore.length];return sum+a[0]*b[1]-b[0]*a[1];
  },0))/2;
  assert.ok(Math.abs(area-shoreArea)<1e-6);
  assert.ok(unique.size>80);
  assert.notEqual(weatheredSettColor(0x858b8c,5.3,13),weatheredSettColor(0x858b8c,-9,13));
});

test('jetty wear fits both plank orientations and all flat marks face up', () => {
  for(const alongX of [true,false]){
    const batch=new RecordingBatch(),rand=seeded();
    for(let i=0;i<100;i++)addPlankWear(batch,{x:1,z:2,y:.105,length:alongX?3.4:2.3,width:.265,alongX,rand});
    assert.ok(batch.triangles.length>1000 && batch.triangles.length<5000);
    for(const {points} of batch.triangles){
      const [a,b,c]=points;
      assert.ok((b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2])>0);
      for(const [x,y,z] of points){
        const u=alongX?x-1:z-2,v=alongX?z-2:x-1;
        assert.ok(Math.abs(u)<(alongX?1.7:1.15) && Math.abs(v)<.1325);
        assert.ok(y>.105 && y<.113);
      }
    }
  }
});

test('tidal traces are sparse and avoid slopes, paths and authored objects', () => {
  const shore=[[-24,-37],[24,-37],[24,20],[-24,20]];
  const inside=(x,z)=>Math.abs(x)<24 && z>-37 && z<20;
  const heightAt=(x,z)=>z>=0?0:z<=-6?.8:-z*.8/6;
  const pathAt=(x,z)=>Math.abs(x)<15 && z>2;
  const pavingMargin=()=>1;
  const colliders=[{x:-17,z:10,w:1.5,d:3}];
  const batch=new RecordingBatch();
  const stats=addTidalTraces(batch,{shore,inside,heightAt,pathAt,pavingMargin,colliders,surfaceBreaks:[-6,0],rand:seeded()});
  assert.ok(stats.pools>2 && stats.runnels>2 && stats.pools+stats.runnels<70);
  for(const {points} of batch.triangles) for(const [x,y,z] of points) {
    assert.ok(inside(x,z) && !pathAt(x,z));
    assert.ok(!(Math.abs(x+17)<.75 && Math.abs(z-10)<1.5));
    assert.ok(z>0 || z<-6);
    assert.ok(y-heightAt(x,z)>.014 && y-heightAt(x,z)<.020);
  }
});


test('drain mineral buildup and quay coping deposits stay on their supporting surfaces',()=>{
  const batch=new RecordingBatch(),rand=seeded();
  for(let i=0;i<100;i++)addDrainDeposits(batch,{x:5.3,z:12,rand,grated:i%2===0});
  for(const {points} of batch.triangles)for(const [x,y,z] of points){
    assert.ok(Math.abs(x-5.3)<.31 && Math.abs(z-12)<.20);
    assert.ok(y>=.064 && y<=.079);
  }
  const coping=new RecordingBatch();
  for(let i=0;i<100;i++)addQuayCopingWear(coping,{x:3,z:18.2,y:.12,rand});
  for(const {points} of coping.triangles)for(const [x,y,z] of points){
    assert.ok(Math.abs(x-3)<.365 && Math.abs(z-18.2)<.36);
    assert.ok(y>.12 && y<.127);
  }
});

test('field remnants and work vignettes stay outside the lanes and have bounded height',()=>{
  const shore=[[-24,-37],[24,-37],[24,20],[-24,20]];
  const inside=(x,z)=>Math.abs(x)<24 && z>-37 && z<20;
  const heightAt=(x,z)=>z>=0?0:z<=-6?.8:-z*.8/6;
  const pathAt=(x,z)=>Math.abs(x)<7;
  const pavingMargin=()=>1;
  const colliders=[{x:12,z:-9,w:1.5,d:1.5}];
  const options={shore,inside,heightAt,pathAt,pavingMargin,colliders,surfaceBreaks:[-6,0],rand:seeded()};
  const batch=new RecordingBatch(),fields=addFieldRemnants(batch,options);
  const work=addWorkRemnants(batch,{...options,exclusions:fields.reserved,rand:seeded(52319)});
  assert.ok(fields.stats.fieldRows>10 && fields.stats.fieldSegments>80 && fields.stats.stubble>10);
  assert.ok(work.stats.nets>0 && work.stats.pottery>0 && work.stats.reedBundles>0 && work.stats.repairKits>0);
  for(const {points} of batch.triangles)for(const [x,y,z] of points){
    assert.ok([x,y,z].every(Number.isFinite) && inside(x,z) && !pathAt(x,z));
    assert.ok(!(Math.abs(x-12)<.75 && Math.abs(z+9)<.75));
    assert.ok(y-heightAt(x,z)>0 && y-heightAt(x,z)<.21);
  }
  // Raised 5-face field profiles plus crop stubble have a larger fixed budget.
  assert.ok(batch.triangles.length<6500);
});
