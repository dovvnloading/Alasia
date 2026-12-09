/** Authored Marlbank salvage. Equipment is separate from the three mission collars.
 * A recovered piece belongs to its source, not to a random roll or a repeat kill.
 * Biological parts are usable inserts; complete tools come from work stores and rigs.
 */
import { encounterFor } from './encounters.js';

export const SALVAGE_REACH = 2.1;
export const EQUIPMENT_SLOTS = Object.freeze([
  { id: 'hammer', label: 'Hammer fitting', stock: 'Standard socket', icon: 'hammer' },
  { id: 'harness', label: 'Harness', stock: 'Standard harness', icon: 'brace' },
  { id: 'footwear', label: 'Footwear', stock: 'Standard work boots', icon: 'dodge' },
].map(Object.freeze));

export const EQUIPMENT = Object.freeze([
  {
    id: 'shell-heel', slot: 'footwear', name: 'Bridleshell heel plate', source: 'marlbank-0',
    provenance: 'Gauge Steps · first bridleshell',
    description: 'A sprung plate from the rear joint, slipped under the heel binding.',
    benefit: 'Dodge costs 18 stamina instead of 22.',
    tradeoff: 'Running costs 11 stamina per second instead of 9.',
    modifiers: { dodgeCost: 18, sprintCost: 11 },
  },
  {
    id: 'shell-pad', slot: 'harness', name: 'Bridleshell joint pad', source: 'marlbank-1',
    provenance: 'Gauge Steps · second bridleshell',
    description: 'A flexible joint plate tucked beneath the shoulder strap to soften a held impact.',
    benefit: 'Ordinary braces cost 3 less stamina.',
    tradeoff: 'Ordinary braces store 14 load instead of 18.',
    modifiers: { guardCostDelta: -3, guardLoad: 14 },
  },
  {
    id: 'long-strop', slot: 'harness', name: 'Long return strop', source: 'marlbank-2',
    provenance: 'Gauge Steps · recovered load harness',
    description: 'A longer stitched loop gives the wearer a little more time to catch a moving weight.',
    benefit: 'True-brace timing expands from 0.18 to 0.24 seconds.',
    tradeoff: 'True braces store 26 load instead of 34.',
    modifiers: { braceWindow: .24, trueLoad: 26 },
  },
  {
    id: 'return-stop', slot: 'hammer', name: 'Reedward return stop', source: 'marlbank-3',
    provenance: 'Reedward approach · recovered load harness',
    description: 'A broad iron stop spreads the hammer’s return into the surrounding ground.',
    benefit: 'Release radius increases from 4.1 to 4.75.',
    tradeoff: 'Release impact falls from 68 to 54 (less balance damage).',
    modifiers: { releaseRange: 4.75, releaseImpact: 54 },
  },
  {
    id: 'draw-pin', slot: 'hammer', name: 'South Cut draw pin', source: 'marlbank-4',
    provenance: 'South Cut · recovered load harness',
    description: 'A thick pin that holds through the final stroke, but takes more effort to draw back.',
    benefit: 'Third hammer strike gains 10 impact (balance damage).',
    tradeoff: 'Third strike costs 22 stamina instead of 18.',
    modifiers: { finisherImpactDelta: 10, finisherCostDelta: 4 },
  },
  {
    id: 'keeper-yoke', slot: 'harness', name: 'Keeper’s return yoke', source: 'marlbank-5',
    provenance: 'South Cut · keeper',
    description: 'The keeper’s sound return yoke, freed from the failed apparatus. Its stop has almost no play.',
    benefit: 'True braces store 46 load instead of 34.',
    tradeoff: 'True-brace timing narrows from 0.18 to 0.14 seconds.',
    modifiers: { braceWindow: .14, trueLoad: 46 },
  },
  {
    id: 'short-socket', slot: 'hammer', name: 'Short work socket', source: 'supply-cache',
    provenance: 'Reedward · Marlbank work stores',
    description: 'A spare lightweight socket used for repetitive work above the waterline.',
    benefit: 'Each light strike costs 2 less stamina.',
    tradeoff: 'Each light strike loses 4 impact (balance damage).',
    modifiers: { lightCostDelta: -2, lightImpactDelta: -4 },
  },
  {
    id: 'split-sole', slot: 'footwear', name: 'Split-sole binding', source: 'supply-cache',
    provenance: 'Reedward · Marlbank work stores',
    description: 'A spare binding for crossing long stretches of wet stone without wasting a step.',
    benefit: 'Running costs 6 stamina per second instead of 9.',
    tradeoff: 'Dodge costs 25 stamina instead of 22.',
    modifiers: { sprintCost: 6, dodgeCost: 25 },
  },
  {
    id: 'rear-joint-shim', slot: 'hammer', name: 'Rear-joint shim', source: 'marlbank-0',
    provenance: 'Gauge Steps · first bridleshell',
    description: 'A resilient strip cut from the shell’s joint, fitted against the hammer’s return stop. It gives when a blow meets a hard face.',
    benefit: 'Light strikes against exposed targets store 19 load instead of 14.',
    tradeoff: 'Light strikes deflected by armor store only 2 load instead of 5.',
    modifiers: { exposedLoad: 19, armoredLoad: 2 },
  },
  {
    id: 'ribbed-toe', slot: 'footwear', name: 'Ribbed toe plate', source: 'marlbank-1',
    provenance: 'Gauge Steps · second bridleshell',
    description: 'The ridges of a foreplate bite into wet stone when the wearer leans forward to catch a weight.',
    benefit: 'Move while bracing at 2.1 units/s instead of 1.65.',
    tradeoff: 'Normal walking pace falls to 4.05 units/s from 4.35.',
    modifiers: { bracePace: 2.1, walkPace: 4.05 },
  },
  {
    id: 'offset-pin', slot: 'hammer', name: 'Offset keeper pin', source: 'marlbank-2',
    provenance: 'Gauge Steps · recovered load harness',
    description: 'An offset pivot brings the hammer back sooner, though the shorter stroke carries less weight.',
    benefit: 'Light strikes complete 10% sooner.',
    tradeoff: 'Light strikes lose 5 impact (balance damage).',
    modifiers: { lightDurationScale: .9, lightImpactDelta: -5 },
  },
  {
    id: 'shoulder-catch', slot: 'harness', name: 'Reedward shoulder catch', source: 'marlbank-3',
    provenance: 'Reedward approach · recovered load harness',
    description: 'A stepped catch keeps the returning weight off the wrist. The extra play softens the answer.',
    benefit: 'A true-brace counter stays available for 2.1 seconds instead of 1.4.',
    tradeoff: 'Counter damage bonus falls from 25% to 15%.',
    modifiers: { counterDuration: 2.1, counterPower: 1.15 },
  },
  {
    id: 'double-lashed', slot: 'footwear', name: 'Double-lashed boots', source: 'marlbank-4',
    provenance: 'South Cut · recovered load harness',
    description: 'Two crossed straps hold the ankle through a desperate change of direction.',
    benefit: 'Dodge protection lasts 0.32 seconds instead of 0.27.',
    tradeoff: 'Dodge costs 26 stamina instead of 22.',
    modifiers: { dodgeProtection: .32, dodgeCost: 26 },
  },
  {
    id: 'transfer-collar', slot: 'hammer', name: 'Keeper’s transfer collar', source: 'marlbank-5',
    provenance: 'South Cut · keeper',
    description: 'The inner collar of the apparatus, stamped for a narrow bearing. Its polished contact face sends the return down rather than out.',
    benefit: 'Release impact increases from 68 to 84.',
    tradeoff: 'Release radius falls from 4.1 to 3.4.',
    modifiers: { releaseImpact: 84, releaseRange: 3.4 },
  },
  {
    id: 'bench-pad', slot: 'harness', name: 'Bench-lashed shoulder pad', source: 'supply-cache',
    provenance: 'Reedward · Marlbank work stores',
    description: 'A thick spare rest pad, tied under the harness to carry the strain while standing braced.',
    benefit: 'Stamina recovery while bracing doubles from 4 to 8 per second.',
    tradeoff: 'Unbraced recovery falls from 26 to 22 per second.',
    modifiers: { bracedRecovery: 8, restRecovery: 22 },
  },
  {
    id: 'tow-strap', slot: 'footwear', name: 'Low Quay tow strap', source: 'supply-cache',
    provenance: 'Reedward · Marlbank work stores',
    description: 'A short length of the ferry crew’s tow binding braces the heel against a fast stride.',
    benefit: 'Running pace increases from 5.6 to 6.2 units/s.',
    tradeoff: 'Running costs 12 stamina per second instead of 9.',
    modifiers: { sprintPace: 6.2, sprintCost: 12 },
  },
  {
    id: 'heron-foot', slot: 'hammer', name: 'Heron-foot return shoe', source: 'supply-cache',
    provenance: 'Reedward · Marlbank work stores',
    description: 'A sand-cast bronze shoe with three spreading toes. The center channel is burnished; the outer pair carry a pale crust of salt. A shallow arrow cut in the heel tells the fitter which way to seat it.',
    history: 'The old ferry’s figurehead lost its neck at the stone steps. Its surviving wooden foot supplied the pattern for this spare shoe. The work crew kept the casting for sending a return away from the loading board, into the open drain.',
    material: 'Cast bronze · iron fastening pin',
    mark: 'Three toes and a punched direction arrow',
    illustration: 'heron-foot.svg',
    benefit: 'Release reaches farther in a forward fan of 120° (5.4 m). The fan is aimed as the swing begins.',
    tradeoff: 'It no longer strikes all around the Shorer; enemies behind you are outside the return.',
    modifiers: { releaseRange: 5.4, releaseArc: Math.PI * 2 / 3 },
  },
  {
    id: 'third-course', slot: 'hammer', name: 'Third-course witness pin', source: 'marlbank-2',
    provenance: 'Gauge Steps · recovered load harness',
    description: 'A flattened iron pin, reworked from a survey-gauge fastener. Three fine cuts cross its pale polished face; the lowest cut is set apart from the other two. The battered end has been peened twice to keep it seated.',
    history: 'A shorehand used the cuts to check the seating of a bearing against a mason’s line. After the stair settled, the old measure was no use. The pin was dressed to bear against a hammer socket instead. The three cuts were left as they were.',
    material: 'Cold-worked iron · chalk in the witness cuts',
    mark: 'Two close cuts; one displaced below',
    illustration: 'third-course.svg',
    benefit: 'Light strikes deflected by armor deal 80% more balance damage when balance is vulnerable.',
    tradeoff: 'Light strikes on exposed targets deal 25% less balance damage. Vitality damage is unchanged.',
    modifiers: { armoredImpactScale: 1.8, exposedImpactScale: .75 },
  },
  {
    id: 'red-loop', slot: 'harness', name: 'Red-loop catch', source: 'marlbank-3',
    provenance: 'Reedward approach · recovered load harness',
    description: 'A low bronze catch folded over a dark, twice-stitched leather strap. A little red wool loop is threaded through its release eye. One brass rivet is new; the rest have worn flat with years of work.',
    history: 'In the harvest bunkroom, the bedding for one household is tied with red wool so the crew can tell it from the rest. Somebody took a broken length of that tie and knotted it to this catch. It is a repair mark, not a ward. The loop can be found with cold fingers in the dark.',
    material: 'Bronze · oiled leather · red wool',
    mark: 'Red repair loop and a single bright rivet',
    illustration: 'red-loop.svg',
    benefit: 'A true brace interrupts the attacker for an additional 0.30 seconds.',
    tradeoff: 'True braces cost 8 stamina instead of 4. Ordinary braces and load gain are unchanged.',
    modifiers: { trueBraceCost: 8, braceStaggerBonus: .3 },
  },
  {
    id: 'hatch-heels', slot: 'footwear', name: 'Hatch-runner’s heel irons', source: 'marlbank-4',
    provenance: 'South Cut · recovered load harness',
    description: 'Two shallow iron crescents with forward-curved lips, fitted under the boot heels and drawn tight with waxed cord. Salt has whitened the stitching; the outer edge of the left iron is rubbed bright.',
    history: 'The hatch crew had to step off the long loading board before a quilt bundle reached the lip. A local fitter shaped these heel irons to roll the foot through a long step without catching a seam between the planks. The curve helps a worker get clear; it does not make a badly timed crossing safe.',
    material: 'Spring iron · waxed cord · worn leather',
    mark: 'Matched heel crescents, left lip polished',
    illustration: 'hatch-heels.svg',
    benefit: 'Dodge carries the Shorer 20% farther on clear ground, without changing its duration or cost.',
    tradeoff: 'Dodge protection lasts 0.22 seconds instead of 0.27. The longer step must be committed earlier.',
    modifiers: { dodgeTravelScale: 1.2, dodgeProtection: .22 },
  },
].map(item => Object.freeze({ ...item, modifiers: Object.freeze(item.modifiers) })));

