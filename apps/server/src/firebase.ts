import { initializeApp, deleteApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

export type Mode = 'demo' | 'test' | 'production';
export function configuration(mode: Mode, env: NodeJS.ProcessEnv) {
  const {
    FIREBASE_AUTH_EMULATOR_HOST: auth,
    FIRESTORE_EMULATOR_HOST: db,
    GCLOUD_PROJECT,
    GOOGLE_CLOUD_PROJECT,
    FIREBASE_PROJECT_ID,
    FIREBASE_CONFIG,
  } = env;
  if (mode !== 'production') {
    const projectId = mode === 'test' ? 'demo-qows-test' : 'demo-qows-local';
    const projects = [
      GOOGLE_CLOUD_PROJECT,
      FIREBASE_PROJECT_ID,
      FIREBASE_CONFIG ? JSON.parse(FIREBASE_CONFIG).projectId : undefined,
    ];
    if (
      GCLOUD_PROJECT !== projectId ||
      projects.some((id) => id !== undefined && id !== projectId) ||
      auth !== '127.0.0.1:9099' ||
      db !== '127.0.0.1:8180' ||
      env.GOOGLE_APPLICATION_CREDENTIALS
    ) {
      throw new Error('Refusing unsafe Firebase environment. Use the isolated emulator script.');
    }
    const port = mode === 'test' ? 4173 : 5173;
    return {
      origin: 'http://127.0.0.1:' + port,
      port,
      client: { projectId, apiKey: projectId, emulator: 'http://' + auth },
    };
  }
  const origin = env.WEB_ORIGIN,
    projectId = FIREBASE_PROJECT_ID,
    apiKey = env.FIREBASE_WEB_API_KEY;
  if (
    env.NODE_ENV === 'test' ||
    env.VITEST ||
    env.FIREBASE_EMULATOR_HUB ||
    auth ||
    db ||
    !projectId ||
    projectId.startsWith('demo-') ||
    !apiKey ||
    !origin ||
    new URL(origin).origin !== origin ||
    !origin.startsWith('https://')
  ) {
    throw new Error(
      'Production requires an HTTPS WEB_ORIGIN, FIREBASE_PROJECT_ID, FIREBASE_WEB_API_KEY and no emulators.',
    );
  }
  return { origin, port: Number(env.PORT ?? 3000), client: { projectId, apiKey, emulator: null } };
}

export function openFirebase(mode: Mode) {
  const config = configuration(mode, process.env);
  const app = initializeApp({ projectId: config.client.projectId });
  return { ...config, auth: getAuth(app), db: getFirestore(app), close: () => deleteApp(app) };
}
export type Services = ReturnType<typeof openFirebase>;
