import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/space-grotesk';
import '@fontsource-variable/vazirmatn';
import './style.css';
import './account/style.css';
import { Screen } from './account/screens.js';
import { labels } from './account/labels.js';
import { identity } from './account/session.js';
import { consumeAction } from './account/routes.js';
import { Context, type UI } from './common.js';
import { Brand, Icon } from './art/icons.js';
import { SpritePackRegistry, type PackFiles } from './art/packs.js';
import { CanvasAssets } from './art/assets.js';
import { localize } from './locale.js';
import { LocalSession } from './practice/storage.js';
import { fresh, type Setup } from './practice/session.js';
import { unlockSound } from './practice/audio.js';
import { Practice } from './practice/Practice.js';
import { Hangar, NewPractice, Settings } from './panels.js';

function App({ store }: { store: LocalSession }) {
  const saved = useSyncExternalStore(store.subscribe, store.snapshot);
  const auth = useSyncExternalStore(identity.subscribe, identity.snapshot);
  const profile = auth.phase === 'ready' ? auth.account?.profile : undefined;
  const [syncError, setSyncError] = useState(false);
  const [pendingPrefs, setPendingPrefs] = useState<Partial<typeof saved.settings> | null>(null);
  const preferenceEdit = useRef(0);
  const preferences = profile ? { locale: profile.locale, ...profile.settings } : saved.settings;
  const data =
    profile || pendingPrefs ? { ...saved, settings: { ...preferences, ...pendingPrefs } } : saved;
  useLayoutEffect(() => {
    preferenceEdit.current++;
    setPendingPrefs(null);
    setSyncError(false);
  }, [auth.generation]);
  const { settings, match } = data;
  const [url, setRoute] = useState(location.pathname + location.search);
  const route = url.split('?')[0]!;
  const a = labels(settings.locale === 'fa');
  const [modal, show] = useState(false);
  const [art, setArt] = useState(() => new CanvasAssets());
  const [packVersion, reloadPack] = useState(0);
  const [generation, reset] = useState(0);
  const locale = localize(settings);
  const { persian, t } = locale;
  useEffect(() => {
    document.documentElement.lang = settings.locale;
    document.documentElement.dir = persian ? 'rtl' : 'ltr';
    document.documentElement.classList.toggle('contrast', settings.contrast);
    document.documentElement.classList.toggle('reduce', settings.reduced);
    const titles: Record<string, string> = {
      '/settings': t.settings,
      '/hangar': t.hangar,
      '/home': t.home,
      '/practice': t.practice,
      '/reset': a.reset,
      '/verify': a.verify,
      '/queue': a.quick,
      '/friends': a.friends,
      '/history': a.history,
    };
    document.title = 'QOWS · ' + (titles[route] ?? a.account);
  }, [settings, persian, t, route, a]);
  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (store.temporary) return;
      const registry = await SpritePackRegistry.open(data.packId ? await store.pack() : undefined);
      if (cancelled) registry.close();
      else setArt(new CanvasAssets(registry));
    }
    void load().catch(() => {
      if (!cancelled) setArt(new CanvasAssets());
    });
    return () => {
      cancelled = true;
    };
  }, [store, data.packId, packVersion]);
  useEffect(() => () => art.registry.close(), [art]);
  useEffect(() => {
    function pop() {
      show(false);
      setRoute(location.pathname + location.search);
    }
    function sync() {
      void store.refresh();
    }
    addEventListener('popstate', pop);
    addEventListener('focus', sync);
    addEventListener('pointerdown', unlockSound);
    addEventListener('keydown', unlockSound);
    return () => {
      removeEventListener('popstate', pop);
      removeEventListener('focus', sync);
      removeEventListener('pointerdown', unlockSound);
      removeEventListener('keydown', unlockSound);
    };
  }, [store]);
  function go(path: string, replace = false) {
    show(false);
    if (path !== location.pathname + location.search) {
      if (replace) history.replaceState(null, '', path);
      else history.pushState(null, '', path);
    }
    setRoute(path);
    scrollTo(0, 0);
  }
  const setup: Setup = {
    seed: match.seed,
    mapId: match.mapId,
    chassis: match.tanks.map((a) => a.chassis),
    opponent: data.opponent,
    difficulty: data.difficulty,
  };
  async function install(files: PackFiles | null) {
    const ok = await store.commit((s) => ({ ...s, packId: files?.manifest.packId ?? null }), files);
    if (!ok) throw new Error('conflict');
    if (store.temporary)
      setArt(new CanvasAssets(await SpritePackRegistry.open(files ?? undefined)));
    else reloadPack((v) => v + 1);
  }
  const change: UI['change'] = (patch) => {
    const edit = ++preferenceEdit.current;
    setPendingPrefs((previous) => ({ ...previous, ...patch }));
    if (profile) {
      const { locale, ...settings } = patch;
      void identity
        .patch({ ...(locale && { locale }), ...(Object.keys(settings).length && { settings }) })
        .then(() => {
          if (edit === preferenceEdit.current) setSyncError(false);
        })
        .catch(() => {
          if (edit === preferenceEdit.current) setSyncError(true);
        })
        .finally(() => {
          if (edit === preferenceEdit.current) setPendingPrefs(null);
        });
      return;
    }
    void store
      .commit((s) => ({ ...s, settings: { ...s.settings, ...patch } }))
      .finally(() => {
        if (edit === preferenceEdit.current) setPendingPrefs(null);
      });
  };
  function start(next: Setup) {
    void store
      .commit((s) => fresh(next, s))
      .then((ok) => {
        if (ok) {
          reset((n) => n + 1);
          go('/practice');
        }
      });
  }
  const practice = route === '/practice';
  return (
    <Context.Provider
      value={{
        ...locale,
        data,
        store,
        art,
        setup,
        go,
        change,
        install,
        start,
        packName: art.registry.pack?.name ?? '',
      }}
    >
      <header className="top">
        <div className="topInner">
          <button className="bare logo" onClick={() => go('/home')} aria-label={t.home}>
            <Brand />
          </button>
          <nav>
            <button
              aria-current={practice ? 'page' : undefined}
              onClick={() => go('/practice')}
              aria-label={t.practice}
            >
              <Icon name="fire" />
              <span>{t.practice}</span>
            </button>
            <button
              aria-current={route === '/hangar' ? 'page' : undefined}
              onClick={() => go('/hangar')}
              aria-label={t.hangar}
            >
              <Icon name="hangar" />
              <span>{t.hangar}</span>
            </button>
          </nav>
          <div className="tools">
            {practice ? (
              <button className="new" onClick={() => show(true)} aria-label={t.newGame}>
                <Icon name="plus" size={17} />
                <span>{t.newGame}</span>
              </button>
            ) : (
              <button className="new" onClick={() => go('/practice')} aria-label={t.back}>
                <Icon name="back" size={17} />
                <span>{t.back}</span>
              </button>
            )}
            <button
              className="bare lang"
              onClick={() => change({ locale: persian ? 'en' : 'fa' })}
              aria-label={persian ? 'English' : 'فارسی'}
            >
              <Icon name="globe" size={17} />
              {persian ? 'EN' : 'فا'}
            </button>
            <button
              className="bare audio"
              onClick={() => change({ mute: !settings.mute })}
              aria-label={settings.mute ? t.unmute : t.mute}
            >
              <Icon name={settings.mute ? 'mute' : 'sound'} />
            </button>
            <button
              className="bare"
              onClick={() => go('/settings')}
              aria-current={route === '/settings' ? 'page' : undefined}
              aria-label={t.settings}
            >
              <Icon name="settings" />
            </button>
          </div>
        </div>
      </header>
      {auth.phase === 'offline' && ['/settings', '/practice', '/hangar'].includes(route) && (
        <aside role="status" className="service">
          {auth.notice === 'unconfigured' ? a.setupStatus : a.offlineStatus}
        </aside>
      )}
      {auth.temporary && <aside className="service">{a.temporary}</aside>}
      {syncError && (
        <aside role="alert" className="service">
          {a.error}
        </aside>
      )}
      {store.temporary && (
        <aside role="alert" className="warning">
          {t.saveFail}
        </aside>
      )}
      {practice ? (
        <Practice key={generation} paused={modal} />
      ) : route === '/settings' ? (
        <Settings />
      ) : route === '/hangar' ? (
        <Hangar />
      ) : (
        <Screen path={route} key={auth.generation + url} />
      )}
      {identity.emulated && <aside className="accountBanner">{a.demo}</aside>}
      {modal && <NewPractice close={() => show(false)} />}
    </Context.Provider>
  );
}
const action = consumeAction();
void identity.start(action);
const store = await LocalSession.open();
createRoot(document.getElementById('root')!).render(<App store={store} />);
