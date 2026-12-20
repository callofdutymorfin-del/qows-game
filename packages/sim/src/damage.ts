import type { Weapon } from '@qows/content';
import type { Tank } from '@qows/contracts';

interface Modifiers {
  multiplier?: number;
  bonus?: number;
  flatReduction?: number;
}
export interface Hit {
  seat: number;
  incoming: number;
  absorbed: number;
  armorLoss: number;
  hpLoss: number;
}

// distance is measured from the hit circle, or zero for recorded direct contact.
// Debit the root budget by incoming even when shielded or overkilled.
export function calculateHit(
  weapon: Weapon,
  target: Tank,
  distance: number,
  spent: number,
  { multiplier = 1, bonus = 0, flatReduction = 0 }: Modifiers = {},
): Hit | null {
  if (target.hp === 0 || distance >= weapon.radius) return null;
  const raw = Math.round(weapon.damage * (1 - distance / weapon.radius) * multiplier) + bonus;
  const incoming = Math.min(Math.max(0, weapon.cap - spent), Math.max(0, raw - flatReduction));
  const absorbed = Math.min(target.shield, incoming);
  const left = incoming - absorbed;
  const bypass = Math.floor(left * weapon.penetration);
  const armorLoss = Math.min(target.armor, left - bypass);
  const hpLoss = Math.min(target.hp, left - armorLoss);
  return { seat: target.seat, incoming, absorbed, armorLoss, hpLoss };
}
