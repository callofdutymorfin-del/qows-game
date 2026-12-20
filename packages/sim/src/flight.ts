import { content } from '@qows/content';
import { Fire, world, type Aim, type MatchState, type Tank } from '@qows/contracts';
import { center, clamp, type Point } from './geometry.js';

export const dt = 1 / 60;
export interface Motion {
  position: Point;
  velocity: Point;
}
export interface Contact extends Point {
  kind: 'direct' | 'soil' | 'exit';
  targetSeat: number | null;
  tickIndex: number;
}
export interface Field {
  H: readonly number[];
  tanks: readonly Tank[];
  ownerSeat: number;
  gravityScale: number;
}

export function launch(pivot: Point, aim: Aim, speedMultiplier = 1, offset = 0): Motion {
  const a = (clamp(aim.angle + offset, 1, 89) * Math.PI) / 180;
  const ux = aim.direction * Math.cos(a),
    uy = -Math.sin(a),
    speed = (120 + 5 * aim.power) * speedMultiplier;
  return {
    position: { x: pivot.x + world.muzzle * ux, y: pivot.y + world.muzzle * uy },
    velocity: { x: speed * ux, y: speed * uy },
  };
}

export function effectiveWind(wind: number, inverted = false, ballast = false) {
  return ballast || wind === 0 ? 0 : inverted ? -wind : wind;
}

function detect(field: Field, p: Point, tickIndex: number, muzzle = false): Contact | null {
  const { x, y } = p;
  const column = Math.round(x);
  const point = { tickIndex, x: column, y: Math.round(y) };
  if (x < 0 || x > world.width) return { ...point, kind: 'exit', targetSeat: null };
  // Seats are kept in ascending order in state. Only the terrain is tested
  // at the initial muzzle. Subsequent samples test hulls before the terrain.
  if (!muzzle) {
    for (const tank of field.tanks) {
      if (!tank.hp || (tank.seat === field.ownerSeat && tickIndex < 4)) continue;
      const dx = x - tank.x;
      if (Math.abs(dx) > world.radius) continue;
      const dy = y - center(field.H, tank).y;
      if (dx * dx + dy * dy <= world.radius * world.radius)
        return { ...point, kind: 'direct', targetSeat: tank.seat };
    }
  }
  return y >= field.H[column]! ? { ...point, kind: 'soil', targetSeat: null } : null;
}

export function stepFlight(
  field: Field,
  body: Motion,
  tickIndex: number,
  wind: number,
  atMuzzle = false,
) {
  const from = body.position;
  if (atMuzzle) {
    const contact = detect(field, from, tickIndex, true);
    if (contact) return { ...body, contact };
  }
  const velocity = {
    x: body.velocity.x + wind * dt,
    y: body.velocity.y + 330 * field.gravityScale * dt,
  };
  const to = { x: from.x + velocity.x * dt, y: from.y + velocity.y * dt };
  const dx = to.x - from.x,
    dy = to.y - from.y;
  const parts = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 2));
  for (let i = 1; i <= parts; i++) {
    const position =
      i === parts ? to : { x: from.x + dx * (i / parts), y: from.y + dy * (i / parts) };
    const contact = detect(field, position, tickIndex);
    if (contact) return { position, velocity, contact };
  }
  return { position: to, velocity, contact: null };
}

export function rebound(H: readonly number[], hit: Point, v: Point, retention: number): Motion {
  const x = Math.round(hit.x);
  const slope = (H[Math.min(world.width, x + 3)]! - H[Math.max(0, x - 3)]!) / 6;
  const length = Math.hypot(slope, -1);
  const nx = slope / length,
    ny = -1 / length,
    dot = v.x * nx + v.y * ny;
  return {
    position: { x: hit.x + 3 * nx, y: hit.y + 3 * ny },
    velocity: { x: retention * (v.x - 2 * dot * nx), y: retention * (v.y - 2 * dot * ny) },
  };
}

export function fieldFor(state: MatchState): Field {
  return {
    H: state.H,
    tanks: state.tanks,
    ownerSeat: state.order[state.cursor]!,
    gravityScale: content.maps[state.mapId].gravityScale,
  };
}

export function guideDots(state: MatchState, input: Fire, ballast = false) {
  const shot = Fire.parse(input);
  const field = fieldFor(state);
  const w = content.weapons[shot.weaponId];
  const wind = effectiveWind(state.wind, w.behavior.kind === 'invert', ballast);
  const pivot = center(state.H, state.tanks[field.ownerSeat]!);
  let body = launch(pivot, shot, w.speed);
  const dots: Point[] = [];
  for (let tick = 0; tick <= 11; tick++) {
    const next = stepFlight(field, body, tick, wind, tick === 0);
    if (next.contact) break;
    if (tick % 3 === 2) dots.push(next.position);
    body = next;
  }
  return dots;
}
