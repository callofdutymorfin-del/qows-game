import type { Playback, Preferences } from './session.js';

let audio: AudioContext | undefined;
export function unlockSound() {
  if (!window.AudioContext) return;
  audio ??= new AudioContext();
  if (audio.state === 'suspended') void audio.resume().catch(() => {});
}
function tone(
  hz: number,
  end: number,
  seconds: number,
  volume: number,
  type: OscillatorType = 'sine',
) {
  if (!audio || audio.state !== 'running' || document.hidden) return;
  const t = audio.currentTime;
  const gain = audio.createGain(),
    osc = audio.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(hz, t);
  osc.frequency.exponentialRampToValueAtTime(end, t + seconds);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.linearRampToValueAtTime(volume + 0.0001, t + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
  osc.connect(gain);
  gain.connect(audio.destination);
  osc.start(t);
  osc.stop(t + seconds);
  osc.onended = () => {
    osc.disconnect();
    gain.disconnect();
  };
}
export function playAudio(play: Playback, settings: Preferences) {
  if (settings.mute) return;
  const volume = settings.volume * settings.effects;
  const timers: number[] = [];
  function at(ms: number, fn: () => void) {
    const remaining = ms + play.start - performance.now();
    if (remaining >= -60) timers.push(window.setTimeout(fn, Math.max(0, remaining)));
  }
  if (play.moveMs) at(0, () => tone(65, 42, 0.17, 0.22 * volume, 'triangle'));
  if (play.volley) {
    at(play.moveMs, () => {
      tone(790, 220, 0.065, 0.3 * volume, 'triangle');
      tone(160, 28, 0.32, volume);
    });
    let last = -100;
    for (const b of play.volley.blasts) {
      const ms =
        play.moveMs +
        (b.tickIndex * (play.duration - play.moveMs - 420)) / (play.volley.lastTickIndex + 1);
      if (ms - last < 80) continue;
      last = ms;
      at(ms, () => {
        if (b.hits.some((h) => h.armorLoss)) tone(1600, 540, 0.12, 0.34 * volume, 'triangle');
        tone(100, 29, 0.46, volume * (1 - Math.abs(b.x - 600) / 1500));
      });
      if (b.edits.length) at(ms + 85, () => tone(92, 30, 0.19, 0.12 * volume, 'sawtooth'));
    }
  }
  if (play.after.result)
    [294, 440, 587].forEach((hz, i) =>
      at(play.duration - 390 + i * 120, () => tone(hz, hz, 0.23, volume * 0.28)),
    );
  return () => timers.forEach((timer) => clearTimeout(timer));
}
