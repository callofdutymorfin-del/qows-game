import { useState, useEffect, type FormEvent } from 'react';
import { ChassisId, DisplayName } from '@qows/contracts';
import { useUI } from '../common.js';
import { labels, type Label } from './labels.js';
import { returning, targetPath } from './routes.js';
import { identity } from './session.js';

export function useWork() {
  const { persian } = useUI();
  const a = labels(persian);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Label>();
  async function run(task: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setMessage(undefined);
    try {
      await task();
    } catch (error) {
      const code = (error as { code?: string }).code ?? (error as Error).message;
      if (['weak', 'auth/weak-password', 'auth/password-does-not-meet-requirements'].includes(code))
        setMessage('weak');
      else if (['nameHint', 'mismatch', 'invalid', 'unverified'].includes(code))
        setMessage(code as Label);
      else if (['auth/too-many-requests', 'throttled'].includes(code)) setMessage('throttled');
      else if (code === 'auth/email-already-in-use') setMessage('signupError');
      else if (code.startsWith('auth/') && code !== 'auth/network-request-failed')
        setMessage('invalid');
      else setMessage('error');
    } finally {
      setBusy(false);
    }
  }
  function submit(task: (data: FormData) => Promise<void>) {
    return (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      void run(() => task(data));
    };
  }
  return {
    a,
    run,
    submit,
    busy,
    setMessage,
    feedback: message && (
      <p role="status" className={message === 'saved' ? 'success' : 'error'}>
        {a[message]}
      </p>
    ),
  };
}

function Email() {
  return (
    <label>
      {labels(useUI().persian).email}
      <input name="email" type="email" autoComplete="email" dir="ltr" required />
    </label>
  );
}
function Password({ confirm = false, reset = false }) {
  const a = labels(useUI().persian);
  return (
    <>
      <label>
        {reset ? a.newPassword : a.password}
        <input
          type="password"
          dir="ltr"
          name="password"
          autoComplete={confirm ? 'new-password' : 'current-password'}
          required
        />
      </label>
      {confirm && (
        <label>
          {a.passwordAgain}
          <input type="password" dir="ltr" name="repeat" autoComplete="new-password" required />
        </label>
      )}
    </>
  );
}
function Name({ value = '' }) {
  const a = labels(useUI().persian);
  return (
    <label>
      {a.name}
      <input dir="auto" name="displayName" autoComplete="nickname" defaultValue={value} required />
    </label>
  );
}
function name(data: FormData) {
  const parsed = DisplayName.safeParse(data.get('displayName'));
  if (!parsed.success) throw new Error('nameHint');
  return parsed.data;
}
function password(data: FormData) {
  if (data.has('repeat') && data.get('password') !== data.get('repeat'))
    throw new Error('mismatch');
  return String(data.get('password'));
}

export function AuthForm({ incomplete = false }) {
  const { go, data } = useUI();
  const { a, busy, submit, feedback, setMessage } = useWork();
  const [signup, select] = useState(false);
  const title = incomplete ? a.incomplete : signup ? a.signup : a.login;
  return (
    <>
      <h1>{title}</h1>
      {!incomplete && (
        <div className="seg">
          {[false, true].map((create) => (
            <button
              key={String(create)}
              disabled={busy}
              aria-pressed={signup === create}
              onClick={() => {
                select(create);
                setMessage(undefined);
              }}
            >
              {create ? a.signup : a.login}
            </button>
          ))}
        </div>
      )}
      <form
        className="form"
        onSubmit={submit(async (fields) => {
          const profile =
            signup || incomplete
              ? { displayName: name(fields), locale: data.settings.locale }
              : undefined;
          if (incomplete) await identity.bootstrap(profile!);
          else
            await identity.login(
              String(fields.get('email')),
              password(fields),
              fields.has('trust'),
              profile,
            );
        })}
      >
        {(signup || incomplete) && (
          <>
            <Name />
            <small>{a.nameHint}</small>
          </>
        )}
        {!incomplete && (
          <>
            <Email />
            <Password confirm={signup} />
            <label className="switch">
              {a.trusted}
              <input name="trust" type="checkbox" />
            </label>
            <small>{a.shared}</small>
          </>
        )}
        {feedback}
        <button className="primary" disabled={busy}>
          {busy ? a.working : incomplete ? a.save : a.continue}
        </button>
      </form>
      {incomplete ? (
        <button onClick={() => void identity.logout()}>{a.signout}</button>
      ) : (
        <button className="bare" onClick={() => go(returning('/reset', targetPath()))}>
          {a.forgot}
        </button>
      )}
    </>
  );
}

