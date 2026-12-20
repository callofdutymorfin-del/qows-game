import type { Auth, User } from 'firebase/auth';
import { Account, Bootstrap, type ProfilePatch } from '@qows/contracts';
import { targetPath, type consumeAction } from './routes.js';

type Phase = 'restoring' | 'guest' | 'offline' | 'incomplete' | 'ready' | 'deleting';
interface State {
  phase: Phase;
  generation: number;
  account?: Account;
  email?: string;
  temporary?: boolean;
  notice?:
    | 'expired'
    | 'sent'
    | 'unsent'
    | 'invalidLink'
    | 'verified'
    | 'resetDone'
    | 'removed'
    | 'unconfigured';
}
function draft(uid: string, value?: Bootstrap | null) {
  const key = 'qows:bootstrap:' + uid;
  try {
    if (value === undefined)
      return Bootstrap.safeParse(JSON.parse(sessionStorage.getItem(key) ?? 'null')).data;
    if (value) sessionStorage.setItem(key, JSON.stringify(value));
    else sessionStorage.removeItem(key);
  } catch {
    /* No storage. A missing profile can still be completed on next login. */
  }
  return undefined;
}

export class Identity {
  private state: State = { phase: 'restoring', generation: 0 };
  private listeners = new Set<() => void>();
  private provider!: typeof import('./provider.js');
  private auth?: Auth;
  private detach?: () => void;
  private controller = new AbortController();
  private user: User | null = null;
  private writes = Promise.resolve();
  private queued: ProfilePatch | undefined;
  private resetCode = '';
  private action: ReturnType<typeof consumeAction>;
  private pending: Bootstrap | undefined;
  private deadline: number | undefined;
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };
  get emulated() {
    return !!this.auth?.emulatorConfig;
  }
  snapshot = () => this.state;
  private publish(update: Partial<State>) {
    if (update.phase && update.phase !== 'restoring') clearTimeout(this.deadline);
    this.state = { ...this.state, ...update };
    this.listeners.forEach((fn) => fn());
  }

  private clear() {
    this.resetCode = '';
    this.controller.abort();
    this.controller = new AbortController();
    this.writes = Promise.resolve();
    this.queued = undefined;
    if (this.user) draft(this.user.uid, null);
    this.user = null;
    this.pending = undefined;
    this.state = { phase: 'restoring', generation: this.state.generation + 1 };
    this.publish({});
  }

  async start(action?: ReturnType<typeof consumeAction>) {
    if (action) this.action = action;
    if (this.state.notice === 'unconfigured') this.clear();
    this.publish({ phase: 'restoring' });
    clearTimeout(this.deadline);
    this.deadline = window.setTimeout(() => {
      if (this.state.phase === 'restoring') this.publish({ phase: 'offline' });
    }, 10000);
    try {
      if (!this.auth) {
        const response = await fetch('/api/account-config', {
          cache: 'no-store',
          signal: AbortSignal.timeout(6000),
        });
        if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) {
          this.publish({ phase: 'offline', notice: 'unconfigured' });
          return;
        }
        this.provider = await import('./provider.js');
        this.auth = this.provider.connect(await response.json());
      }
      this.listen();
    } catch {
      this.publish({ phase: 'offline' });
    }
  }
  private listen() {
    this.detach?.();
    this.detach = this.provider.onAuthStateChanged(this.auth!, (user) => void this.restore(user));
  }

  private async restore(user: User | null) {
    if (this.user?.uid !== user?.uid) this.clear();
    if (!user && this.state.phase === 'guest' && !this.action) return;
    this.user = user;
    const generation = this.state.generation;
    this.publish({ phase: 'restoring', ...(user?.email && { email: user.email }) });
    try {
      const action = this.action;
      if (action) {
        try {
          if (!action.code) throw new Error('invalidLink');
          if (action.route === '/verify') {
            await this.provider.applyActionCode(this.auth!, action.code);
            if (user) await this.refreshToken(user);
          } else {
            await this.provider.verifyPasswordResetCode(this.auth!, action.code);
          }
          if (generation !== this.state.generation) return;
          if (action.route === '/reset') this.resetCode = action.code;
          else this.publish({ notice: 'verified' });
        } catch (error) {
          if ((error as { code: string }).code === 'auth/network-request-failed') throw error;
          if (generation !== this.state.generation) return;
          this.publish({ notice: 'invalidLink' });
        }
        this.action = undefined;
      }
      if (!user) {
        this.publish({ phase: 'guest' });
        return;
      }
      if (!action && location.pathname === '/verify') await this.refreshToken(user);
      if (generation !== this.state.generation) return;
      this.pending ??= draft(user.uid);
      if (this.pending) await this.bootstrap(this.pending);
      else {
        const account = Account.parse(await this.request('GET'));
        if (generation === this.state.generation) this.publish({ account, phase: 'ready' });
      }
    } catch (error) {
      if (generation !== this.state.generation) return;
      const code = (error as Error).message;
      this.publish({
        phase: code === 'missing' ? 'incomplete' : code === 'deleting' ? 'deleting' : 'offline',
      });
    }
  }

  private async request(method: string, body?: object) {
    const user = this.user!;
    const generation = this.state.generation;
    const signal = AbortSignal.any([this.controller.signal, AbortSignal.timeout(9000)]);
    for (const refresh of [false, true]) {
      const token = await user.getIdToken(refresh).catch(async (error: unknown) => {
        if (
          generation === this.state.generation &&
          ['auth/user-disabled', 'auth/user-token-expired', 'auth/invalid-user-token'].includes(
            (error as { code: string }).code,
          )
        ) {
          await this.logout('expired');
        }
        throw error;
      });
      signal.throwIfAborted();
      const response = await fetch('/api/me' + (method === 'POST' ? '/bootstrap' : ''), {
        method,
        signal,
        redirect: 'error',
        cache: 'no-store',
        headers: {
          Authorization: 'Bearer ' + token,
          ...(body && { 'Content-Type': 'application/json' }),
        },
        ...(body && { body: JSON.stringify(body) }),
      });
      if (generation !== this.state.generation || this.auth?.currentUser?.uid !== user.uid)
        throw new Error('stale');
      if (response.status === 401) continue;
      const result = await response.json();
      signal.throwIfAborted();
      if (!response.ok) throw new Error(result.error);
      return result;
    }
    await this.logout('expired');
    throw new Error('expired');
  }

  async login(email: string, password: string, trusted: boolean, signup?: Bootstrap) {
    this.detach?.();
    try {
      const { user, temporary } = await this.provider.authenticate(
        this.auth!,
        email,
        password,
        trusted,
        !!signup,
      );
      this.clear();
      this.user = user;
      this.pending = signup;
      if (signup) draft(user.uid, signup);
      this.publish({ temporary });
    } finally {
      this.listen();
    }
  }

  async bootstrap(input: Bootstrap) {
    const user = this.user!;
    const generation = this.state.generation;
    this.pending = input;
    draft(user.uid, input);
    const account = Account.parse(await this.request('POST', input));
    if (generation !== this.state.generation) return;
    draft(user.uid, null);
    this.pending = undefined;
    this.publish({ account, phase: 'ready' });
    if (!account.emailVerified) {
      try {
        await this.verifyEmail();
      } catch {
        if (generation === this.state.generation) this.publish({ notice: 'unsent' });
      }
    }
  }
  async verifyEmail() {
    const generation = this.state.generation;
    await this.provider.sendVerification(this.user!, targetPath());
    if (generation === this.state.generation) this.publish({ notice: 'sent' });
  }
  private async refreshToken(user: User) {
    await user.reload();
    await user.getIdToken(true);
  }
  async verify() {
    const generation = this.state.generation;
    await this.refreshToken(this.user!);
    if (generation !== this.state.generation) return;
    const account = Account.parse(await this.request('GET'));
    if (generation !== this.state.generation) return;
    this.publish({ account });
    if (!account.emailVerified) throw new Error('unverified');
  }

  // Coalesce slider changes behind the in-flight write. Only the latest
  // value for each field needs to reach the next transaction.
  patch(patch: ProfilePatch) {
    if (this.queued) {
      const settings = { ...this.queued.settings, ...patch.settings };
      Object.assign(this.queued, patch);
      if (Object.keys(settings).length) this.queued.settings = settings;
      return this.writes;
    }
    const generation = this.state.generation;
    this.queued = { ...patch };
    this.writes = this.writes
      .catch(() => {})
      .then(async () => {
        if (generation !== this.state.generation) return;
        const update = this.queued!;
        this.queued = undefined;
        const account = Account.parse(await this.request('PATCH', update));
        if (generation === this.state.generation) this.publish({ account });
      });
    return this.writes;
  }

  get changingPassword() {
    return !!this.resetCode;
  }
  cancelReset() {
    this.resetCode = '';
  }
  requestReset(email: string) {
    return this.provider.requestReset(this.auth!, email, targetPath());
  }
  async reset(password: string) {
    const generation = this.state.generation;
    try {
      await this.provider.reset(this.auth!, this.resetCode, password);
      if (generation !== this.state.generation) return;
      this.resetCode = '';
      await this.logout('resetDone');
    } catch (error) {
      if (generation !== this.state.generation) return;
      if (
        ['auth/expired-action-code', 'auth/invalid-action-code'].includes(
          (error as { code: string }).code,
        )
      ) {
        this.resetCode = '';
        this.publish({ notice: 'invalidLink' });
        return;
      }
      throw error;
    }
  }

  async remove(password: string) {
    const generation = this.state.generation;
    await this.provider.reauthenticate(this.user!, password);
    if (generation !== this.state.generation) return;
    try {
      await this.request('DELETE', { confirm: true });
      if (generation === this.state.generation) await this.logout('removed');
    } catch (error) {
      if (generation === this.state.generation) await this.restore(this.user);
      throw error;
    }
  }
  async logout(notice?: NonNullable<State['notice']>) {
    this.detach?.();
    this.clear();
    this.action = undefined;
    try {
      await this.provider.signOut(this.auth!);
      if (notice) this.publish({ notice });
      this.listen();
    } catch {
      this.publish({ phase: 'offline' });
    }
  }
}
export const identity = new Identity();
