/** Player action timing is shared by input, animation, and combat resolution. */
export const STRIKES = Object.freeze([
  { duration: .52, stamina: 12, range: 2.12, arc: 2.05, impact: 16, drive: .52 },
  { duration: .58, stamina: 14, range: 2.22, arc: 2.3, impact: 20, drive: .58 },
  { duration: .68, stamina: 18, range: 2.35, arc: 1.8, impact: 30, drive: .72 },
]);
export const RELEASE = Object.freeze({ duration: .78, load: 40, range: 4.1, arc: Math.PI * 2, impact: 68 });
export const DODGE_DURATION = .38;

/** Use the same equipped strike for cost, hit geometry and impact resolution. */
export function equippedStrike(player, heavy = false, combo = player.combo) {
  const gear = player.gear ?? {};
  if (heavy) return { ...RELEASE, range: gear.releaseRange ?? RELEASE.range, impact: gear.releaseImpact ?? RELEASE.impact, arc: gear.releaseArc ?? RELEASE.arc };
  const base = STRIKES[combo];
  return { ...base,
    duration: base.duration * (gear.lightDurationScale ?? 1),
    stamina: base.stamina + (gear.lightCostDelta ?? 0) + (combo === 2 ? gear.finisherCostDelta ?? 0 : 0),
    impact: base.impact + (gear.lightImpactDelta ?? 0) + (combo === 2 ? gear.finisherImpactDelta ?? 0 : 0),
    ...(gear.armoredImpactScale === undefined ? {} : { armoredImpactScale: gear.armoredImpactScale, exposedImpactScale: gear.exposedImpactScale }),
  };
}

export function spendStamina(player, amount, delay = .38) {
  player.stamina = Math.max(0, player.stamina - amount);
  player.staminaDelay = Math.max(player.staminaDelay || 0, delay);
}

export function startStrike(player, now, heavy = false) {
  if (player.hp <= 0 || player.attackTime > 0 || player.dodgeTime > 0 || player.guardBroken > 0) return false;
  const combo = now - player.lastAttack > 1.14 ? 0 : (player.combo + 1) % 3;
  const step = equippedStrike(player, heavy, combo);
  if (heavy ? player.load < step.load : player.stamina < step.stamina) return false;
  if (heavy) player.load -= step.load;
  else spendStamina(player, step.stamina);
  player.heavy = heavy;
  player.combo = heavy ? player.combo : combo;
  player.attackDuration = step.duration;
  player.attackTime = step.duration;
  player.attackHit = false;
  player.bracing = false;
  player.counterAttack = (player.counter || 0) > 0;
  player.counter = 0;
  player.lastAttack = now;
  return true;
}

export function canDodge(player) {
  if (player.hp <= 0 || player.dodgeTime > 0 || player.guardBroken > 0 || player.stamina < (player.gear?.dodgeCost ?? 22)) return false;
  if (player.attackTime <= 0) return true;
  const progress = 1 - player.attackTime / player.attackDuration;
  return progress >= (player.heavy ? .64 : .36);
}

export function startDodge(player, direction) {
  if (!canDodge(player)) return false;
  const length = Math.hypot(direction.x, direction.z);
  player.dodgeX = length > .05 ? direction.x / length : Math.sin(player.facing);
  player.dodgeZ = length > .05 ? direction.z / length : Math.cos(player.facing);
  player.dodgeTime = DODGE_DURATION;
  player.invulnerable = player.gear?.dodgeProtection ?? .27;
  player.attackTime = 0;
  player.bracing = false;
  spendStamina(player, player.gear?.dodgeCost ?? 22, .5);
  return true;
}

export function recoverStamina(player, dt, sprinting = false) {
  player.staminaDelay = Math.max(0, (player.staminaDelay || 0) - dt);
  if (sprinting) { spendStamina(player, dt * (player.gear?.sprintCost ?? 9), .28); return; }
  if (player.attackTime > 0 || player.dodgeTime > 0 || player.guardBroken > 0 || player.staminaDelay > 0) return;
  player.stamina = Math.min(100, player.stamina + dt * (player.bracing ? (player.gear?.bracedRecovery ?? 4) : (player.gear?.restRecovery ?? 26)));
}

export function movementPace(player, sprinting = false) {
  const gear = player.gear ?? {};
  return player.guardBroken > 0 ? .7 : player.bracing ? (gear.bracePace ?? 1.65) :
    player.attackTime > 0 ? 1.4 : sprinting ? (gear.sprintPace ?? 5.6) : (gear.walkPace ?? 4.35);
}

export function strikeLoad(player, result) {
  const gear = player.gear ?? {};
  return result.armored ? (gear.armoredLoad ?? 5) : result.exposed ? (gear.exposedLoad ?? 14) : 10;
}

export function counterDuration(player) { return player.gear?.counterDuration ?? 1.4; }
export function counterMultiplier(player) { return player.counterAttack ? (player.gear?.counterPower ?? 1.25) : 1; }

/** Integrate advance over the swing phase; faster timing no longer shortens it. */
export function strikeDrive(player, dt) {
  if (player.heavy || player.attackTime <= 0 || player.attackDuration <= 0) return 0;
  const base = STRIKES[player.combo];
  const from = 1-player.attackTime/player.attackDuration;
  const to = from+dt/player.attackDuration;
  const fraction = Math.max(0,Math.min(.4,to)-Math.max(.16,from));
  return base.drive*base.duration*fraction/.24;
}

/** A fitted heel changes travel, not the commitment window or protection clock. */
export function dodgeTravelScale(player) { return player.gear?.dodgeTravelScale ?? 1; }
export function dodgePace(player, progress) {
  return (11.8-6.3*Math.max(0,Math.min(1,progress)))*dodgeTravelScale(player);
}
