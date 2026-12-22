const SOUND_MUTE_KEY = 'safar_sound_muted_v1';

// Warm celebratory major-9th bell arpeggio (Hz)
export const CONGO_CHORD_NOTES = [523.25, 659.25, 783.99, 987.77, 1174.66, 1567.98] as const;

let sharedCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedCtx) {
    sharedCtx = new Ctx();
  }
  return sharedCtx;
}

export function isCelebrationSoundMuted(): boolean {
  try {
    return window.localStorage.getItem(SOUND_MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setCelebrationSoundMuted(muted: boolean): void {
  try {
    if (muted) {
      window.localStorage.setItem(SOUND_MUTE_KEY, '1');
    } else {
      window.localStorage.removeItem(SOUND_MUTE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

/**
 * Unlocks the Web Audio context during a user gesture (safe no-op if unavailable).
 */
export function unlockCelebrationAudio(): void {
  const ctx = getAudioContext();
  if (ctx && ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
}

/**
 * Plays a rich, joyful congratulatory sound effect (warm harmonic chime arpeggio,
 * celebratory bell shimmer, and soft sparkling applause-like pop texture) using Web Audio API.
 */
export function playDonationCongoSound(options?: { force?: boolean }): boolean {
  if (!options?.force && isCelebrationSoundMuted()) {
    return false;
  }

  const ctx = getAudioContext();
  if (!ctx) return false;

  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }

  const now = ctx.currentTime + 0.02;

  // Master compressor/gain so peaks stay smooth and warm on phone speakers
  const master = ctx.createGain();
  master.gain.setValueAtTime(0.001, now);
  master.gain.exponentialRampToValueAtTime(0.32, now + 0.03);
  master.gain.exponentialRampToValueAtTime(0.001, now + 2.35);
  master.connect(ctx.destination);

  // 1) Warm low celebratory thump / heartbeat kick
  const bassOsc = ctx.createOscillator();
  const bassGain = ctx.createGain();
  bassOsc.type = 'sine';
  bassOsc.frequency.setValueAtTime(140, now);
  bassOsc.frequency.exponentialRampToValueAtTime(58, now + 0.16);
  bassGain.gain.setValueAtTime(0.5, now);
  bassGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
  bassOsc.connect(bassGain);
  bassGain.connect(master);
  bassOsc.start(now);
  bassOsc.stop(now + 0.28);

  // 2) Ascending golden bell arpeggio (congratulations fanfare)
  CONGO_CHORD_NOTES.forEach((freq, idx) => {
    const start = now + idx * 0.075;
    const osc = ctx.createOscillator();
    const overtone = ctx.createOscillator();
    const noteGain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, start);

    overtone.type = 'sine';
    overtone.frequency.setValueAtTime(freq * 2, start);

    const overtoneGain = ctx.createGain();
    overtoneGain.gain.setValueAtTime(0.18, start);
    overtoneGain.gain.exponentialRampToValueAtTime(0.001, start + 0.55);

    noteGain.gain.setValueAtTime(0.001, start);
    noteGain.gain.linearRampToValueAtTime(idx === CONGO_CHORD_NOTES.length - 1 ? 0.34 : 0.24, start + 0.02);
    noteGain.gain.exponentialRampToValueAtTime(0.001, start + (idx === CONGO_CHORD_NOTES.length - 1 ? 1.55 : 0.95));

    osc.connect(noteGain);
    overtone.connect(overtoneGain);
    overtoneGain.connect(noteGain);
    noteGain.connect(master);

    osc.start(start);
    overtone.start(start);
    osc.stop(start + 1.65);
    overtone.stop(start + 1.65);
  });

  // 3) Soft golden confetti sparkle bursts (bandpassed white noise)
  const sparkleCount = 5;
  const bufferLen = Math.floor(ctx.sampleRate * 0.09);
  const noiseBuffer = ctx.createBuffer(1, bufferLen, ctx.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0; i < bufferLen; i++) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / bufferLen);
  }

  for (let i = 0; i < sparkleCount; i++) {
    const t = now + 0.14 + i * 0.09;
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(3200 + i * 650, t);
    filter.Q.setValueAtTime(3.2, t);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.14, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.085);

    noise.connect(filter);
    filter.connect(g);
    g.connect(master);
    noise.start(t);
    noise.stop(t + 0.09);
  }

  // 4) Soft shimmering chord tail (C5 + G5 + E6)
  [523.25, 783.99, 1318.51].forEach((freq) => {
    const t = now + 0.42;
    const pad = ctx.createOscillator();
    const g = ctx.createGain();
    pad.type = 'sine';
    pad.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.1, t + 0.14);
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.8);
    pad.connect(g);
    g.connect(master);
    pad.start(t);
    pad.stop(t + 1.85);
  });

  return true;
}
