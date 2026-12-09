/**
 * Alasia: The Fourth Bell — deterministic rules for the Marlbank field prototype.
 * No DOM, renderer, clock, storage or network dependencies belong in this file.
 */

export const SAVE_VERSION = 1;
export const MAX_HEALTH = 100;
export const MAX_FLASKS = 3;
export const REQUIRED_FITTINGS = 3;

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const finite = (value) => typeof value === 'number' && Number.isFinite(value);
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export function createProgress() {
  return {
    version: SAVE_VERSION,
    started: false,
    fittings: 0,
    gaugeRead: false,
    sluiceRepaired: false,
    bossDefeated: false,
    completed: false,
    spokeToAda: false,
    enemiesDefeated: [],
    collected: [],
    checkpoint: { x: 0, z: 14 },
    health: MAX_HEALTH,
    flasks: MAX_FLASKS,
    playSeconds: 0,
    deaths: 0,
  };
}

/** Return the current task; target is an interactable ID, not a coordinate. */
export function objectives(progress) {
  const common = { total: 5, complete: false };
  if (!progress.started) {
    return { ...common, step: 1, title: 'Hold the quay', detail: 'Find Siv at the landing. The lower shore is moving.', target: 'siv' };
  }
  if (!progress.gaugeRead) {
    return { ...common, step: 2, title: 'Read the old waterline', detail: 'Inspect the survey gauge at Gauge Steps.', target: 'gauge' };
  }
  if (progress.fittings < REQUIRED_FITTINGS) {
    return {
      ...common, step: 3, title: 'Gather the iron fittings',
      detail: `${progress.fittings} / ${REQUIRED_FITTINGS} fittings recovered. Search the work stores and the fallen load harnesses.`,
      target: progress.collected.includes('supply-cache') ? 'salvage' : 'supply',
    };
  }
  if (!progress.bossDefeated) {
    return { ...common, step: 4, title: 'Release South Cut', detail: 'Reach the sluice and break the load holding its keeper.', target: 'sluice' };
  }
  if (!progress.sluiceRepaired) {
    return { ...common, step: 4, title: 'Seat the new braces', detail: 'Fit the three iron collars to the South Cut sluice.', target: 'sluice' };
  }
  if (!progress.completed) {
    return { ...common, step: 5, title: 'A shore still standing', detail: 'Return to Siv at Low Quay. The ferry can sail.', target: 'siv' };
  }
  return {
    ...common, step: 5, complete: true, title: 'The long board',
    detail: 'South Cut is holding. The people of Low Quay have a way home.', target: null,
  };
}

function reply(speaker, title, text, label = 'Continue', more = {}) {
  return { speaker, title, text, choices: [{ id: 'close', label }], toast: '', changed: false, ...more };
}

function collectFitting(progress, id) {
  if (progress.collected.includes(id)) return false;
  progress.collected.push(id);
  progress.fittings = Math.min(REQUIRED_FITTINGS, progress.fittings + 1);
  return true;
}

/**
 * Advance a deliberate interaction, mutating the supplied progress object.
 * `context.x/z` may set a safe checkpoint; `dangerNearby` blocks repairs/rest.
 * Any salvage ID is idempotent, so refreshing cannot duplicate a pickup.
 */
