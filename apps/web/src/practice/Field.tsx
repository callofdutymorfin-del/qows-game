import { useEffect, useRef, type PointerEvent } from 'react';
import { activeSeat, center } from '@qows/sim';
import type { Fire, MatchState, Tank } from '@qows/contracts';
import { content } from '@qows/content';
import { aimFromDrag, pointerWorld } from '../index.js';
import { drawScene, preview } from '../art/scene.js';
import { Icon } from '../art/icons.js';
import { ArtCanvas, useUI } from '../common.js';
import type { Standard } from '../locale.js';
import type { Playback } from './session.js';

function Status({ tank }: { tank: Tank }) {
  const { art, chassis, t, n, data } = useUI();
  const kit = content.chassis[tank.chassis];
  const right = tank.seat === 1;
  return (
    <div className={'status ' + (right ? 'east' : 'west')}>
      <div className="portrait">
        <ArtCanvas
          width={66}
          height={48}
          draw={(c) => {
            if (right) {
              c.translate(66, 0);
              c.scale(-1, 1);
            }
            preview(c, art, tank.chassis, { x: 31, y: 23 }, 1.06, 0);
          }}
        />
      </div>
      <div className="vitals">
        <strong>
          <i />
          {chassis(tank.chassis)}
          {right && data.opponent === 'bot' && <small>{t.bot}</small>}
        </strong>
        {(['hp', 'armor'] as const).map((key) => (
          <div className={'meter ' + key} key={key} aria-label={t[key] + ' ' + n(tank[key])}>
            <Icon name={key === 'hp' ? 'heart' : 'shield'} size={13} />
            <div>
              <i style={{ width: (100 * tank[key]) / kit[key] + '%' }} />
            </div>
            <b>{n(tank[key])}</b>
          </div>
        ))}
      </div>
    </div>
  );
}
function Hud({ match, flight }: { match: MatchState; flight: boolean }) {
  const { n, t, data } = useUI();
  const actor = activeSeat(match);
  const status = flight
    ? t.flight
    : match.result
      ? t.complete
      : data.opponent === 'local'
        ? t.player + ' ' + n(actor + 1)
        : actor === 0
          ? t.yourTurn
          : t.thinking;
  return (
    <div className="hud" dir="ltr">
      <Status tank={match.tanks[0]!} />
      <div className="centerHud" role="status">
        <div className="round">
          <bdi>
            {t.round} {n(match.round)}
          </bdi>
          <i />
          <bdi>{status}</bdi>
        </div>
        <div className="wind" aria-label={t.wind}>
          <Icon name="wind" size={18} />
          <span>{t.wind}</span>
          <b dir="ltr">
            {match.wind > 0 ? '+' : ''}
            {n(match.wind)}
          </b>
          <Icon name={match.wind < 0 ? 'back' : 'arrow'} size={22} />
        </div>
      </div>
      <Status tank={match.tanks[1]!} />
    </div>
  );
}
export function Field({
  play,
  ready,
  aim,
  help,
  drag,
  setDrag,
}: {
  drag: Fire | null;
  setDrag: (a: Fire | null) => void;
  play: Playback | null;
  ready: boolean;
  aim: (edit: (old: Fire) => Fire) => void;
  help: () => void;
}) {
  const { t, n, data, art, map, weapon } = useUI();
  const { match, settings } = data;
  const canvas = useRef<HTMLCanvasElement>(null);
  const actor = activeSeat(match),
    draft = data.aims[actor]!;

  const pointer = useRef<number | null>(null);
  const shown = play?.before ?? match;
  const shot = drag ?? draft;
  const pivot = center(match.H, match.tanks[actor]!);
  const prev = data.last[1 - actor];
  const last = play ? null : prev;
  useEffect(() => {
    pointer.current = null;
    setDrag(null);
  }, [match, ready, setDrag]);
  useEffect(() => {
    const el = canvas.current!,
      ctx = el.getContext('2d')!;
    let frame = 0;
    function draw(now: number) {
      ctx.setTransform(el.width / 1200, 0, 0, el.height / 600, 0, 0);
      drawScene(ctx, { match, aim: shot, play, settings, ready, art }, now, el.clientWidth < 630);
      if (play) frame = requestAnimationFrame(draw);
    }
    function resize() {
      const w = Math.min(1200, el.clientWidth);
      const width = 2 * Math.max(1, Math.round((w * Math.min(devicePixelRatio, 2)) / 2));
      if (el.width !== width) {
        el.width = width;
        el.height = width / 2;
      }
      cancelAnimationFrame(frame);
      draw(performance.now());
    }
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    resize();
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [match, shot, play, settings, art, ready]);

  function target(e: PointerEvent<HTMLCanvasElement>) {
    return pointerWorld({ x: e.clientX, y: e.clientY }, e.currentTarget.getBoundingClientRect());
  }
  function update(e: PointerEvent<HTMLCanvasElement>) {
    if (e.pointerId !== pointer.current) return;
    const p = target(e);
    if (p) setDrag({ ...draft, ...aimFromDrag(drag ?? draft, pivot, p) });
  }
  function cancel(e: PointerEvent<HTMLCanvasElement>) {
    if (pointer.current === e.pointerId) {
      pointer.current = null;
      setDrag(null);
    }
  }
  return (
    <div className="field">
      <Hud match={shown} flight={!!play?.volley} />
      <div className="land">
        <canvas
          ref={canvas}
          className="battle"
          width={1200}
          height={600}
          style={{ touchAction: ready ? 'none' : 'auto' }}
          aria-label={map(match.mapId)}
          aria-describedby="description"
          onPointerDown={(e) => {
            if (!ready || !e.isPrimary || e.button !== 0 || pointer.current !== null) return;
            const p = target(e);
            if (!p || p.y >= match.H[Math.round(p.x)]!) return;
            pointer.current = e.pointerId;
            e.currentTarget.setPointerCapture(e.pointerId);
            update(e);
          }}
          onPointerMove={update}
          onPointerCancel={cancel}
          onLostPointerCapture={cancel}
          onPointerUp={(e) => {
            if (e.pointerId !== pointer.current) return;
            const p = target(e);
            if (p || drag)
              aim(() => (p ? { ...draft, ...aimFromDrag(drag ?? draft, pivot, p) } : drag!));
            cancel(e);
          }}
        />
        {ready && (
          <span
            className="cue"
            style={{
              left: pivot.x / 12 + '%',
              top: 'calc(' + pivot.y / 6 + '% + 15px)',
              transform:
                'rotate(' + (shot.direction === 1 ? -shot.angle : 180 + shot.angle) + 'deg)',
            }}
          >
            <Icon name="arrow" size={18} />
          </span>
        )}
      </div>
      <div className="fieldInfo">
        <span className="mapName">
          <Icon name="pin" size={17} />
          {map(match.mapId)}
        </span>
        <div className="hint" role="status">
          {play ? null : last ? (
            <>
              <b>
                {last.armor + last.hp === 0 ? (
                  t.miss
                ) : (
                  <>
                    {' '}
                    {last.armor > 0 && (
                      <>
                        <Icon name="shield" size={15} />
                        <span className="sr">{t.armor}</span>−{n(last.armor)}
                      </>
                    )}{' '}
                    {last.hp > 0 && (
                      <>
                        <Icon name="heart" size={15} />
                        <span className="sr">{t.hp}</span>−{n(last.hp)}
                      </>
                    )}
                  </>
                )}
              </b>
              <span>
                {last.ground ? t.lower : t.last + ' · ' + n(last.angle) + '° / ' + n(last.power)}
              </span>
            </>
          ) : (
            <>
              <Icon name="mouse" size={17} />
              {t.hint}
            </>
          )}
        </div>
        <button className="bare" onClick={help} aria-label={t.help} title={t.help}>
          <Icon name="help" />
        </button>
      </div>
      <div className="sr" id="description">
        {match.tanks.map((a) => (
          <div key={a.seat}>
            {t.player} {n(a.seat + 1)} · {t.position} {n(a.x)}, {n(center(match.H, a).y)}
          </div>
        ))}
        {t.obstacle} {n(Math.min(...match.H.slice(match.tanks[0]!.x, match.tanks[1]!.x + 1)))}
        {ready && (
          <>
            {' '}
            · {t.aim} {n(shot.angle)}° / {n(shot.power)} · {weapon(draft.weaponId as Standard)}{' '}
            {shot.weaponId === 'core' ? '∞' : n(match.tanks[actor]!.ammo[shot.weaponId]!)}
          </>
        )}
      </div>
    </div>
  );
}
