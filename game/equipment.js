/** Authored Marlbank salvage. Equipment is separate from the three mission collars.
 * A recovered piece belongs to its source, not to a random roll or a repeat kill.
 * Biological parts are usable inserts; complete tools come from work stores and rigs.
 */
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
].map(item => Object.freeze({ ...item, modifiers: Object.freeze(item.modifiers) })));

export function equipmentDrops(source) {
  return EQUIPMENT.filter(item => item.source === source);
}

export function recoveredEquipment(progress) {
  return EQUIPMENT.filter(item => item.source === 'supply-cache'
    ? progress.collected.includes(item.source)
    : progress.enemiesDefeated.includes(item.source));
}

export function stockEquipment() {
  return Object.fromEntries(EQUIPMENT_SLOTS.map(slot => [slot.id, null]));
}

/** Old saves have no loadout; invalid, foreign or unowned selections revert to stock.
 * Ownership derives from the already-persisted recovery sources, including old saves.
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