export function interact(id, progress, context = {}) {
  if (id === 'siv') {
    if (!progress.started) {
      progress.started = true;
      return reply('Siv', 'The long board',
        'That chalk line used to meet the stair. Now look at it.\n\nRead the gauge, then take three sound iron fittings to South Cut. The keeper is caught in the load. Free the mechanism and seat the braces before the next high water.\n\nI’ll hold the ferry here. There are still people to bring across.',
        'I’ll go to Gauge Steps.', { changed: true, toast: 'Work order accepted · Hold the quay' });
    }
    if (progress.completed) {
      return reply('Siv', 'A quiet landing',
        'There. Hear that? Just rope against the post.\n\nI’d forgotten what this place sounded like when the stone wasn’t moving. Stay a while, if you like.', 'Stay on Marlbank');
    }
    if (progress.sluiceRepaired) {
      progress.completed = true;
      progress.health = MAX_HEALTH;
      progress.flasks = MAX_FLASKS;
      return reply('Siv', 'A shore still standing',
        'The lower gauge has stopped falling. We’ve got our level board back.\n\nWe can take the passengers and their door. On edge, hinges in. Tessa says she’ll find room.\n\nYou bought us a tide. That’s a real thing. Thank you.',
        'Watch the ferry out', { changed: true, toast: 'Field work complete · The long board' });
    }
    return reply('Siv', 'Still holding',
      progress.gaugeRead
        ? `You’ve seen the drop, then. ${progress.fittings < REQUIRED_FITTINGS ? `You still need ${REQUIRED_FITTINGS - progress.fittings} iron fitting${progress.fittings === 2 ? '' : 's'}. There are sound ones in the work stores and the old harnesses.` : 'Take those fittings to South Cut. Once the keeper is free, the braces can take the strain.'}\n\nI’ll keep the landing clear.`
        : 'The gauge is north of here, on the old stone steps. Compare its chalk line with the stair beside it. Then you’ll know which part has moved.',
      'Back to work');
  }

  if (id === 'ada') {
    const changed = !progress.spokeToAda;
    progress.spokeToAda = true;
    return reply('Ada Sen', 'What the shore remembers',
      'They told us Sere had always been a shoal. I remember the baker’s threshold. I remember how high it was to step over.\n\nA line on stone is harder to argue with than an old woman. Read it carefully. And if they ask you to sign for more than you’ve repaired, leave no empty space.',
      'I’ll remember.', { changed });
  }

  if (id === 'gauge') {
    const changed = !progress.gaugeRead;
    progress.gaugeRead = true;
    return reply('Field observation', 'One course lower',
      'The survey cut continues from the bedrock post to the stair cheek. Yesterday they met. Today the stair has fallen a full stone course.\n\nThe tide has not risen. Marlbank has settled.\n\nThe return collar at South Cut is taking a load this shore was never meant to carry.',
      'Record the measurement', { changed, toast: changed ? 'Observation recorded · The shore has dropped' : '' });
  }

  if (id === 'supply' || id.startsWith('salvage:')) {
    const salvageId = id === 'supply' ? 'supply-cache' : id.slice(8);
    if (!salvageId || salvageId.length > 160) return reply('Work stores', 'No usable fitting', 'There is nothing here that will take the load.');
    const changed = collectFitting(progress, salvageId);
    return reply(id === 'supply' ? 'Work stores' : 'Recovered harness', changed ? 'Sound iron' : 'Already searched',
      changed
        ? `A split iron collar, its hinge still true. There is enough metal here to hold a brace.\n\n${progress.fittings} of ${REQUIRED_FITTINGS} fittings recovered.`
        : 'You have already taken the usable fitting. The remaining iron is too far gone.',
      changed ? 'Stow the fitting' : 'Continue',
      { changed, toast: changed ? `Iron fitting recovered · ${progress.fittings} / ${REQUIRED_FITTINGS}` : '' });
  }

  if (id === 'sluice') {
    if (progress.sluiceRepaired) {
      return reply('South Cut', 'The braces hold', 'The return lever rests against its new stop. Water passes through the cut in an even sheet.\n\nSiv will be waiting at the landing.', 'Return to Low Quay');
    }
    if (!progress.started) {
      return reply('South Cut', 'An unfamiliar load', 'The mechanism is straining against its stop. Before touching it, find Siv at the landing and learn what has failed.');
    }
    if (!progress.gaugeRead) {
      return reply('South Cut', 'Read the shore first', 'You need the measurement from Gauge Steps to know where to seat the return brace. Inspect the old survey cut.');
    }
    if (!progress.bossDefeated || context.dangerNearby) {
      return reply('South Cut', 'Under load', 'The keeper’s harness is pulling with every stroke. There is no safe purchase for a repair.\n\nBreak the held load, then return to the lever.');
    }
    if (progress.fittings < REQUIRED_FITTINGS) {
      return reply('South Cut', 'Three collars', `The brace needs three sound iron collars. You have ${progress.fittings}.\n\nSearch the work stores and the fallen harnesses along the quay.`);
    }
    progress.sluiceRepaired = true;
    progress.health = MAX_HEALTH;
    return reply('South Cut', 'A different sound',
      'You seat the first collar. Then the second. The third takes with a short, hard knock.\n\nFor a moment the whole quay answers. Then the strain settles into the new brace, and the water begins to run evenly.\n\nLow Quay will hold through this tide.',
      'Go back to Siv', { changed: true, toast: 'South Cut repaired · Return to Siv' });
  }

  if (id === 'ferry') {
    if (context.dangerNearby) return reply('Low Quay', 'No time to rest', 'Clear the landing before you put down your tools.');
    const changed = progress.health !== MAX_HEALTH || progress.flasks !== MAX_FLASKS;
    progress.health = MAX_HEALTH;
    progress.flasks = MAX_FLASKS;
    if (finite(context.x) && finite(context.z)) progress.checkpoint = { x: context.x, z: context.z };
    return reply('Low Quay', 'A moment under the eaves',
      'A dry bench, fresh water, a clean length of binding. You check the pins in your tool and tighten the strap.\n\nHealth and field dressings restored. Your progress is saved here.',
      'Back to the shore', { changed: true, toast: changed ? 'Rested · Health and dressings restored' : 'Safe point · Low Quay' });
  }

  return reply('Marlbank', 'Along the shore', 'Salt has worked into every joint. Someone has been here before you, keeping it together.');
}