export function equipmentDrops(source) {
  return EQUIPMENT.filter(item => item.source === source);
}

export function recoveredEquipment(progress) {
  return EQUIPMENT.filter(item => item.source === 'supply-cache'
    ? progress.collected.includes(item.source)
    : progress.enemiesDefeated.includes(item.source) && !progress.equipmentGround?.[item.source]);
}

const validPoint = point => Number.isFinite(point?.x) && Number.isFinite(point?.z) &&
  point.x >= -27 && point.x <= 27 && point.z >= -39 && point.z <= 29;
const copyPoint = point => ({x:point.x,z:point.z});

/** Missing entries are collected (including legacy saves). An explicitly present
 * but damaged bundle stays pending at its encounter's home, not free loot.
 * The world additionally repairs coordinates that collide with scenery.
 */
export function validatedEquipmentGround(progress, raw) {
  const result = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return result;
  for (const source of progress.enemiesDefeated) {
    const encounter = encounterFor(source);
    if (!encounter || !equipmentDrops(source).length || !Object.hasOwn(raw,source)) continue;
    result[source] = copyPoint(validPoint(raw[source]) ? raw[source] : encounter);
  }
  return result;
}

/** Called by recordDefeat's one-time transition. A known encounter always
 * leaves a bundle; a caller without a world position uses its authored home.
 */
