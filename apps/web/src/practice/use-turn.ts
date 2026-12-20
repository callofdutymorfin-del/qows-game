import { useCallback, useEffect, useRef, useState } from 'react';
import { activeSeat } from '@qows/sim';
import type { Action, Fire, MatchState } from '@qows/contracts';
import { useUI } from '../common.js';
import { botResponse, takeTurn, type Playback } from './session.js';
import type { Plan } from './bot.js';
import { playAudio } from './audio.js';

export function useTurn(paused: boolean) {
  const { data, store } = useUI();
  const { match, settings, pending } = data;
  const [play, setPlay] = useState<Playback | null>(null);
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);
  const [error, setError] = useState<'invalid' | 'conflict' | 'botError' | null>(null);
  const [attempt, retry] = useState(0);
  const actor = activeSeat(match);
  const ready = !busy && !play && !pending && !data.handover && !match.result;
  const submit = useCallback(
    async (expected: MatchState, action: Action, plan?: Plan) => {
      if (locked.current) return;
      locked.current = true;
      setBusy(true);
      setError(null);
      try {
        let playback: Omit<Playback, 'start'> | undefined;
        const saved = await store.commit((current) => {
          if (current.match !== expected) return null;
          const outcome = takeTurn(
            current,
            action.type === 'fire' && !plan ? current.aims[activeSeat(expected)]! : action,
            plan,
          );
          playback = outcome.playback;
          return outcome.next;
        });
        if (!saved) setError('conflict');
        else if (playback && playback.duration) setPlay({ ...playback, start: performance.now() });
      } catch {
        setError('invalid');
      } finally {
        locked.current = false;
        setBusy(false);
      }
    },
    [store],
  );

  useEffect(() => {
    if (!play) return;
    if (match !== play.after || settings.reduced) {
      setPlay(null);
      return;
    }
    const timeout = setTimeout(
      () => setPlay(null),
      Math.max(0, play.start + play.duration - performance.now()),
    );
    return () => clearTimeout(timeout);
  }, [play, match, settings.reduced]);
  useEffect(() => {
    if (play) return playAudio(play, settings);
    return undefined;
  }, [play, settings]);
  useEffect(() => {
    if (!error || error === 'botError') return;
    const timer = setTimeout(() => setError(null), 2200);
    return () => clearTimeout(timer);
  }, [error]);

  useEffect(() => {
    if (!pending || paused || busy || play || error === 'botError') return;
    const abort = new AbortController();
    const { signal } = abort;
    async function think() {
      await store.refresh();
      if (signal.aborted || store.snapshot().match !== match) return;
      const [plan] = await Promise.all([
        botResponse({ ...match, rngState: 0, seed: 0 }, data.difficulty, data.bot, signal),
        new Promise((resolve) => setTimeout(resolve, 620)),
      ]);
      if (!signal.aborted) await submit(match, plan.fire, plan);
    }
    async function run() {
      try {
        if (navigator.locks) await navigator.locks.request('qows-local-bot', { signal }, think);
        else await think();
      } catch {
        if (!signal.aborted) setError('botError');
      }
    }
    void run();
    return () => abort.abort();
  }, [
    attempt,
    match,
    data.bot,
    data.difficulty,
    store,
    pending,
    paused,
    busy,
    play,
    submit,
    error,
  ]);
  function aim(edit: (fire: Fire) => Fire) {
    if (!ready || locked.current) return;
    void store.commit((current) => {
      if (current.match !== match) return null;
      const next = { ...current, aims: [...current.aims] as typeof current.aims };
      next.aims[actor] = edit(current.aims[actor]!);
      return next;
    });
  }
  return {
    ready,
    play,
    busy,
    actor,
    aim,
    error,
    retry: () => {
      setError(null);
      retry((n) => n + 1);
    },
    act: (action: Action) => {
      if (ready) void submit(match, action);
    },
  };
}
