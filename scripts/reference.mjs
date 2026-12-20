import assert from 'node:assert/strict';
import { table, log } from 'node:console';
import { createReferenceDuel, loadMatch, reduceTurn, activeSeat } from '@qows/sim';

const outward = { type: 'fire', angle: 39, direction: 1, weaponId: 'core' };
const reply = { ...outward, direction: -1, power: 79 };
function summarize({ state, volley }) {
  const hit = volley.contacts[0];
  return {
    contact: hit.kind,
    tick: hit.tickIndex,
    x: hit.x,
    y: hit.y,
    damage: volley.enemyLoss,
    H1030: state.H[1030],
    H170: state.H[170],
  };
}
table(
  [
    [78, -16],
    [80, -16],
    [81, -16],
    [82, -16],
    [83, -16],
    [82, 0],
    [82, 16],
  ].map(([power, wind]) => {
    const initial = createReferenceDuel();
    return {
      power,
      wind,
      ...summarize(reduceTurn({ ...initial, wind }, 0, { ...outward, power })),
    };
  }),
);
const { state } = reduceTurn(createReferenceDuel(), 0, { ...outward, power: 82 });
const restored = loadMatch(JSON.parse(JSON.stringify(state)));
const final = reduceTurn(restored, activeSeat(restored), reply);
assert.deepEqual(final, reduceTurn(state, 1, reply));
log('Return after reload matches uninterrupted play');
table([summarize(final)]);
log({
  round: final.state.round,
  wind: final.state.wind,
  hp: final.state.tanks.map((t) => t.hp),
  armor: final.state.tanks.map((t) => t.armor),
});
