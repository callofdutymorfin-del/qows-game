import { content, initialTerrain, spawnColumns } from '@qows/content';
import {
  Action,
  CONTENT_VERSION,
  MatchOptions,
  MatchSnapshot,
  RULESET,
  SCHEMA_VERSION,
  Seat,
  standardWeapons,
  world,
  type MatchState,
  type Mode,
  type Outcome,
  type Tank,
} from '@qows/contracts';
import { walk } from './geometry.js';
import { resolveStandardVolley, type Volley } from './volley.js';

export function drawWind(state: number, limit: number) {
  const rngState = (Math.imul(1664525, state) + 1013904223) >>> 0;
  return { rngState, wind: Math.floor((rngState / 4294967296) * (2 * limit + 1)) - limit };
}
export function turnKey(s: MatchState) {
  return `${s.matchId}/${s.round}/${s.cursor}`;
}
export function activeSeat(s: MatchState) {
  return s.order[s.cursor]!;
}

function orderFor(mode: Mode, starter: number) {
  const base = mode === 'team' ? [0, 2, 1, 3] : mode === 'ffa' ? [0, 1, 2, 3] : [0, 1];
  const i = base.indexOf(starter);
  if (i < 0) throw new Error('invalid_starter');
  return base.slice(i).concat(base.slice(0, i));
}
function teamFor(mode: Mode, seat: number) {
  return mode === 'team' ? Math.floor(seat / 2) : seat;
}

export function createMatch(input: MatchOptions): MatchState {
  const { matchId, mode, mapId, chassis, starter, seed } = MatchOptions.parse(input);
  const H = initialTerrain(mapId);
  const columns = spawnColumns(H, mode);
  if (chassis.length !== columns.length) throw new Error('invalid_roster');
  const tanks = chassis.map((id, seat): Tank => {
    const { hp, armor, fuel } = content.chassis[id];
    const ammo = Object.fromEntries(standardWeapons.map((id) => [id, content.weapons[id].qty]));
    return {
      seat,
      team: teamFor(mode, seat),
      chassis: id,
      x: columns[seat]!,
      hp,
      armor,
      shield: 0,
      fuel,
      paidDistance: 0,
      ammo,
      eliminatedBy: null,
    };
  });
  return {
    schemaVersion: SCHEMA_VERSION,
    ruleset: RULESET,
    contentVersion: CONTENT_VERSION,
    matchId,
    mode,
    mapId,
    seed,
    rules: 'classic',
    arsenal: 'standard',
    revision: 0,
    round: 1,
    cursor: 0,
    order: orderFor(mode, starter),
    ...drawWind(seed, content.maps[mapId].windLimit),
    H,
    tanks,
    result: null,
  };
}

export function createReferenceDuel() {
  return createMatch({
    matchId: 'reference',
    mode: 'practice',
    mapId: 'kiln',
    seed: 4717,
    starter: 0,
    chassis: ['kavir', 'dezh'],
  });
}

// Validate serialized data at the storage boundary, without rebuilding the field.
export function loadMatch(input: unknown): MatchState {
  const s = MatchSnapshot.parse(input);
  const expected = orderFor(s.mode, s.order[0]!);
  if (
    s.tanks.length !== expected.length ||
    s.order.length !== expected.length ||
    s.order.some((seat, i) => seat !== expected[i]) ||
    s.cursor >= expected.length
  )
    throw new Error('invalid_order');
  if (Math.abs(s.wind) > content.maps[s.mapId].windLimit || (s.mode !== 'practice' && s.round > 14))
    throw new Error('invalid_round');
  for (const [index, t] of s.tanks.entries()) {
    const kit = content.chassis[t.chassis];
    if (
      t.seat !== index ||
      t.team !== teamFor(s.mode, index) ||
      t.hp > kit.hp ||
      t.armor > kit.armor ||
      (t.hp === 0) !== (t.eliminatedBy !== null) ||
      t.paidDistance + t.fuel !== kit.fuel
    )
      throw new Error('invalid_tank');
    if (
      t.hp > 0 &&
      s.tanks.some(
        (other) =>
          other.hp > 0 && other.seat !== index && Math.abs(t.x - other.x) < world.separation,
      )
    )
      throw new Error('tank_overlap');
    if (
      Object.keys(t.ammo).length !== standardWeapons.length ||
      standardWeapons.some((id) => {
        const qty = t.ammo[id];
        return (
          qty === undefined ||
          (id === 'core' ? qty !== -1 : qty < 0 || qty > content.weapons[id].qty)
        );
      })
    )
      throw new Error('invalid_ammo');
  }
  const atLimit = s.result?.reason === 'roundLimit';
  if (atLimit && (s.mode === 'practice' || s.round !== 14 || s.cursor !== s.order.length - 1))
    throw new Error('invalid_result');
  const expectedResult = outcome(s, atLimit);
  if (
    s.result?.reason !== expectedResult?.reason ||
    s.result?.winningTeam !== expectedResult?.winningTeam ||
    s.result?.drawingTeams.join() !== expectedResult?.drawingTeams.join()
  )
    throw new Error('invalid_result');
  if (!s.result && !s.tanks[activeSeat(s)]!.hp) throw new Error('invalid_actor');
  return s;
}