export function leaveEquipmentDrop(progress, source, position) {
  const encounter = encounterFor(source);
  if (!encounter || !progress.enemiesDefeated.includes(source) || !equipmentDrops(source).length) return false;
  progress.equipmentGround[source] = copyPoint(validPoint(position) ? position : encounter);
  return true;
}

export function pendingEquipment(progress) {
  return Object.entries(progress.equipmentGround ?? {}).map(([source, point]) => ({ source, ...point }));
}

/** Validate the actual proximity in the rule layer, not just the prompt. */
export function canReachEquipment(point, position, clearPath = () => true) {
  return Number.isFinite(point?.x) && Number.isFinite(point?.z) &&
    Number.isFinite(position?.x) && Number.isFinite(position?.z) &&
    Math.hypot(position.x-point.x, position.z-point.z) <= SALVAGE_REACH && clearPath(position,point);
}

export function collectEquipmentDrop(progress, source, position, clearPath) {
  const point = progress.equipmentGround?.[source];
  if (!progress.enemiesDefeated.includes(source) || !canReachEquipment(point,position,clearPath)) return false;
  delete progress.equipmentGround[source];
  return true;
}

export function stockEquipment() {
  return Object.fromEntries(EQUIPMENT_SLOTS.map(slot => [slot.id, null]));
}

