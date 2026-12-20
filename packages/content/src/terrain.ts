import { world, type Mode } from '@qows/contracts';

export function interpolate(anchors: readonly number[]): number[] {
  if (anchors.length !== 13) throw new Error('expected_13_anchors');
  return Array.from({ length: world.width + 1 }, (_, x) => {
    const i = Math.min(11, Math.floor(x / 100));
    const t = (x - 100 * i) / 100;
    return Math.round(
      anchors[i]! + ((anchors[i + 1]! - anchors[i]!) * (1 - Math.cos(Math.PI * t))) / 2,
    );
  });
}

export function slopeDeg(H: readonly number[], x: number): number {
  return (Math.atan((H[x + 8]! - H[x - 8]!) / 16) * 180) / Math.PI;
}

export function spawnColumns(H: readonly number[], mode: Mode): number[] {
  if (mode !== 'team' && mode !== 'ffa') return [170, 1030];
  const start = mode === 'team' ? 220 : 420;
  for (let x = start; x >= start - 20; x--) {
    const mirror = world.width - x;
    if (Math.abs(slopeDeg(H, x)) <= 26 && Math.abs(slopeDeg(H, mirror)) <= 26) {
      return mode === 'team' ? [100, x, 1100, mirror] : [100, x, mirror, 1100];
    }
  }
  throw new Error('no_safe_inner_spawn');
}