/** Register each defeated actor exactly once. A fitting can be awarded directly or dropped for interaction. */
export function recordDefeat(progress, id, { boss = false, fitting = false } = {}) {
  if (typeof id !== 'string' || !id || progress.enemiesDefeated.includes(id)) return false;
  progress.enemiesDefeated.push(id);
  if (boss) progress.bossDefeated = true;
  if (fitting) collectFitting(progress, `enemy:${id}`);
  return true;
}

export function serializeProgress(progress) {
  const safe = loadProgress(progress);
  if (!safe) throw new TypeError('Cannot save invalid Marlbank progress.');
  return JSON.stringify(safe);
}

/** Return a fresh validated save, or null. Never mutate or trust the source object. */
export function loadProgress(raw) {
  try {
    const input = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!input || typeof input !== 'object' || Array.isArray(input) || input.version !== SAVE_VERSION) return null;
    const result = createProgress();
    for (const key of ['started', 'gaugeRead', 'sluiceRepaired', 'bossDefeated', 'completed', 'spokeToAda']) {
      if (input[key] !== undefined && typeof input[key] !== 'boolean') return null;
      result[key] = input[key] ?? result[key];
    }
    for (const key of ['fittings', 'health', 'flasks', 'playSeconds', 'deaths']) {
      if (input[key] !== undefined && !finite(input[key])) return null;
    }
    result.fittings = clamp(Math.floor(input.fittings ?? 0), 0, REQUIRED_FITTINGS);
    result.health = clamp(input.health ?? MAX_HEALTH, 0, MAX_HEALTH);
    result.flasks = clamp(Math.floor(input.flasks ?? MAX_FLASKS), 0, MAX_FLASKS);
    result.playSeconds = clamp(input.playSeconds ?? 0, 0, 10_000_000);
    result.deaths = clamp(Math.floor(input.deaths ?? 0), 0, 1_000_000);
    for (const key of ['enemiesDefeated', 'collected']) {
      const values = input[key] ?? [];
      if (!Array.isArray(values) || values.length > 2048 || values.some(value => typeof value !== 'string' || value.length > 160)) return null;
      // Keep saves created before the island rename compatible with the same actors and pickups.
      result[key] = [...new Set(values.map(value => value.replace(/^(enemy:)?orren-(\d+)$/, '$1marlbank-$2')))];
    }
    if (input.checkpoint !== undefined) {
      if (!input.checkpoint || !finite(input.checkpoint.x) || !finite(input.checkpoint.z)) return null;
      if (Math.abs(input.checkpoint.x) > 1000 || Math.abs(input.checkpoint.z) > 1000) return null;
      result.checkpoint = { x: input.checkpoint.x, z: input.checkpoint.z };
    }
    // A damaged or edited save must not strand the player after a skipped repair.
    if (result.sluiceRepaired && (!result.started || !result.gaugeRead || !result.bossDefeated || result.fittings < REQUIRED_FITTINGS)) return null;
    if (result.completed && !result.sluiceRepaired) return null;
    return result;
  } catch {
    return null;
  }
}