function outcome(s: MatchState, atLimit = false): Outcome | null {
  const teams = new Map<number, { hp: number; armor: number }>();
  for (const t of s.tanks) {
    if (!t.hp) continue;
    const total = teams.get(t.team) ?? { hp: 0, armor: 0 };
    total.hp += t.hp;
    total.armor += t.armor;
    teams.set(t.team, total);
  }
  if (teams.size > 1 && !atLimit) return null;
  const reason = teams.size > 1 ? 'roundLimit' : 'elimination';
  const ranked = [...teams.entries()].sort(([, a], [, b]) => b.hp - a.hp || b.armor - a.armor);
  const top = ranked[0]?.[1];
  const leaders = top
    ? ranked
        .filter(([, score]) => score.hp === top.hp && score.armor === top.armor)
        .map(([id]) => id)
    : [...new Set(s.tanks.map((t) => t.team))];
  return {
    reason,
    winningTeam: leaders.length === 1 ? leaders[0]! : null,
    drawingTeams: leaders.length === 1 ? [] : leaders,
  };
}

function advance(s: MatchState) {
  do {
    if (s.cursor === s.order.length - 1) {
      if (s.mode !== 'practice' && s.round === 14) {
        s.result = outcome(s, true);
        return;
      }
      s.cursor = 0;
      s.round++;
      Object.assign(s, drawWind(s.rngState, content.maps[s.mapId].windLimit));
    } else s.cursor++;
  } while (!s.tanks[activeSeat(s)]!.hp);
  const actor = s.tanks[activeSeat(s)]!;
  actor.shield = 0;
  actor.fuel = content.chassis[actor.chassis].fuel;
  actor.paidDistance = 0;
}

export interface Transition {
  state: MatchState;
  volley: Volley | null;
  movement: ReturnType<typeof walk> | null;
}

export function reduceTurn(previous: MatchState, seat: number, input: Action): Transition {
  const action = Action.parse(input);
  Seat.parse(seat);
  if (previous.result) throw new Error('match_finished');
  if (!previous.tanks[seat]?.hp) throw new Error('invalid_actor');
  const isActor = seat === activeSeat(previous);
  if (!isActor && action.type !== 'forfeit') throw new Error('not_your_turn');
  const state = {
    ...previous,
    revision: previous.revision + 1,
    H: previous.H.slice(),
    order: previous.order.slice(),
    tanks: previous.tanks.map((t) => ({ ...t, ammo: { ...t.ammo } })),
  };
  const actor = state.tanks[seat]!;
  const result: Transition = { state, volley: null, movement: null };
  switch (action.type) {
    case 'move': {
      const move = walk(
        state.H,
        state.tanks,
        actor,
        action.dx,
        content.chassis[actor.chassis].slope,
      );
      actor.x = move.x;
      actor.fuel -= move.spent;
      actor.paidDistance += move.spent;
      result.movement = move;
      return result;
    }
    case 'fire': {
      const id = action.weaponId;
      if (!standardWeapons.some((w) => w === id)) throw new Error('outside_arsenal');
      const qty = actor.ammo[id];
      if (qty === undefined || qty === 0) throw new Error('depleted_ammo');
      if (qty > 0) actor.ammo[id] = qty - 1;
      result.volley = resolveStandardVolley(state, action);
      break;
    }
    case 'skill':
      throw new Error('classic_rules');
    case 'forfeit':
      actor.hp = 0;
      actor.eliminatedBy = 'forfeit';
      break;
    case 'pass':
      break;
  }
  state.result = outcome(state);
  if (!state.result && isActor) advance(state);
  return result;
}