/** Old saves have no loadout; invalid, foreign or unowned selections revert to stock.
 * Ownership derives from recovered sources, excluding bundles still on the shore.
 */
export function validatedEquipment(progress, raw) {
  const owned = recoveredEquipment(progress);
  const result = stockEquipment();
  for (const slot of EQUIPMENT_SLOTS) {
    if (owned.some(item => item.slot === slot.id && item.id === raw?.[slot.id])) {
      result[slot.id] = raw[slot.id];
    }
  }
  return result;
}

export function equipItem(progress, slot, id) {
  if (!EQUIPMENT_SLOTS.some(entry => entry.id === slot)) return false;
  if (id !== null && !recoveredEquipment(progress).some(item => item.slot === slot && item.id === id)) return false;
  if (progress.equipment[slot] === id) return false;
  progress.equipment[slot] = id;
  return true;
}

/** Only one part per slot can contribute; stock has no modifiers. */
export function equipmentProfile(progress) {
  const selected = validatedEquipment(progress, progress.equipment);
  return Object.assign({}, ...EQUIPMENT.filter(item => selected[item.slot] === item.id).map(item => item.modifiers));
}

/** A pursuer remains dangerous even beyond its initial aggro radius. */
export function canRefitEquipment(player, enemies) {
  if (player.hp <= 0 || player.attackTime > 0 || player.dodgeTime > 0 ||
      player.guardBroken > 0 || player.counter > 0) return false;
  return !enemies.some(enemy => {
    if (enemy.hp <= 0) return false;
    const distance = Math.hypot(enemy.x-player.x,enemy.z-player.z);
    return distance < 6.5 ||
      (distance < 12 && ['chase','windup','attack','recover','stagger'].includes(enemy.state));
  });
}
