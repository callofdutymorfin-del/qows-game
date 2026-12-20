import { ProfileSettings } from './account/forms.js';
import { identity } from './account/session.js';
import { useState, useRef, useMemo } from 'react';
import { ChassisId, MapId, WeaponId, standardWeapons } from '@qows/contracts';
import { content, initialTerrain } from '@qows/content';
import { activeSeat } from '@qows/sim';
import { ArtCanvas, Modal, useUI } from './common.js';
import { Icon } from './art/icons.js';
import { localPack, staticPack, type PackFiles } from './art/packs.js';
import { downloadTemplate } from './art/template.js';
import { preview } from './art/scene.js';
import type { Standard } from './locale.js';
import type { Setup } from './practice/session.js';
import type { Difficulty } from './practice/bot.js';

export function NewPractice({ close }: { close: () => void }) {
  const { t, n, setup, start, chassis, map } = useUI();
  const [values, set] = useState<Setup>(setup);
  const [seed, update] = useState(String(values.seed));
  return (
    <Modal title={t.newGame} close={close}>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          start({ ...values, seed: Number(seed) });
          close();
        }}
      >
        <div className="seg">
          {(['bot', 'local'] as const).map((key) => (
            <button
              type="button"
              key={key}
              aria-pressed={values.opponent === key}
              onClick={() => set({ ...values, opponent: key })}
            >
              <Icon name={key} />
              {t[key]}
            </button>
          ))}
        </div>
        {values.opponent === 'bot' && (
          <label>
            {t.difficulty}
            <select
              value={values.difficulty}
              onChange={(e) => set({ ...values, difficulty: e.target.value as Difficulty })}
            >
              {(['cadet', 'ranger', 'surveyor'] as const).map((k) => (
                <option key={k} value={k}>
                  {t[k]}
                </option>
              ))}
            </select>
          </label>
        )}
        <div className="pair">
          {values.chassis.map((id, i) => (
            <label key={i}>
              {i === 1 && values.opponent === 'bot' ? t.bot : t.player + ' ' + n(i + 1)}
              <select
                value={id}
                onChange={(e) =>
                  set({
                    ...values,
                    chassis: values.chassis.map((old, j) =>
                      j === i ? ChassisId.parse(e.target.value) : old,
                    ),
                  })
                }
              >
                {ChassisId.options.map((k) => (
                  <option key={k} value={k}>
                    {chassis(k)}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
        <label>
          {t.map}
          <select
            value={values.mapId}
            onChange={(e) => set({ ...values, mapId: MapId.parse(e.target.value) })}
          >
            {MapId.options.map((k) => (
              <option key={k} value={k}>
                {map(k)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t.seed}
          <span className="row">
            <input
              type="number"
              dir="ltr"
              min="0"
              max="4294967295"
              required
              value={seed}
              onChange={(e) => update(e.target.value)}
            />
            <button
              type="button"
              aria-label={t.fresh}
              title={t.fresh}
              onClick={() => update(String(crypto.getRandomValues(new Uint32Array(1))[0]))}
            >
              <Icon name="reset" />
            </button>
          </span>
        </label>
        <p>{t.newHint}</p>
        <button className="primary">{t.start}</button>
      </form>
    </Modal>
  );
}

export function Shell({ id }: { id: Standard }) {
  const { art } = useUI();
  return (
    <ArtCanvas
      width={32}
      height={32}
      draw={(c) => {
        c.translate(16, 16);
        c.rotate(-0.8);
        c.scale(2, 2);
        art.projectile(c, id);
      }}
    />
  );
}
export function Arsenal({ choose, close }: { choose: (id: Standard) => void; close: () => void }) {
  const { t, n, data, weapon, effect } = useUI();
  const actor = activeSeat(data.match);
  return (
    <Modal title={t.arsenal} close={close}>
      <div className="shells">
        {standardWeapons.map((id) => {
          const w = content.weapons[id],
            left = data.match.tanks[actor]!.ammo[id]!;
          return (
            <button
              key={id}
              disabled={!left}
              aria-pressed={data.aims[actor]!.weaponId === id}
              onClick={() => {
                choose(id);
                close();
              }}
            >
              <Shell id={id} />
              <span>
                <b>{weapon(id)}</b>
                <small>{left ? effect(id) : t.empty}</small>
                <small>
                  {t.damage} {n(w.damage)} · {t.cap} {n(w.cap)}
                </small>
              </span>
              <strong>{left < 0 ? '∞' : n(left)}</strong>
            </button>
          );
        })}
      </div>
    </Modal>
  );
}

export function ControlsHelp({
  close,
  pass,
  restart,
  canAct,
}: {
  close: () => void;
  pass: () => void;
  restart: () => void;
  canAct: boolean;
}) {
  const { t, data, map, n } = useUI();
  return (
    <Modal title={t.controls} close={close}>
      <div className="form">
        <p>{t.helpAim}</p>
        <div className="keys">
          {[
            [t.move, 'A / D'],
            [t.elevation, '↑ / ↓'],
            [t.power, '← / →'],
            [t.flip, 'F'],
            [t.arsenal, 'W'],
            [t.fire, 'Space'],
          ].map(([label, key]) => (
            <div key={key}>
              {label}
              <kbd dir="ltr">{key}</kbd>
            </div>
          ))}
        </div>
        <p>
          {map(data.match.mapId)} · {t.seed} {n(data.match.seed)}
        </p>
        <div className="pair">
          <button disabled={!canAct} onClick={pass}>
            <Icon name="skip" />
            {t.pass}
          </button>
          <button onClick={restart}>
            <Icon name="reset" />
            {t.restart}
          </button>
        </div>
      </div>
    </Modal>
  );
}

export function Settings() {
  const { t, data, change, packName, install, go, store } = useUI();
  const s = data.settings;
  const file = useRef<HTMLInputElement>(null);
  const [id, setId] = useState('');
  const [status, setStatus] = useState<
    'invalidPack' | 'installed' | 'loading' | 'resetDone' | 'temporaryPack' | null
  >(null);
  async function apply(request: Promise<PackFiles | null>) {
    setStatus('loading');
    try {
      const source = await request;
      await install(source);
      setStatus(source ? (store.temporary ? 'temporaryPack' : 'installed') : 'resetDone');
    } catch {
      setStatus('invalidPack');
    }
  }
  return (
    <main className="page">
      <h1>{t.settings}</h1>
      <div className="columns">
        <section className="panel form">
          <label>
            {t.language}
            <select
              value={s.locale}
              onChange={(e) => change({ locale: e.target.value === 'fa' ? 'fa' : 'en' })}
            >
              <option value="fa">فارسی</option>
              <option value="en">English</option>
            </select>
          </label>
          {(['latin', 'contrast', 'reduced', 'economy', 'mute'] as const).map((key) => (
            <label className="switch" key={key}>
              {t[key]}
              <input
                type="checkbox"
                checked={key === 'latin' ? s.numerals === 'latin' : s[key]}
                onChange={(e) =>
                  change(
                    key === 'latin'
                      ? { numerals: e.target.checked ? 'latin' : 'auto' }
                      : { [key]: e.target.checked },
                  )
                }
              />
            </label>
          ))}
          {(['volume', 'effects'] as const).map((key) => (
            <label key={key}>
              {t[key]}
              <input
                type="range"
                dir="ltr"
                min={0}
                max={1}
                step={0.01}
                value={s[key]}
                onChange={(e) => change({ [key]: Number(e.target.value) })}
              />
            </label>
          ))}
        </section>
        <section className="panel form">
          <h2>{t.graphics}</h2>
          <div className="packName">
            {t.active} · <bdi>{packName || t.defaultArt}</bdi>
          </div>
          <p>{t.importHint}</p>
          <input
            hidden
            ref={file}
            type="file"
            multiple
            accept=".json,.png,.webp,.zip"
            aria-label={t.importPack}
            onChange={(e) => {
              const list = Array.from(e.target.files ?? []);
              if (list.length) void apply(localPack(list));
              e.target.value = '';
            }}
          />
          <button
            className="primary"
            disabled={status === 'loading'}
            onClick={() => file.current?.click()}
          >
            <Icon name="upload" />
            {t.importPack}
          </button>
          <span className="row">
            <input
              placeholder={t.staticId}
              aria-label={t.staticId}
              value={id}
              onChange={(e) => setId(e.target.value)}
            />
            <button
              disabled={!id || status === 'loading'}
              onClick={() => void apply(staticPack(id))}
            >
              {t.loadPack}
            </button>
          </span>
          {status && <p role="status">{t[status]}</p>}
          <button onClick={() => go('/hangar')}>
            <Icon name="hangar" />
            {t.preview}
          </button>
          <button onClick={() => void downloadTemplate().catch(() => setStatus('invalidPack'))}>
            <Icon name="download" />
            {t.template}
          </button>
          <button disabled={status === 'loading'} onClick={() => void apply(Promise.resolve(null))}>
            <Icon name="reset" />
            {t.reset}
          </button>
        </section>
        <ProfileSettings key={identity.snapshot().generation} />
      </div>
    </main>
  );
}

export function Hangar() {
  const { t, n, art, data, setup, start, packName, skills, chassis } = useUI();
  const [id, select] = useState(setup.chassis[0]!);
  const kit = content.chassis[id];
  const [effects, toggle] = useState(false);
  return (
    <main className="page">
      <h1>{t.hangar}</h1>
      <div className="columns garage">
        <section className="panel">
          <p>{t.testIntro}</p>
          <div className="lineup">
            {ChassisId.options.map((k) => (
              <button key={k} aria-pressed={id === k} onClick={() => select(k)}>
                <ArtCanvas
                  width={90}
                  height={48}
                  draw={(c) => preview(c, art, k, { x: 43, y: 22 }, 1.26, 0)}
                />
                {chassis(k)}
              </button>
            ))}
          </div>
        </section>
        <section className="panel form">
          <h2 style={{ color: kit.tint }}>{chassis(id)}</h2>
          <div className="display">
            <ArtCanvas
              label={chassis(id)}
              width={448}
              height={232}
              animate={!data.settings.reduced}
              draw={(c, ms) => preview(c, art, id, { x: 206, y: 112 }, 6, ms)}
            />
          </div>
          <p>
            {t.graphics} · <bdi>{packName || t.defaultArt}</bdi>
          </p>
          <div className="stats">
            {(['hp', 'armor', 'fuel', 'slope'] as const).map((k) => (
              <span key={k}>
                {t[k]}
                <b>
                  {n(kit[k])}
                  {k === 'slope' ? '°' : ''}
                </b>
              </span>
            ))}
          </div>
          <p>
            {t.advanced} · {skills(id)}
          </p>
          <button
            className="primary"
            onClick={() => start({ ...setup, chassis: [id, setup.chassis[1]!] })}
          >
            {t.testDrive}
          </button>
          <small>{t.driveHint}</small>
          <button aria-expanded={effects} onClick={() => toggle(!effects)}>
            {t.artPreview}
            <Icon name="down" size={16} />
          </button>
          {effects && <PackPreview />}
        </section>
      </div>
    </main>
  );
}

// These are design previews. They never construct a volley or send an action.
function PackPreview() {
  const { art, t, map, data } = useUI();
  const [mapId, chooseMap] = useState(data.match.mapId);
  const [id, chooseShell] = useState<WeaponId>('core');
  const H = useMemo(() => initialTerrain(mapId), [mapId]);
  const { reduced, economy, contrast } = data.settings;
  return (
    <>
      <div className="pair">
        <label>
          {t.map}
          <select value={mapId} onChange={(e) => chooseMap(MapId.parse(e.target.value))}>
            {MapId.options.map((m) => (
              <option key={m} value={m}>
                {map(m)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t.ammo}
          <select
            dir="ltr"
            value={id}
            onChange={(e) => chooseShell(WeaponId.parse(e.target.value))}
          >
            {WeaponId.options.map((w) => (
              <option key={w} value={w}>
                {w}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="display">
        <ArtCanvas
          width={448}
          height={224}
          animate={!reduced}
          label={t.artPreview}
          draw={(c, ms) => {
            c.scale(448 / 1200, 448 / 1200);
            art.sky(c, mapId, 0);
            art.soil(c, mapId, H, contrast);
            const phase = reduced ? 0.42 : (ms % 2800) / 2800;
            c.save();
            c.translate(360, H[360]! + 34);
            c.scale(2, 2);
            art.seam(c, Math.sin(phase * Math.PI));
            c.restore();
            c.save();
            c.translate(840, H[840]!);
            c.scale(2, 2);
            art.field(c, 54, 2);
            c.restore();
            if (reduced || phase < 0.72) {
              const f = phase / 0.72;
              c.save();
              c.translate(100 + 740 * f, 290 - 195 * Math.sin(f * Math.PI) + f * (H[840]! - 290));
              c.rotate((f - 0.5) * 1.6);
              c.scale(6, 6);
              art.projectile(c, id);
              c.restore();
            }
            if (reduced || phase >= 0.72) {
              c.translate(840, H[840]!);
              c.scale(2.2, 2.2);
              art.explosion(c, reduced ? 0.35 : (phase - 0.72) / 0.28, economy);
            }
          }}
        />
      </div>
    </>
  );
}
