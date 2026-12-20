import { initializeApp } from 'firebase/app';
import {
  applyActionCode,
  browserLocalPersistence,
  browserSessionPersistence,
  confirmPasswordReset,
  connectAuthEmulator,
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  initializeAuth,
  inMemoryPersistence,
  onAuthStateChanged,
  reauthenticateWithCredential,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signOut,
  validatePassword,
  verifyPasswordResetCode,
  type Auth,
  type User,
} from 'firebase/auth';
import { returning } from './routes.js';

export function connect({
  projectId,
  apiKey,
  origin,
  emulator,
}: {
  projectId: string;
  apiKey: string;
  origin: string;
  emulator: string | null;
}) {
  if (!apiKey || !projectId || origin !== location.origin) throw new Error('unconfigured');
  if (emulator !== null) {
    if (
      emulator !== 'http://127.0.0.1:9099' ||
      location.hostname !== '127.0.0.1' ||
      !['demo-qows-local', 'demo-qows-test'].includes(projectId)
    )
      throw new Error('unsafe');
  } else if (location.protocol !== 'https:' || projectId.startsWith('demo-'))
    throw new Error('unsafe');
  const auth = initializeAuth(initializeApp({ projectId, apiKey }), {
    persistence: [browserSessionPersistence, browserLocalPersistence, inMemoryPersistence],
  });
  if (emulator) connectAuthEmulator(auth, emulator, { disableWarnings: true });
  return auth;
}
export { onAuthStateChanged, signOut, applyActionCode, verifyPasswordResetCode };

async function checkPassword(auth: Auth, password: string) {
  // The Auth emulator does not implement the v2 passwordPolicy endpoint.
  if (auth.emulatorConfig ? password.length < 6 : !(await validatePassword(auth, password)).isValid)
    throw new Error('weak');
}
export async function authenticate(
  auth: Auth,
  email: string,
  password: string,
  trusted: boolean,
  signup: boolean,
) {
  if (signup) await checkPassword(auth, password);
  let temporary = false;
  try {
    const storage = trusted ? localStorage : sessionStorage;
    storage.setItem('qows:persistence-check', '1');
    storage.removeItem('qows:persistence-check');
    await setPersistence(auth, trusted ? browserLocalPersistence : browserSessionPersistence);
  } catch {
    await setPersistence(auth, inMemoryPersistence);
    temporary = true;
  }
  const action = signup ? createUserWithEmailAndPassword : signInWithEmailAndPassword;
  const { user } = await action(auth, email.trim(), password);
  return { user, temporary };
}
function actionLink(path: string, target: string) {
  return { url: location.origin + returning(path, target) };
}
export function sendVerification(user: User, target: string) {
  return sendEmailVerification(user, actionLink('/verify', target));
}
export async function requestReset(auth: Auth, email: string, target: string) {
  try {
    await sendPasswordResetEmail(auth, email.trim(), actionLink('/reset', target));
  } catch (error) {
    if (
      !['auth/user-not-found', 'auth/user-disabled', 'auth/invalid-credential'].includes(
        (error as { code: string }).code,
      )
    )
      throw error;
  }
}
export async function reset(auth: Auth, code: string, password: string) {
  await checkPassword(auth, password);
  await confirmPasswordReset(auth, code, password);
}
export async function reauthenticate(user: User, password: string) {
  await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email!, password));
  await user.getIdToken(true);
}
