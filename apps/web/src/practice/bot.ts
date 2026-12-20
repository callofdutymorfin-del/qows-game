import { content } from '@qows/content';
import { standardWeapons, type Fire, type MatchState } from '@qows/contracts';
import { activeSeat, clamp, reduceTurn } from '@qows/sim';

export const difficulties = {
  cadet: { budget: 24, angle: 5, power: 8 },
  ranger: { budget: 96, angle: 2, power: 3 },
  surveyor: { budget: 240, angle: 1, power: 1 },
};
export type Difficulty = keyof typeof difficulties;
export interface BotState {
  rng: number;
  correction: number;
}
export interface Request {
  match: MatchState;
  difficulty: Difficulty;
  memory: BotState;
}
export interface Plan {
  move: number;
  fire: Fire;
  rng: number;
}

function cover(s: MatchState, actor: number) {
  const x = s.tanks[actor]!.x,
    dx = s.tanks[1 - actor]!.x - x;
  const end = x + clamp(dx, -100, 100);
  return -Math.min(...s.H.slice(Math.min(x, end), Math.max(x, end) + 1));
}

// Only the public position is used. Sample outcomes via the same legal reducer
// as the player. Ignore future wind and draw every choice from private bot RNG.
export function planTurn({ match, difficulty, memory }: Request): Plan {
  let rng = memory.rng;
  function random() {
    rng = (Math.imul(rng, 22695477) + 1) >>> 0;
    return rng / 4294967296;
  }
  const noise = (n: number) => Math.floor(random() * (2 * n + 1)) - n;
  const level = difficulties[difficulty];
  const seat = activeSeat(match),
    me = match.tanks[seat]!,
    enemy = match.tanks[1 - seat]!;
  const direction = enemy.x < me.x ? -1 : 1;
  const options = [{ move: 0, state: match }];
  if (difficulty !== 'cadet') {
    for (const dx of [-8, 8]) {
      try {
        options.push({ move: dx, state: reduceTurn(match, seat, { type: 'move', dx }).state });
      } catch {
        /* A blocked movement is not a candidate. */
      }
    }
  }
  const allowed =
    difficulty === 'cadet'
      ? (['core'] as const)
      : difficulty === 'ranger'
        ? enemy.armor
          ? (['core', 'trio', 'drill'] as const)
          : (['core', 'hop', 'bloom'] as const)
        : standardWeapons;
  const weapons = allowed.filter((id) => me.ammo[id] !== 0);
  const startCover = cover(match, seat);
  let bestScore = -Infinity,
    bestTie = 0;
  let best: Omit<Plan, 'rng'> = {
    move: 0,
    fire: { type: 'fire', direction, angle: 42, power: 80, weaponId: 'core' },
  };
  let bestState = match;
  for (let i = 0; i < level.budget; i++) {
    const refine = i >= level.budget * 0.7;
    const { move, state } = refine
      ? { move: best.move, state: bestState }
      : options[Math.floor(i / weapons.length) % options.length]!;
    const angle = refine
      ? clamp(best.fire.angle + noise(4), 5, 85)
      : [39, 28, 55, 18, 65, 46, 74, 34][i % 8]! + noise(3);
    const distance = Math.abs(enemy.x - state.tanks[seat]!.x);
    const speed = Math.sqrt(
      (distance * 330 * content.maps[state.mapId].gravityScale) / Math.sin((angle * Math.PI) / 90),
    );
    const power = clamp(
      refine
        ? best.fire.power + noise(5)
        : Math.round((speed - 120) / 5) +
            noise(5) +
            (difficulty === 'cadet' ? memory.correction : 0),
      10,
      100,
    );
    const fire: Fire = {
      type: 'fire',
      angle,
      power,
      direction,
      weaponId: refine ? best.fire.weaponId : weapons[i % weapons.length]!,
    };
    const result = reduceTurn(state, seat, fire);
    const after = result.state.tanks[seat]!,
      foe = result.state.tanks[1 - seat]!;
    const loss = me.hp + me.armor - after.hp - after.armor;
    const score =
      result.volley!.enemyLoss -
      1.4 * loss +
      (foe.hp === 0 ? 25 : 0) -
      (after.hp === 0 ? 30 : 0) +
      0.15 * clamp(cover(result.state, seat) - startCover, -40, 40) -
      (content.weapons[fire.weaponId].qty === 1 ? 3 : 0);
    const tie = random();
    if (score > bestScore || (score === bestScore && tie > bestTie)) {
      bestScore = score;
      bestTie = tie;
      best = { fire, move };
      bestState = state;
    }
  }
  const fire = {
    ...best.fire,
    angle: clamp(best.fire.angle + noise(level.angle), 5, 85),
    power: clamp(best.fire.power + noise(level.power), 10, 100),
  };
  reduceTurn(bestState, seat, fire);
  return { move: best.move, fire, rng };
}
