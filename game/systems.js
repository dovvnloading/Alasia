/**
 * Alasia: The Fourth Bell — deterministic rules for the Marlbank field prototype.
 * No DOM, renderer, clock, storage or network dependencies belong in this file.
 */

import { stockEquipment, validatedEquipment, validatedEquipmentGround, leaveEquipmentDrop } from './equipment.js';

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
    equipment: stockEquipment(),
    equipmentGround: {},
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

/** Register each defeated actor exactly once. Mission iron is immediate; known encounters leave equipment on the shore. */
export function recordDefeat(progress, id, { boss = false, fitting = false, dropPosition } = {}) {
  if (typeof id !== 'string' || !id || progress.enemiesDefeated.includes(id)) return false;
  progress.enemiesDefeated.push(id);
  if (boss) progress.bossDefeated = true;
  if (fitting) collectFitting(progress, `enemy:${id}`);
  leaveEquipmentDrop(progress, id, dropPosition);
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
    // Old saves have no ground bundles: defeated sources stay recovered.
    result.equipmentGround = validatedEquipmentGround(result, input.equipmentGround);
    result.equipment = validatedEquipment(result, input.equipment);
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

/** The same clearance test used by player movement, save repair and salvage. */
export function canStandAt(point, colliders = [], isWalkable = () => true, radius = .34) {
  const {x,z} = point ?? {};
  if (!finite(x) || !finite(z)) return false;
  if (!isWalkable(x,z) || !isWalkable(x-radius,z) || !isWalkable(x+radius,z) ||
      !isWalkable(x,z-radius) || !isWalkable(x,z+radius)) return false;
  return !colliders.some(collider => intersectsCollider(x,z,collider,radius));
}

/** Keep the bundle clear of scenery and work-order targets. */
export function safeSalvagePosition(point, home, world, occupied = []) {
  const clear = p => canStandAt(p,world.colliders,world.isWalkable,.45);
  const distinct = p => ![...world.interactables,...occupied].some(other => distance(p,other)<1.1);
  const candidates = [];
  for (const origin of [point,home,world.spawn]) {
    if (!finite(origin?.x) || !finite(origin?.z)) continue;
    candidates.push({x:origin.x,z:origin.z});
    for (const radius of [.5,1,1.5,2.5,4]) {
      for (let i=0;i<12;i++) {
        const angle = i*Math.PI/6;
        candidates.push({x:origin.x+Math.cos(angle)*radius,z:origin.z+Math.sin(angle)*radius});
      }
    }
  }
  return candidates.find(p => clear(p) && distinct(p)) ?? candidates.find(clear) ?? {x:world.spawn.x,z:world.spawn.z};
}

/** Prevent a pickup prompt or collection through a thin wall. */
export function salvagePathClear(from,to,world) {
  const steps = Math.max(1,Math.ceil(distance(from,to)/.1));
  for (let i=1;i<=steps;i++) {
    const t=i/steps;
    if (!canStandAt({x:from.x+(to.x-from.x)*t,z:from.z+(to.z-from.z)*t},world.colliders,world.isWalkable,.12)) return false;
  }
  return true;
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
  const allowed = (px, pz) => canStandAt({x:px,z:pz},colliders,isWalkable,bodyRadius);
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
  if (kind === 'bridleshell') return 16;
  if (kind === 'dodge') return 0;
  return [20, 24, 32][((Math.floor(combo) % 3) + 3) % 3];
}

const ENEMY_RULES = {
  drowned: { maxHp: 64, maxPoise: 42, speed: 1.65, aggro: 6, leash: 18, radius: 0.43, stagger: 0.85 },
  bridleshell: { maxHp: 64, maxPoise: 46, speed: 2.05, aggro: 6.5, leash: 18, radius: 0.62, stagger: 1.05 },
  warden: { maxHp: 280, maxPoise: 100, speed: 1.35, aggro: 6.5, leash: 24, radius: 0.8, stagger: 0.95 },
};

const ATTACK_PATTERNS = {
  stroke: { shape: 'sector', range: 2.05, arc: 1.65, width: 0, engage: 1.75, windup: 0.94, active: 0.18, recovery: 1.14, damage: 14, guardDamage: 14 },
  rush: { shape: 'lane', range: 3.92, arc: 0, width: 1.22, engage: 3.3, windup: 0.9, active: 0.38, recovery: 1.32, damage: 16, guardDamage: 17, speed: 8, reach: 0.88 },
  overhead: { shape: 'lane', range: 3.5, arc: 0, width: 1.55, engage: 2.9, windup: 1.14, active: 0.2, recovery: 1.32, damage: 25, guardDamage: 20 },
  sweep: { shape: 'sector', range: 3.05, arc: 3.85, width: 0, engage: 2.55, windup: 1.04, active: 0.24, recovery: 1.24, damage: 22, guardDamage: 19 },
  slam: { shape: 'sector', range: 3.65, arc: Math.PI * 2, width: 0, engage: 3.0, windup: 1.5, active: 0.22, recovery: 1.65, damage: 28, guardDamage: 24 },
};

const rulesFor = enemy => ENEMY_RULES[enemy.kind] ?? ENEMY_RULES.drowned;
const angleBetween = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

function nextAttack(enemy) {
  if (enemy.kind === 'bridleshell') return 'rush';
  if (enemy.kind !== 'warden') return 'stroke';
  const sequence = enemy.phase === 2 ? ['slam', 'overhead', 'sweep'] : ['overhead', 'sweep'];
  return sequence[enemy.attackIndex % sequence.length];
}

function setAttack(enemy, kind) {
  const attack = ATTACK_PATTERNS[kind];
  Object.assign(enemy, {
    attackKind: kind, attackShape: attack.shape, attackRange: attack.range,
    attackArc: attack.arc, attackWidth: attack.width,
    windupDuration: attack.windup, attackDuration: attack.active, recoverDuration: attack.recovery,
    telegraphX: enemy.x, telegraphZ: enemy.z, telegraphAngle: enemy.facing,
    attackProgress: 0, recoveryProgress: 0, attackConnected: false,
  });
}

export function createEnemy(kind = 'drowned', x = 0, z = 0, id = `${kind}:${x}:${z}`) {
  const rules = ENEMY_RULES[kind] ?? ENEMY_RULES.drowned;
  const enemy = {
    id, kind, x, z, homeX: x, homeZ: z, hp: rules.maxHp, maxHp: rules.maxHp,
    state: 'idle', timer: 0, facing: 0, radius: rules.radius, windupProgress: 0,
    phase: 1, attackIndex: 0, attackSerial: 0, exposed: false,
    poise: rules.maxPoise, maxPoise: rules.maxPoise, poiseDelay: 0, poiseLock: 0,
  };
  setAttack(enemy, nextAttack(enemy));
  return enemy;
}

function eventFor(type, enemy, extra = {}) {
  const attack = ATTACK_PATTERNS[enemy.attackKind];
  return {
    type, id: enemy.id, kind: enemy.kind, phase: enemy.phase, attackKind: enemy.attackKind,
    attackId: `${enemy.id}:${enemy.attackSerial}`,
    x: enemy.telegraphX, z: enemy.telegraphZ, angle: enemy.telegraphAngle,
    shape: attack.shape, range: attack.range, arc: attack.arc, width: attack.width,
    damage: attack.damage, guardDamage: attack.guardDamage, duration: attack.windup,
    ...extra,
  };
}

function recoverEnemy(enemy, duration, remainder = 0) {
  enemy.state = 'recover';
  enemy.recoverDuration = duration;
  enemy.timer = duration + remainder;
  enemy.windupProgress = 0;
  enemy.attackProgress = 1;
  enemy.recoveryProgress = 0;
  enemy.exposed = true;
}

/** Interrupt an attack after a successful defense; repeated hits never extend this opening. */
export function staggerEnemy(enemy, duration = 0.85) {
  if (!enemy || enemy.hp <= 0 || enemy.state === 'dead' || enemy.state === 'stagger') return false;
  const rules = rulesFor(enemy);
  const opening = Math.max(clamp(finite(duration) ? duration : rules.stagger, 0.1, 2.5), enemy.state === 'recover' ? enemy.timer : 0);
  enemy.state = 'stagger';
  enemy.timer = opening;
  enemy.recoverDuration = opening;
  enemy.windupProgress = 0;
  enemy.attackProgress = 0;
  enemy.recoveryProgress = 0;
  enemy.exposed = true;
  enemy.poise = enemy.maxPoise ?? rules.maxPoise;
  enemy.poiseDelay = 0;
  enemy.poiseLock = opening + 0.8;
  return true;
}

/** Apply an authored hit to armor/poise. Attack x/z is the attacker's position. */
export function resolveEnemyHit(enemy, attack = {}) {
  const result = { damage: 0, armored: false, exposed: false, staggered: false, killed: false };
  if (!enemy || enemy.hp <= 0 || !finite(attack.damage) || attack.damage <= 0) return result;
  const rules = rulesFor(enemy);
  enemy.maxPoise ??= rules.maxPoise;
  enemy.poise ??= enemy.maxPoise;
  const exposed = enemy.state === 'recover' || enemy.state === 'stagger';
  const bearing = finite(attack.x) && finite(attack.z)
    ? Math.atan2(attack.x - enemy.x, attack.z - enemy.z) : enemy.facing;
  const relative = Math.abs(angleBetween(bearing, enemy.facing));
  let multiplier = exposed ? 1.25 : 1;
  let poiseMultiplier = exposed ? 1.2 : 1;
  if (!exposed && !attack.heavy) {
    if (enemy.kind === 'bridleshell' && relative < 1.3) {
      multiplier = 0.45;
      poiseMultiplier = 0.3;
    } else if (enemy.kind === 'bridleshell' && relative > 2.15) {
      multiplier = 1.25;
      poiseMultiplier = 1.2;
    } else if (enemy.kind === 'warden' && (enemy.state === 'windup' || enemy.state === 'attack')) {
      multiplier = 0.64;
      poiseMultiplier = 0.35;
    }
  }
  result.damage = Math.min(enemy.hp, Math.max(1, Math.round(attack.damage * multiplier)));
  result.armored = multiplier < 1;
  result.exposed = exposed || (enemy.kind === 'bridleshell' && relative > 2.15);
  // The witness pin redirects balance damage, never vitality or heavy releases.
  if (!attack.heavy) {
    if (result.armored && finite(attack.armoredImpactScale)) poiseMultiplier *= attack.armoredImpactScale;
    else if (result.exposed && finite(attack.exposedImpactScale)) poiseMultiplier *= attack.exposedImpactScale;
  }
  enemy.hp -= result.damage;
  enemy.poiseDelay = 1.8;
  if (enemy.hp <= 0) {
    enemy.state = 'dead';
    enemy.windupProgress = 0;
    enemy.exposed = false;
    result.killed = true;
  } else if (enemy.state !== 'stagger' && !(enemy.poiseLock > 0)) {
    const impact = finite(attack.impact) ? Math.max(0, attack.impact) : attack.heavy ? 55 : attack.damage * 0.75;
    enemy.poise = Math.max(0, enemy.poise - impact * poiseMultiplier);
    if (enemy.poise <= 0) result.staggered = staggerEnemy(enemy, rules.stagger);
  }
  return result;
}

/** A timed brace earns load and an interruption; a held guard still costs stamina. */
export function evaluateBrace(attack, player, braceAge = Infinity) {
  const failed = { blocked: false, perfect: false, guardBroken: false, staminaCost: 0, loadGain: 0, staggerTime: 0 };
  if (!attack || !player || player.bracing === false || !finite(attack.x) || !finite(attack.z)
    || !finite(player.x) || !finite(player.z)) return failed;
  const direction = Math.atan2(attack.x - player.x, attack.z - player.z);
  if (Math.abs(angleBetween(direction, player.facing ?? 0)) > 1.4) return failed;
  const gear = player.gear ?? {};
  const perfect = finite(braceAge) && braceAge >= 0 && braceAge <= (gear.braceWindow ?? 0.18);
  const cost = perfect ? (gear.trueBraceCost ?? 4) : Math.max(4, Math.max(10, attack.guardDamage ?? 14) + (gear.guardCostDelta ?? 0));
  if (!finite(player.stamina) || player.stamina < cost) return { ...failed, guardBroken: true, staminaCost: Math.max(0, player.stamina || 0) };
  return {
    blocked: true, perfect, guardBroken: false, staminaCost: cost, loadGain: perfect ? (gear.trueLoad ?? 34) : (gear.guardLoad ?? 18),
    staggerTime: perfect ? (attack.kind === 'warden' ? 0.85 : 1.05) + (gear.braceStaggerBonus ?? 0) : 0,
  };
}

/**
 * Mutates an enemy. Optional move(position, delta, radius) resolves world collision
 * before a rush can hit. `attack` starts presentation; `strike` attempts damage once.
 */
export function advanceEnemy(enemy, player, dt, { move } = {}) {
  const events = [];
  if (!finite(dt) || dt <= 0 || !enemy || !player) return events;
  const rules = rulesFor(enemy);
  if (!finite(enemy.hp)) enemy.hp = rules.maxHp;
  if (enemy.hp <= 0) {
    enemy.state = 'dead';
    enemy.windupProgress = 0;
    enemy.exposed = false;
    return events;
  }
  enemy.homeX ??= enemy.x;
  enemy.homeZ ??= enemy.z;
  enemy.timer ??= 0;
  enemy.facing ??= 0;
  enemy.state ??= 'idle';
  enemy.phase ??= 1;
  enemy.attackIndex ??= 0;
  enemy.attackSerial ??= 0;
  enemy.maxHp ??= rules.maxHp;
  enemy.maxPoise ??= rules.maxPoise;
  enemy.poise ??= enemy.maxPoise;
  enemy.poiseDelay ??= 0;
  enemy.poiseLock ??= 0;
  if (!ATTACK_PATTERNS[enemy.attackKind]) setAttack(enemy, nextAttack(enemy));
  const moveBy = (dx, dz) => {
    const previous = { x: enemy.x, z: enemy.z };
    const desired = { x: dx, z: dz };
    const resolved = move ? move(previous, desired, enemy.radius ?? rules.radius)
      : { x: previous.x + dx, z: previous.z + dz };
    if (!resolved || !finite(resolved.x) || !finite(resolved.z)) return { blocked: true };
    enemy.x = resolved.x;
    enemy.z = resolved.z;
    const constrained = Math.hypot(enemy.x - previous.x - dx, enemy.z - previous.z - dz) > 0.001;
    return { blocked: Boolean(resolved.blocked) || constrained };
  };
  const playerAlive = (player.hp ?? player.health ?? 1) > 0;
  const advance = Math.min(dt, 0.25); // a tab wake-up never fast-forwards a fight
  const count = Math.max(1, Math.ceil(advance / (1 / 60)));
  const step = advance / count;
  for (let i = 0; i < count; i++) {
    enemy.poiseLock = Math.max(0, enemy.poiseLock - step);
    enemy.poiseDelay = Math.max(0, enemy.poiseDelay - step);
    if (enemy.poiseDelay === 0 && enemy.state !== 'stagger') enemy.poise = Math.min(enemy.maxPoise, enemy.poise + step * 18);
    const dx = player.x - enemy.x;
    const dz = player.z - enemy.z;
    const separation = Math.hypot(dx, dz);
    const fromHome = Math.hypot(enemy.x - enemy.homeX, enemy.z - enemy.homeZ);
    if ((!playerAlive || fromHome > rules.leash) && !['return', 'dead'].includes(enemy.state)) {
      enemy.state = 'return';
      enemy.timer = 0;
      enemy.windupProgress = 0;
      enemy.exposed = false;
    }
    if (playerAlive && enemy.kind === 'warden' && enemy.phase === 1 && enemy.hp <= enemy.maxHp * 0.5 && enemy.state !== 'return') {
      enemy.phase = 2;
      enemy.attackIndex = 0;
      enemy.state = 'chase';
      staggerEnemy(enemy, 1.45);
      events.push(eventFor('phase', enemy, { duration: 1.45 }));
    }

    if (enemy.state === 'idle') {
      if (playerAlive && separation < rules.aggro) {
        enemy.state = 'chase';
        events.push(eventFor('aggro', enemy));
      }
    } else if (enemy.state === 'chase') {
      enemy.facing = Math.atan2(dx, dz);
      const attackKind = nextAttack(enemy);
      const attack = ATTACK_PATTERNS[attackKind];
      if (separation <= attack.engage) {
        setAttack(enemy, attackKind);
        enemy.state = 'windup';
        enemy.timer = attack.windup;
        enemy.windupProgress = 0;
        enemy.exposed = false;
        enemy.attackSerial++;
        events.push(eventFor('telegraph', enemy));
      } else if (separation > 0.001) {
        const movement = Math.min(rules.speed * step, Math.max(0, separation - attack.engage * 0.94));
        moveBy(dx / separation * movement, dz / separation * movement);
      }
    } else if (enemy.state === 'windup') {
      enemy.timer -= step;
      enemy.windupProgress = clamp(1 - enemy.timer / enemy.windupDuration, 0, 1);
      if (enemy.timer <= 0) {
        enemy.state = 'attack';
        enemy.timer += enemy.attackDuration;
        enemy.attackIndex++;
        enemy.attackProgress = 0;
        events.push(eventFor('attack', enemy, { duration: enemy.attackDuration }));
        if (enemy.attackKind !== 'rush') events.push(eventFor('strike', enemy));
      }
    } else if (enemy.state === 'attack') {
      const activeStep = Math.min(step, Math.max(0, enemy.timer));
      enemy.timer -= step;
      enemy.attackProgress = clamp(1 - enemy.timer / enemy.attackDuration, 0, 1);
      if (enemy.attackKind === 'rush') {
        const attack = ATTACK_PATTERNS.rush;
        const moved = moveBy(Math.sin(enemy.telegraphAngle) * attack.speed * activeStep, Math.cos(enemy.telegraphAngle) * attack.speed * activeStep);
        if (moved.blocked) {
          enemy.timer = 0;
          events.push(eventFor('impact', enemy, { x: enemy.x, z: enemy.z, duration: 0 }));
        } else if (!enemy.attackConnected) {
          const contact = eventFor('strike', enemy, { x: enemy.x, z: enemy.z, range: attack.reach });
          if (attackHits(contact, player, player.radius ?? 0.36)) {
            enemy.attackConnected = true;
            events.push(contact);
          }
        }
      }
      if (enemy.timer <= 0) {
        recoverEnemy(enemy, ATTACK_PATTERNS[enemy.attackKind].recovery, enemy.timer);
        events.push(eventFor('recover', enemy, { x: enemy.x, z: enemy.z, duration: enemy.recoverDuration }));
      }
    } else if (enemy.state === 'recover' || enemy.state === 'stagger') {
      enemy.timer -= step;
      enemy.recoveryProgress = clamp(1 - enemy.timer / enemy.recoverDuration, 0, 1);
      enemy.exposed = true;
      if (enemy.timer <= 0) {
        if (enemy.state === 'stagger') enemy.poise = enemy.maxPoise;
        enemy.state = 'chase';
        enemy.exposed = false;
      }
    } else if (enemy.state === 'return') {
      const hx = enemy.homeX - enemy.x;
      const hz = enemy.homeZ - enemy.z;
      const homeDistance = Math.hypot(hx, hz);
      if (homeDistance <= rules.speed * step) {
        const moved = moveBy(hx, hz);
        if (!moved.blocked) {
          enemy.state = 'idle';
          enemy.poise = enemy.maxPoise;
          events.push(eventFor('idle', enemy, { x: enemy.x, z: enemy.z }));
        }
      } else {
        enemy.facing = Math.atan2(hx, hz);
        moveBy(hx / homeDistance * rules.speed * step, hz / homeDistance * rules.speed * step);
      }
    }
  }
  return events;
}

/** Strike containment is shared by gameplay and deterministic combat tests. */
export function attackHits(attack, target, targetRadius = 0.36) {
  if (!attack || !target || !finite(attack.x) || !finite(attack.z) || !finite(target.x) || !finite(target.z) || !finite(attack.range)) return false;
  targetRadius = finite(targetRadius) ? Math.max(0, targetRadius) : 0.36;
  const dx = target.x - attack.x;
  const dz = target.z - attack.z;
  if (attack.shape === 'lane') {
    const facing = attack.angle ?? 0;
    const along = dx * Math.sin(facing) + dz * Math.cos(facing);
    const across = dx * Math.cos(facing) - dz * Math.sin(facing);
    const width = Math.max(0, attack.width ?? 1);
    const nearAcross = clamp(across, -width / 2, width / 2);
    const nearAlong = clamp(along, 0, Math.max(0, attack.range));
    return Math.hypot(across - nearAcross, along - nearAlong) <= targetRadius;
  }
  const separation = Math.hypot(dx, dz);
  if (separation > attack.range + targetRadius) return false;
  if (separation < targetRadius || attack.arc >= Math.PI * 2 - 0.001) return true;
  const angle = Math.atan2(dx, dz) - attack.angle;
  const wrapped = Math.atan2(Math.sin(angle), Math.cos(angle));
  const margin = Math.asin(clamp(targetRadius / separation, 0, 1));
  return Math.abs(wrapped) <= attack.arc / 2 + margin;
}
