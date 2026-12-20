import { content, limits, type Behavior, type Weapon } from '@qows/content';
import { world, type Fire, type MatchState } from '@qows/contracts';
import { calculateHit, type Hit } from './damage.js';
import {
  effectiveWind,
  fieldFor,
  launch,
  rebound,
  stepFlight,
  type Contact,
  type Motion,
} from './flight.js';
import { center, distanceToHull, editSurface, type HeightRun, type Point } from './geometry.js';

export interface FlightPath {
  projectileId: number;
  firstTick: number;
  origin: Point;
  samples: Point[];
}
export interface Blast extends Point {
  tickIndex: number;
  projectileId: number;
  eventIndex: number;
  targetSeat: number | null;
  hits: Hit[];
  edits: HeightRun[];
}
export interface Volley {
  weaponId: Fire['weaponId'];
  ownerSeat: number;
  paths: FlightPath[];
  contacts: (Contact & { projectileId: number })[];
  blasts: Blast[];
  lastTickIndex: number;
  enemyLoss: number;
  spentBySeat: number[];
}

interface Projectile {
  path: FlightPath;
  body: Motion;
  wind: number;
  bounces: number;
  child: boolean;
}

// The original launch pivot and wind stay fixed for the entire volley.
function launchQueue(pivot: Point, shot: Fire, wind: number, w: Weapon, paths: FlightPath[]) {
  const queue: Projectile[] = [];
  function spawn(body: Motion, firstTick: number, acceleration: number, child: boolean) {
    if (paths.length >= limits.projectiles) throw new Error('projectile_limit');
    const path = { projectileId: paths.length, firstTick, origin: body.position, samples: [] };
    paths.push(path);
    queue.push({ path, body, wind: acceleration, bounces: 0, child });
  }
  if (w.behavior.kind === 'salvo') {
    for (const l of w.behavior.launches)
      spawn(launch(pivot, shot, w.speed * l.speed, l.offset), l.tick, wind, false);
  } else spawn(launch(pivot, shot, w.speed), 0, wind, false);
  return { queue, spawn };
}

function splitAtApex(
  p: Projectile,
  b: Extract<Behavior, { kind: 'apex' }>,
  tick: number,
  spawn: ReturnType<typeof launchQueue>['spawn'],
) {
  for (let i = 0; i < b.count; i++) {
    const offset = b.count === 1 ? 0 : -b.spread + (2 * b.spread * i) / (b.count - 1);
    const velocity = { x: b.drop ? 0 : p.body.velocity.x + offset, y: b.down };
    spawn({ position: p.body.position, velocity }, tick + 1, b.ignoreWind ? 0 : p.wind, true);
  }
}

function blastAt(contact: Contact, projectileId: number, x = contact.x, y = contact.y): Blast {
  return {
    tickIndex: contact.tickIndex,
    projectileId,
    eventIndex: 0,
    x: Math.round(x),
    y: Math.round(y),
    targetSeat: contact.targetSeat,
    hits: [],
    edits: [],
  };
}

function onContact(
  p: Projectile,
  contact: Contact,
  b: Behavior,
  H: number[],
  pending: Blast[],
): boolean {
  if (contact.kind === 'exit') return false;
  const id = p.path.projectileId;
  if (contact.kind === 'soil') {
    if (b.kind === 'bounce' && p.bounces < b.count) {
      const next = rebound(H, contact, p.body.velocity, b.retention);
      const { x, y } = next.position;
      if (x < 0 || x > world.width) return false;
      if (Math.hypot(next.velocity.x, next.velocity.y) >= 25 && y < H[Math.round(x)]!) {
        p.bounces++;
        p.body = next;
        return true;
      }
    }
    if (b.kind === 'burrow') {
      const v = p.body.velocity;
      const speed = Math.hypot(v.x, v.y);
      for (const depth of b.distances) {
        const x = contact.x + depth * (v.x / speed),
          y = contact.y + depth * (v.y / speed);
        if (x >= 0 && x <= world.width)
          pending.push({ ...blastAt(contact, id, x, y), eventIndex: pending.length });
      }
      return false;
    }
  }
  pending.push(blastAt(contact, id));
  return false;
}

function resolveImpacts(state: MatchState, events: Blast[], shot: Fire, w: Weapon, log: Volley) {
  if (log.blasts.length + events.length > limits.blasts) throw new Error('blast_limit');
  const owner = state.tanks[log.ownerSeat]!;
  // Flight and all distance checks in a tick see the same surface.
  for (const blast of events) {
    for (const t of state.tanks) {
      const d = t.seat === blast.targetSeat ? 0 : distanceToHull(blast, center(state.H, t));
      const hit = calculateHit(w, t, d, log.spentBySeat[t.seat]!);
      if (!hit) continue;
      log.spentBySeat[t.seat] = log.spentBySeat[t.seat]! + hit.incoming;
      t.shield -= hit.absorbed;
      t.armor -= hit.armorLoss;
      t.hp -= hit.hpLoss;
      if (!t.hp) t.eliminatedBy = 'damage';
      if (t.team !== owner.team) log.enemyLoss += hit.hpLoss + hit.armorLoss;
      blast.hits.push(hit);
    }
  }
  for (const blast of events) {
    const b = w.behavior;
    if (b.kind === 'raise') {
      for (const mound of b.mounds) {
        const point = { x: blast.x + shot.direction * mound.offset, y: blast.y };
        const run = editSurface(state.H, point, {
          kind: 'raise',
          radius: b.radius,
          height: mound.height,
        });
        if (run) blast.edits.push(run);
      }
    } else {
      const run = editSurface(state.H, blast, { kind: 'cut', radius: w.radius, depth: w.depth });
      if (run) blast.edits.push(run);
    }
    log.blasts.push(blast);
  }
}

// Called on the reducer's private copy, after checking standard inventory.
// Never remove committed projectiles when their owner dies.
export function resolveStandardVolley(state: MatchState, shot: Fire): Volley {
  const w = content.weapons[shot.weaponId],
    b = w.behavior;
  const field = fieldFor(state);
  const pivot = center(state.H, state.tanks[field.ownerSeat]!);
  const log: Volley = {
    ownerSeat: field.ownerSeat,
    weaponId: shot.weaponId,
    paths: [],
    contacts: [],
    blasts: [],
    enemyLoss: 0,
    spentBySeat: state.tanks.map(() => 0),
    lastTickIndex: 0,
  };
  const { queue, spawn } = launchQueue(pivot, shot, effectiveWind(state.wind, false), w, log.paths);

  for (let tick = 0; tick < limits.motionTicks && queue.length; tick++) {
    log.lastTickIndex = tick;
    const pending: Blast[] = [];
    // IDs increase in launch order. Children are enqueued after this tick's cohort.
    const cohort = queue.splice(0);
    for (const p of cohort) {
      const { firstTick, projectileId } = p.path;
      if (tick < firstTick) {
        queue.push(p);
        continue;
      }
      const oldVy = p.body.velocity.y;
      const { position, velocity, contact } = stepFlight(
        field,
        p.body,
        tick,
        p.wind,
        tick === firstTick && !p.child,
      );
      p.body = { position, velocity };
      p.path.samples.push(position);
      if (contact) {
        log.contacts.push({ ...contact, projectileId });
        if (onContact(p, contact, b, state.H, pending)) queue.push(p);
      } else if (!p.child && b.kind === 'apex' && oldVy < 0 && velocity.y >= 0) {
        splitAtApex(p, b, tick, spawn);
      } else queue.push(p);
    }
    if (pending.length) resolveImpacts(state, pending, shot, w, log);
  }
  return log;
}
