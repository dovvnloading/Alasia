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
  surfaceBreaks = [], quality = 'high', rand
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
      stamp(batch, x, z, radius, radius * (.48 + rand() * .35), angle,
        (px, pz) => heightAt(px, pz) + .006, color, rand, 9);
      stamp(batch, x, z, radius * .53, radius * .32, angle + .2,
        (px, pz) => heightAt(px, pz) + .010, reedward ? 0x65746a : 0x626c6b, rand, 7);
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