function intersectsCollider(x, z, collider, radius) {
  if (collider.disabled) return false;
  if (finite(collider.radius) || finite(collider.r)) {
    return Math.hypot(x - collider.x, z - collider.z) < radius + (collider.radius ?? collider.r) - 0.00001;
  }
  const halfW = (collider.w ?? collider.width ?? 0) / 2;
  const halfD = (collider.d ?? collider.depth ?? 0) / 2;
  const nearX = clamp(x, collider.x - halfW, collider.x + halfW);
  const nearZ = clamp(z, collider.z - halfD, collider.z + halfD);
  return Math.hypot(x - nearX, z - nearZ) < radius - 0.00001;
}

/**
 * Circle-versus-world movement, substepped to prevent dodge tunnelling.
 * Axis separation permits natural wall sliding. World-edge tests include the feet.
 */
export function resolveMovement(position, delta, colliders = [], isWalkable = () => true, radius = 0.36) {
  if (!position || !delta || !finite(position.x) || !finite(position.z) || !finite(delta.x) || !finite(delta.z)) {
    throw new TypeError('Movement requires finite x/z coordinates.');
  }
  const bodyRadius = clamp(radius, 0.05, 10);
  const travel = Math.hypot(delta.x, delta.z);
  const steps = Math.max(1, Math.ceil(travel / Math.max(0.05, bodyRadius * 0.45)));
  if (steps > 8192) return { ...position, blocked: true };
  const dx = delta.x / steps;
  const dz = delta.z / steps;
  let x = position.x;
  let z = position.z;
  let blocked = false;
  const allowed = (px, pz) => {
    if (!isWalkable(px, pz) || !isWalkable(px - bodyRadius, pz) || !isWalkable(px + bodyRadius, pz)
      || !isWalkable(px, pz - bodyRadius) || !isWalkable(px, pz + bodyRadius)) return false;
    return !colliders.some(collider => intersectsCollider(px, pz, collider, bodyRadius));
  };
  for (let i = 0; i < steps; i++) {
    if (dx !== 0) {
      if (allowed(x + dx, z)) x += dx;
      else blocked = true;
    }
    if (dz !== 0) {
      if (allowed(x, z + dz)) z += dz;
      else blocked = true;
    }
  }
  return { ...position, x, z, blocked };
}

export function damageForAttack(kind = 'light', combo = 0) {
  if (kind === 'heavy') return 38;
  if (kind === 'brace' || kind === 'release') return 48;
  if (kind === 'warden') return 26;
  if (kind === 'drowned' || kind === 'held') return 13;
  if (kind === 'dodge') return 0;
  return [20, 24, 32][((Math.floor(combo) % 3) + 3) % 3];
}

const ENEMY_RULES = {
  drowned: { maxHp: 64, speed: 1.75, aggro: 9, leash: 18, range: 1.8, windup: 0.82, active: 0.16, recovery: 0.86, damage: 13, arc: 1.65, radius: 0.43 },
  warden: { maxHp: 280, speed: 1.35, aggro: 12, leash: 24, range: 3.15, windup: 1.12, active: 0.2, recovery: 1.18, damage: 26, arc: Math.PI * 2, radius: 0.8 },
};

export function createEnemy(kind = 'drowned', x = 0, z = 0, id = `${kind}:${x}:${z}`) {
  const rules = ENEMY_RULES[kind] ?? ENEMY_RULES.drowned;
  return { id, kind, x, z, homeX: x, homeZ: z, hp: rules.maxHp, maxHp: rules.maxHp, state: 'idle', timer: 0, facing: 0, radius: rules.radius, windupProgress: 0 };
}

function eventFor(type, enemy, rules) {
  return {
    type, id: enemy.id, kind: enemy.kind, x: enemy.x, z: enemy.z,
    angle: enemy.facing, range: rules.range, arc: rules.arc,
    damage: rules.damage, duration: rules.windup,
  };
}

