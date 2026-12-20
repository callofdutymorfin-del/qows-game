import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import type { Fire } from '@qows/contracts';
import { clamp } from '@qows/sim';
import { content } from '@qows/content';
import { Modal, useUI } from '../common.js';
import { Icon } from '../art/icons.js';
import { Arsenal, ControlsHelp, Shell } from '../panels.js';
import type { Standard } from '../locale.js';
import { Field } from './Field.js';
import { useTurn } from './use-turn.js';

export function Practice({ paused }: { paused: boolean }) {
  const { data, t, n, weapon, chassis, store, setup, start, go } = useUI();
  const [panel, show] = useState<'help' | 'arsenal' | null>(null);
  const { match, aims } = data;
  const turn = useTurn(!!panel || paused);
  const { ready, actor, aim, act, play, busy } = turn;
  const draft = aims[actor]!;
  const [drag, setDrag] = useState<Fire | null>(null);
  const tank = match.tanks[actor]!;
  const can = ready && !paused && !panel && !drag;
  const fire = () => act(draft);
  const id = draft.weaponId as Standard;
  const flip = () => aim((a) => ({ ...a, direction: a.direction === 1 ? -1 : 1 }));
  const hold = useRef<number | null>(null);
  const heldKey = useRef('');
  const current = useRef({ act, can, aim, flip, fire });
  current.current = { act, can, aim, flip, fire };
  function stop() {
    if (hold.current !== null) clearInterval(hold.current);
    hold.current = null;
    heldKey.current = '';
  }
  function move(dx: number, key: string) {
    if (!current.current.can || hold.current !== null) return;
    heldKey.current = key;
    const step = () => {
      if (current.current.can) current.current.act({ type: 'move', dx });
    };
    step();
    hold.current = window.setInterval(step, 235);
  }
  useEffect(() => {
    let keyboardFocus = false;
    const pointerFocus = () => {
      keyboardFocus = false;
    };
    function keydown(e: KeyboardEvent) {
      if (e.code === 'Tab') keyboardFocus = true;
      if (e.ctrlKey || e.altKey || e.metaKey || document.querySelector('dialog[open]')) return;
      const el = e.target as HTMLElement;
      if (el.matches('input:not([type=range]), textarea, select, [contenteditable=true]')) return;
      const u = current.current;
      const code = e.code;
      if (code === 'Space' && el.matches('button') && keyboardFocus) return;
      if (
        ![
          'KeyA',
          'KeyD',
          'ArrowUp',
          'ArrowDown',
          'ArrowLeft',
          'ArrowRight',
          'KeyF',
          'KeyW',
          'Space',
        ].includes(code)
      )
        return;
      e.preventDefault();
      if (!u.can) return;
      if (code.startsWith('Arrow')) {
        const increase = code === 'ArrowUp' || code === 'ArrowRight' ? 1 : -1;
        u.aim((a) =>
          code === 'ArrowUp' || code === 'ArrowDown'
            ? { ...a, angle: clamp(a.angle + increase, 5, 85) }
            : { ...a, power: clamp(a.power + increase, 10, 100) },
        );
      } else if (!e.repeat) {
        if (code === 'KeyA' || code === 'KeyD') move(code === 'KeyA' ? -10 : 10, code);
        if (code === 'KeyF') u.flip();
        if (code === 'KeyW') show('arsenal');
        if (code === 'Space') u.fire();
      }
    }
    function keyup(e: KeyboardEvent) {
      if (e.code === heldKey.current) stop();
    }
    window.addEventListener('pointerdown', pointerFocus);
    window.addEventListener('keydown', keydown);
    window.addEventListener('keyup', keyup);
    window.addEventListener('blur', stop);
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
    document.addEventListener('visibilitychange', stop);
    return () => {
      stop();
      window.removeEventListener('pointerdown', pointerFocus);
      window.removeEventListener('keydown', keydown);
      window.removeEventListener('keyup', keyup);
      window.removeEventListener('blur', stop);
      window.removeEventListener('pointerup', stop);
      window.removeEventListener('pointercancel', stop);
      document.removeEventListener('visibilitychange', stop);
    };
  }, []);
  useEffect(() => {
    if (paused || panel || turn.error || play?.volley || match.result || !tank.fuel) stop();
  }, [paused, panel, turn.error, play, match.result, tank.fuel]);
  const close = () => show(null);
  const covered = !busy && !play && !paused;
  const hidden = !!data.handover || !!data.pending;
  const disabled = !ready || !!drag;
  const display = play?.shot ?? drag ?? draft;
  function arrows(direction: -1 | 1) {
    const label = direction === 1 ? t.right : t.left;
    return (
      <button
        aria-label={label}
        title={label}
        disabled={!tank.fuel || hidden || !!play?.volley || !!match.result}
        onPointerDown={(e: PointerEvent<HTMLButtonElement>) => {
          if (!e.isPrimary || e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          move(10 * direction, 'pointer');
        }}
        onLostPointerCapture={stop}
        onClick={(e) => {
          if (e.detail === 0) act({ type: 'move', dx: 10 * direction });
        }}
      >
        <Icon name={direction === 1 ? 'right' : 'left'} size={22} />
      </button>
    );
  }
  return (
    <main className="practice">
      <Field
        drag={drag}
        setDrag={setDrag}
        ready={ready}
        aim={aim}
        play={play}
        help={() => show('help')}
      />
      <div className="console">
        <div className="drive">
          <div className="caption">
            <span>{t.move}</span>
            <b title={t.fuel}>
              <Icon name="fuel" size={14} />
              {n(tank.fuel)}
            </b>
          </div>
          <div className="pair" dir="ltr">
            {arrows(-1)}
            {arrows(1)}
          </div>
        </div>
        <div className="face">
          <div className="caption">{t.facing}</div>
          <button disabled={disabled} aria-label={t.flip} title={t.flip + ' (F)'} onClick={flip}>
            <Icon name={hidden ? 'flip' : display.direction === 1 ? 'arrow' : 'back'} size={23} />
          </button>
        </div>
        <div className="shell">
          <div className="caption">{t.ammo}</div>
          <button
            disabled={disabled}
            aria-label={t.arsenal}
            title={t.arsenal + ' (W)'}
            onClick={() => show('arsenal')}
          >
            <Shell id={hidden ? 'core' : id} />
            <b>{weapon(hidden ? 'core' : id)}</b>
            <span>{hidden || id === 'core' ? '∞' : n(tank.ammo[id]!)}</span>
            <Icon name="down" size={16} />
          </button>
        </div>
        {(['angle', 'power'] as const).map((key) => {
          const angle = key === 'angle',
            label = angle ? t.elevation : t.power,
            min = angle ? 5 : 10,
            max = angle ? 85 : 100;
          const value = hidden ? (angle ? 39 : 82) : display[key];
          return (
            <label className={'slider ' + key} key={key}>
              <span className="caption">
                <span>
                  <Icon name={angle ? 'aim' : 'power'} size={16} />
                  {label}
                </span>
                <output dir="ltr">{hidden ? '—' : n(value) + (angle ? '°' : '%')}</output>
              </span>
              <input
                type="range"
                dir="ltr"
                aria-label={label}
                min={min}
                max={max}
                value={value}
                style={{ '--fill': ((value - min) / (max - min)) * 100 + '%' } as CSSProperties}
                disabled={disabled}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  aim((a) => ({ ...a, [key]: v }));
                }}
              />
            </label>
          );
        })}
        <button className="trigger" onClick={fire} disabled={disabled} title={t.fire + ' (Space)'}>
          <Icon name="fire" size={25} />
          {t.fire}
        </button>
      </div>
      {turn.error && (
        <div role="alert" className="notice">
          {t[turn.error]}{' '}
          {turn.error === 'botError' && <button onClick={turn.retry}>{t.retry}</button>}
        </div>
      )}
      {panel === 'arsenal' && (
        <Arsenal close={close} choose={(weaponId) => aim((a) => ({ ...a, weaponId }))} />
      )}
      {panel === 'help' && (
        <ControlsHelp
          close={close}
          canAct={ready}
          pass={() => {
            close();
            act({ type: 'pass' });
          }}
          restart={() => {
            close();
            start(setup);
          }}
        />
      )}
      {covered && data.handover && !panel && (
        <Modal title={t.hand}>
          <div className="form">
            <h2 style={{ color: content.chassis[tank.chassis].tint }}>
              {t.player} {n(actor + 1)} · {chassis(tank.chassis)}
            </h2>
            <button
              autoFocus
              className="primary"
              onClick={() =>
                void store.commit((s) => (s.match === match ? { ...s, handover: false } : null))
              }
            >
              {t.ready}
            </button>
          </div>
        </Modal>
      )}
      {covered && match.result && !panel && (
        <Modal title={t.complete} close={() => go('/home')}>
          <div className="form">
            <h2>
              {match.result.winningTeam === null
                ? t.draw
                : t.victory + ' · ' + chassis(match.tanks[match.result.winningTeam]!.chassis)}
            </h2>
            {match.tanks.map((a) => (
              <div key={a.seat} className="row">
                {chassis(a.chassis)} · {t.hp} {n(a.hp)} · {t.armor} {n(a.armor)}
              </div>
            ))}
            <p>{t.localOnly}</p>
            <button className="primary" onClick={() => start(setup)}>
              {t.playAgain}
            </button>
            <button onClick={() => go('/home')}>{t.home}</button>
          </div>
        </Modal>
      )}
    </main>
  );
}
