import test from 'node:test';
import assert from 'node:assert/strict';
import { addGroundDetail, addPavingWear } from '../game/ground-detail.js';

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
      assert.ok(Math.abs(x-2) < .29 && Math.abs(z+8) < .205);
      assert.ok(y > .848 && y < .86);
    }
    const [a,b,c] = points;
    assert.ok((b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2]) > 0, 'surface normals face up');
  }
});
