import { useLayoutEffect } from 'react';
import { ArtCanvas, useUI } from '../common.js';
import { Icon } from '../art/icons.js';
import { preview } from '../art/scene.js';
import { AuthForm, ProfileSettings, ResetForm, useWork } from './forms.js';
import { labels } from './labels.js';
import { returning, safeReturn, targetPath } from './routes.js';
import { identity } from './session.js';

function Destination({ path }: { path: string }) {
  const { go } = useUI();
  useLayoutEffect(() => {
    go(path, true);
  }, [go, path]);
  return null;
}
function Illustration() {
  const { art } = useUI();
  const id = identity.snapshot().account?.profile.selectedChassis ?? 'kavir';
  return (
    <div className="accountScene">
      <ArtCanvas
        width={640}
        height={174}
        draw={(c) => {
          c.save();
          c.scale(640 / 1200, 640 / 1200);
          art.sky(c, 'kiln', 0);
          c.restore();
          const shade = c.createLinearGradient(0, 68, 0, 174);
          shade.addColorStop(0, '#101c3000');
          shade.addColorStop(1, '#101c30');
          c.fillStyle = shade;
          c.fillRect(0, 0, 640, 174);
          c.fillStyle = '#0b172a';
          c.beginPath();
          c.moveTo(0, 132);
          c.lineTo(120, 151);
          c.lineTo(290, 143);
          c.lineTo(440, 145);
          c.lineTo(600, 122);
          c.lineTo(640, 128);
          c.lineTo(640, 174);
          c.lineTo(0, 174);
          c.fill();
          preview(c, art, id, { x: 304, y: 98 }, 2.55, 0);
        }}
      />
    </div>
  );
}

function Home() {
  const { go, t, n, persian, chassis } = useUI();
  const a = labels(persian);
  const { profile, reservation, emailVerified } = identity.snapshot().account!;
  const primary =
    reservation.kind === 'match'
      ? '/match/' + reservation.targetId
      : reservation.kind === 'room'
        ? '/room/' + reservation.targetId
        : '/queue';
  return (
    <>
      <div className="pilot">
        <h1>
          <bdi>{profile.displayName}</bdi>
        </h1>
        <span>
          <Icon name="shield" />
          {a.level} {n(profile.level)}
        </span>
      </div>
      <p>
        {chassis(profile.selectedChassis)} · {n(profile.xp)} XP
      </p>
      {!emailVerified && <button onClick={() => go('/verify')}>{a.verify}</button>}
      <button className="primary" onClick={() => go(primary)}>
        <Icon name="fire" />
        {reservation.kind === 'match' ? a.resume : a.quick}
      </button>
      <button disabled={reservation.kind !== 'none'} onClick={() => go('/friends')}>
        <Icon name="local" />
        {a.friends}
      </button>
      <div className="seg">
        <button onClick={() => go('/practice')}>{t.practice}</button>
        <button onClick={() => go('/hangar')}>{t.hangar}</button>
        <button onClick={() => go('/history')}>{a.history}</button>
        <button onClick={() => go('/settings')}>{t.settings}</button>
      </div>
    </>
  );
}

function Verify() {
  const { go } = useUI();
  const { a, busy, run, feedback } = useWork();
  const { email, notice, account } = identity.snapshot();
  if (account?.emailVerified) return <Destination path={targetPath()} />;
  return (
    <>
      <h1>{a.verify}</h1>
      <bdi>{email}</bdi>
      <p>{a.online}</p>
      {notice && notice !== 'verified' && <p role="status">{a[notice]}</p>}
      {feedback}
      <button className="primary" disabled={busy} onClick={() => void run(() => identity.verify())}>
        {a.check}
      </button>
      <button disabled={busy} onClick={() => void run(() => identity.verifyEmail())}>
        {a.sendAgain}
      </button>
      <button className="bare" onClick={() => go('/home')}>
        {a.continue}
      </button>
    </>
  );
}

function Content({ path }: { path: string }) {
  const { t, go, persian } = useUI();
  const a = labels(persian);
  const { phase, account, notice, email } = identity.snapshot();
  const target = targetPath();
  if (phase === 'restoring') return <p role="status">{a.restoring}</p>;
  if (phase === 'offline')
    return (
      <>
        <h1>{a.account}</h1>
        <p>{notice === 'unconfigured' ? a.unconfigured : a.offline}</p>
        <button className="primary" onClick={() => void identity.start()}>
          {t.retry}
        </button>
        {email && <button onClick={() => void identity.logout()}>{a.signout}</button>}
      </>
    );
  if (path === '/reset')
    return (
      <>
        {notice === 'invalidLink' && <p role="status">{a.invalidLink}</p>}
        <ResetForm />
      </>
    );
  if (phase === 'deleting') return <ProfileSettings />;
  if (phase === 'incomplete') return <AuthForm incomplete />;
  if (phase === 'guest') {
    if (path !== '/auth')
      return (
        <Destination
          path={returning(
            '/auth',
            path === '/verify' ? target : location.pathname + location.search,
          )}
        />
      );
    return (
      <>
        {notice && <p role="status">{a[notice]}</p>}
        <AuthForm />
      </>
    );
  }
  if (path === '/auth')
    return <Destination path={account?.emailVerified ? target : returning('/verify', target)} />;
  if (path === '/') return <Destination path="/home" />;
  if (path === '/verify') return <Verify />;
  if (path === '/home') return <Home />;
  if (safeReturn(location.pathname + location.search) === '/home')
    return <Destination path="/home" />;
  const history = path === '/history';
  if (!history && !account?.emailVerified)
    return <Destination path={returning('/verify', location.pathname + location.search)} />;
  return (
    <>
      <h1>{history ? a.history : path === '/queue' ? a.quick : a.friends}</h1>
      <p>{history ? a.noHistory : a.waiting}</p>
      <button onClick={() => go('/home')}>{t.home}</button>
    </>
  );
}

export function Screen({ path }: { path: string }) {
  const { go, t } = useUI();
  return (
    <main className="page accountPage">
      <section className="panel account">
        <Illustration />
        <div className="form">
          <Content path={path} />
          {path !== '/home' && (
            <button className="bare" onClick={() => go('/practice')}>
              <Icon name="fire" />
              {t.practice}
            </button>
          )}
        </div>
      </section>
    </main>
  );
}
