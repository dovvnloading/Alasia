/** Permanent save and loot identities. Never derive these from array order.
 * The numeric IDs preserve saves from the original Marlbank build.
 */
export const MARLBANK_ENCOUNTERS = Object.freeze([
  { id: 'marlbank-0', kind: 'bridleshell', x: -9.8, z: -10.3 },
  { id: 'marlbank-1', kind: 'bridleshell', x: -3.7, z: -13.7 },
  { id: 'marlbank-2', kind: 'drowned', x: 4.2, z: -12.1 },
  { id: 'marlbank-3', kind: 'drowned', x: 8.6, z: -18.8 },
  { id: 'marlbank-4', kind: 'drowned', x: -5.9, z: -22.7 },
  { id: 'marlbank-5', kind: 'warden', x: 0, z: -24.3 },
].map(Object.freeze));

export const encounterFor = id => MARLBANK_ENCOUNTERS.find(encounter => encounter.id === id);