const cooldownKey = 'qows:reset-until';
let until = 0;
function remaining() {
  try {
    until = Math.max(until, Number(sessionStorage.getItem(cooldownKey)) || 0);
  } catch {
    /* memory only */
  }
  return Math.max(0, Math.ceil((until - Date.now()) / 1000));
}
export function ResetForm() {
  const { go, n } = useUI();
  const { a, busy, submit, feedback } = useWork();
  const [seconds, tick] = useState(remaining);
  const [sent, setSent] = useState(false);
  const changing = identity.changingPassword;
  useEffect(() => {
    if (!seconds) return;
    const timer = setInterval(() => tick(remaining()), 1000);
    return () => clearInterval(timer);
  }, [seconds]);
  return (
    <>
      <h1>{changing ? a.change : a.reset}</h1>
      <form
        className="form"
        onSubmit={submit(async (data) => {
          if (changing) {
            await identity.reset(password(data));
            if (identity.snapshot().notice === 'resetDone') go(returning('/auth', targetPath()));
          } else if (!remaining()) {
            await identity.requestReset(String(data.get('email')));
            until = Date.now() + 60000;
            try {
              sessionStorage.setItem(cooldownKey, String(until));
            } catch {
              /* memory only */
            }
            tick(60);
            setSent(true);
          }
        })}
      >
        {changing ? <Password confirm reset /> : <Email />}
        {sent && <p role="status">{a.sentReset}</p>}
        {feedback}
        <button className="primary" disabled={busy || (!changing && seconds > 0)}>
          {changing ? a.change : seconds ? [a.resend, n(seconds), a.seconds].join(' ') : a.send}
        </button>
      </form>
      <button
        onClick={() => {
          identity.cancelReset();
          go(returning('/auth', targetPath()));
        }}
      >
        {a.login}
      </button>
    </>
  );
}

export function ProfileSettings() {
  const { go, chassis } = useUI();
  const { a, feedback, busy, submit, setMessage } = useWork();
  const { account, email, phase } = identity.snapshot();
  const [deleting, confirm] = useState(false);
  if (phase === 'restoring') return <p role="status">{a.restoring}</p>;
  const profile = phase === 'ready' ? account?.profile : undefined;
  if (phase === 'guest')
    return <button onClick={() => go(returning('/auth', '/settings'))}>{a.login}</button>;
  if (!profile && phase !== 'deleting') return <button onClick={() => go('/')}>{a.account}</button>;
  return (
    <section className="panel form account">
      <h2>{a.account}</h2>
      <bdi>{email}</bdi>
      {phase === 'deleting' ? (
        <p role="alert">{a.deleting}</p>
      ) : (
        profile && (
          <>
            {account?.emailVerified ? (
              <p className="success">{a.verified}</p>
            ) : (
              <button onClick={() => go(returning('/verify', '/settings'))}>{a.verify}</button>
            )}
            <form
              className="form"
              onSubmit={submit(async (data) => {
                await identity.patch({
                  displayName: name(data),
                  selectedChassis: ChassisId.parse(data.get('chassis')),
                });
                setMessage('saved');
              })}
            >
              <Name value={profile.displayName} />
              <label>
                {a.chassis}
                <select name="chassis" defaultValue={profile.selectedChassis}>
                  {ChassisId.options.map((id) => (
                    <option key={id} value={id}>
                      {chassis(id)}
                    </option>
                  ))}
                </select>
              </label>
              <button disabled={busy} className="primary">
                {a.save}
              </button>
            </form>
          </>
        )
      )}
      {!deleting && feedback}
      <p>{a.clock}</p>
      <button onClick={() => void identity.logout().then(() => go('/auth'))}>{a.signout}</button>
      {deleting ? (
        <form
          className="form danger"
          onSubmit={submit(async (data) => {
            if (!data.has('confirm')) return;
            await identity.remove(password(data));
            if (identity.snapshot().notice === 'removed') go('/auth');
          })}
        >
          <p>{a.warning}</p>
          <Password />
          <label className="switch">
            {a.confirm}
            <input required type="checkbox" name="confirm" />
          </label>
          {feedback}
          <button disabled={busy} className="dangerButton">
            {a.remove}
          </button>
          <button type="button" disabled={busy} onClick={() => confirm(false)}>
            {a.cancel}
          </button>
        </form>
      ) : (
        <button
          className="dangerButton"
          onClick={() => {
            confirm(true);
            setMessage(undefined);
          }}
        >
          {a.remove}
        </button>
      )}
    </section>
  );
}