/** Mutates one enemy; events have no side effects. Caller resolves movement and strike damage. */
export function advanceEnemy(enemy, player, dt) {
  const events = [];
  if (!finite(dt) || dt <= 0 || !enemy || !player) return events;
  const rules = ENEMY_RULES[enemy.kind] ?? ENEMY_RULES.drowned;
  if (!finite(enemy.hp)) enemy.hp = rules.maxHp;
  if (enemy.hp <= 0) {
    enemy.state = 'dead';
    enemy.windupProgress = 0;
    return events;
  }
  enemy.homeX ??= enemy.x;
  enemy.homeZ ??= enemy.z;
  enemy.timer ??= 0;
  enemy.facing ??= 0;
  enemy.state ??= 'idle';
  const playerAlive = (player.hp ?? player.health ?? 1) > 0;
  const advance = Math.min(dt, 0.25); // a tab wake-up never fast-forwards a fight
  const count = Math.max(1, Math.ceil(advance / (1 / 60)));
  const step = advance / count;
  for (let i = 0; i < count; i++) {
    const dx = player.x - enemy.x;
    const dz = player.z - enemy.z;
    const separation = Math.hypot(dx, dz);
    const fromHome = Math.hypot(enemy.x - enemy.homeX, enemy.z - enemy.homeZ);
    if ((!playerAlive || fromHome > rules.leash) && !['return', 'dead'].includes(enemy.state)) {
      enemy.state = 'return';
      enemy.timer = 0;
      enemy.windupProgress = 0;
    }

    if (enemy.state === 'idle') {
      if (playerAlive && separation < rules.aggro) {
        enemy.state = 'chase';
        events.push(eventFor('aggro', enemy, rules));
      }
    } else if (enemy.state === 'chase') {
      enemy.facing = Math.atan2(dx, dz);
      if (separation <= rules.range * 0.88) {
        enemy.state = 'windup';
        enemy.timer = rules.windup;
        enemy.windupProgress = 0;
        events.push(eventFor('telegraph', enemy, rules));
      } else if (separation > 0.001) {
        const movement = Math.min(rules.speed * step, Math.max(0, separation - rules.range * 0.82));
        enemy.x += dx / separation * movement;
        enemy.z += dz / separation * movement;
      }
    } else if (enemy.state === 'windup') {
      enemy.timer -= step;
      enemy.windupProgress = clamp(1 - enemy.timer / rules.windup, 0, 1);
      if (enemy.timer <= 0) {
        enemy.state = 'attack';
        enemy.timer += rules.active;
        events.push(eventFor('strike', enemy, rules));
      }
    } else if (enemy.state === 'attack') {
      enemy.timer -= step;
      if (enemy.timer <= 0) {
        enemy.state = 'recover';
        enemy.timer += rules.recovery;
        enemy.windupProgress = 0;
        events.push(eventFor('recover', enemy, rules));
      }
    } else if (enemy.state === 'recover' || enemy.state === 'stagger') {
      enemy.timer -= step;
      if (enemy.timer <= 0) enemy.state = 'chase';
    } else if (enemy.state === 'return') {
      const hx = enemy.homeX - enemy.x;
      const hz = enemy.homeZ - enemy.z;
      const homeDistance = Math.hypot(hx, hz);
      if (homeDistance <= rules.speed * step) {
        enemy.x = enemy.homeX;
        enemy.z = enemy.homeZ;
        enemy.state = 'idle';
        events.push(eventFor('idle', enemy, rules));
      } else {
        enemy.facing = Math.atan2(hx, hz);
        enemy.x += hx / homeDistance * rules.speed * step;
        enemy.z += hz / homeDistance * rules.speed * step;
      }
    }
  }
  return events;
}

/** Strike containment is shared by gameplay and deterministic combat tests. */
export function attackHits(attack, target, targetRadius = 0.36) {
  const dx = target.x - attack.x;
  const dz = target.z - attack.z;
  const separation = Math.hypot(dx, dz);
  if (separation > attack.range + targetRadius) return false;
  if (separation < targetRadius || attack.arc >= Math.PI * 2 - 0.001) return true;
  const angle = Math.atan2(dx, dz) - attack.angle;
  const wrapped = Math.atan2(Math.sin(angle), Math.cos(angle));
  const margin = Math.asin(clamp(targetRadius / separation, 0, 1));
  return Math.abs(wrapped) <= attack.arc / 2 + margin;
}
