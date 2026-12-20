import { slopeDeg } from '@qows/content';
import { world, type Tank } from '@qows/contracts';

export interface Point {
  x: number;
  y: number;
}
export function center(H: readonly number[], tank: Pick<Tank, 'x'>): Point {
  return { x: tank.x, y: H[tank.x]! - world.pivotHeight };
}
export function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}
export function distanceToHull(impact: Point, target: Point) {
  return Math.max(0, Math.hypot(impact.x - target.x, impact.y - target.y) - world.radius);
}

export type BlockedBy = 'bounds' | 'spacing' | 'slope' | 'fuel';
export function walk(
  H: readonly number[],
  tanks: readonly Tank[],
  actor: Tank,
  dx: number,
  maxSlope: number,
) {
  if (!Number.isInteger(dx) || !dx || Math.abs(dx) > 10) throw new Error('invalid_move');
  const direction = Math.sign(dx);
  let x = actor.x;
  let blockedBy: BlockedBy | null = null;
  for (let i = 0; i < Math.abs(dx); i++) {
    const dest = x + direction;
    if (i >= actor.fuel) blockedBy = 'fuel';
    else if (dest < world.minX || dest > world.maxX) blockedBy = 'bounds';
    else if (
      tanks.some(
        (t) => t.hp > 0 && t.seat !== actor.seat && Math.abs(t.x - dest) < world.separation,
      )
    )
      blockedBy = 'spacing';
    else {
      const slope = Math.abs(slopeDeg(H, dest));
      if (slope > maxSlope && slope >= Math.abs(slopeDeg(H, x))) blockedBy = 'slope';
    }
    if (blockedBy) break;
    x = dest;
  }
  if (x === actor.x) throw new Error(blockedBy ?? 'blocked');
  const spent = Math.abs(x - actor.x);
  return { x, spent, blockedBy };
}

export type SurfaceEdit =
  | { kind: 'cut'; radius: number; depth: number }
  | { kind: 'raise'; radius: number; height: number }
  | { kind: 'blend'; radius: number; weight: number };
export interface HeightRun {
  x: number;
  before: number[];
  after: number[];
}

// Only the private working surface of one volley is mutable. Save the original
// center sample for blend even when that column occurs halfway through the run.
export function editSurface(H: number[], impact: Point, edit: SurfaceEdit): HeightRun | null {
  const { x, y } = impact;
  if (x < 0 || x > world.width || (edit.kind === 'cut' && edit.depth === 0)) return null;
  const midpoint = H[x]!;
  const start = Math.max(0, x - edit.radius),
    end = Math.min(world.width, x + edit.radius);
  const before = H.slice(start, end + 1);
  let dirty = false;
  for (let i = start; i <= end; i++) {
    const old = before[i - start]!;
    const q = (i - x) / edit.radius,
      k = Math.sqrt(Math.max(0, 1 - q * q));
    let value: number;
    switch (edit.kind) {
      case 'cut':
        value = Math.max(old, y + edit.depth * k);
        break;
      case 'raise':
        value = old - edit.height * k;
        break;
      case 'blend':
        value = old + edit.weight * k * (midpoint - old);
        break;
    }
    H[i] = clamp(Math.round(value), world.minH, world.maxH);
    if (H[i] !== old) dirty = true;
  }
  return dirty ? { x: start, before, after: H.slice(start, end + 1) } : null;
}
