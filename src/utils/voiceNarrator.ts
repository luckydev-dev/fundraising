export type VoiceName = 'Charon' | 'Kore' | 'Puck' | 'Fenrir' | 'Zephyr';

export interface VoiceTrack {
  id: string;
  label: string;
  text: string;
  style?: string;
  voice?: VoiceName;
}

export type VoiceState = {
  activeId: string | null;
  status: 'idle' | 'loading' | 'playing' | 'error';
  error: string | null;
};

type Listener = (state: VoiceState) => void;

const AUDIO_CACHE = new Map<string, string>(); // key -> data URL
const LISTENERS = new Set<Listener>();
let currentAudio: HTMLAudioElement | null = null;
let currentAbort: AbortController | null = null;

let state: VoiceState = {
  activeId: null,
  status: 'idle',
  error: null,
};

const VOICE_PREF_KEY = 'safar_narrator_voice_v1';

export const VOICE_OPTIONS: { id: VoiceName; label: string; vibe: string }[] = [
  { id: 'Charon', label: 'Charon', vibe: 'Warm & calm narrator' },
  { id: 'Kore', label: 'Kore', vibe: 'Soft & clear storyteller' },
  { id: 'Zephyr', label: 'Zephyr', vibe: 'Gentle & reassuring' },
  { id: 'Puck', label: 'Puck', vibe: 'Friendly & energetic' },
  { id: 'Fenrir', label: 'Fenrir', vibe: 'Deep & inspiring' },
];

export function getSavedVoice(): VoiceName {
  try {
    const val = window.localStorage.getItem(VOICE_PREF_KEY) as VoiceName | null;
    if (val && VOICE_OPTIONS.some((v) => v.id === val)) {
      return val;
    }
  } catch {
    // Ignore storage errors
  }
  return 'Charon';
}

export function setSavedVoice(voice: VoiceName): void {
  try {
    window.localStorage.setItem(VOICE_PREF_KEY, voice);
  } catch {
    // Ignore storage errors
  }
}

function emit(next: VoiceState): void {
  state = next;
  LISTENERS.forEach((fn) => fn(state));
}

export function subscribeVoice(fn: Listener): () => void {
  LISTENERS.add(fn);
  fn(state);
  return () => {
    LISTENERS.delete(fn);
  };
}

export function stopVoice(): void {
  if (currentAbort) {
    currentAbort.abort();
    currentAbort = null;
  }
  if (currentAudio) {
    currentAudio.pause();
    currentAudio.currentTime = 0;
    currentAudio = null;
  }
  emit({ activeId: null, status: 'idle', error: null });
}

export async function toggleVoiceTrack(track: VoiceTrack): Promise<void> {
  // Clicking the currently playing or loading track stops it cleanly
  if (state.activeId === track.id && (state.status === 'playing' || state.status === 'loading')) {
    stopVoice();
    return;
  }

  stopVoice();

  const voice = track.voice || getSavedVoice();
  const style =
    track.style ||
    'Warm, heartfelt Indian storyteller speaking natural Hinglish, calm studio condenser voice, clear and genuine emotion, steady natural pace';
  const cacheKey = `${voice}|${style}|${track.text}`;

  emit({ activeId: track.id, status: 'loading', error: null });

  try {
    let dataUrl = AUDIO_CACHE.get(cacheKey);

    if (!dataUrl) {
      const controller = new AbortController();
      currentAbort = controller;

      const resp = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: track.text,
          style,
          voice,
        }),
        signal: controller.signal,
      });

      const payload = (await resp.json().catch(() => ({}))) as {
        audioBase64?: string;
        mimeType?: string;
        error?: string;
      };

      if (!resp.ok || !payload.audioBase64) {
        throw new Error(payload.error || 'Voice generate nahi ho paayi.');
      }

      const mime = payload.mimeType || 'audio/wav';
      dataUrl = `data:${mime};base64,${payload.audioBase64}`;
      AUDIO_CACHE.set(cacheKey, dataUrl);
      currentAbort = null;
    }

    const audio = new Audio(dataUrl);
    audio.preload = 'auto';
    currentAudio = audio;

    audio.onended = () => {
      if (currentAudio === audio) {
        currentAudio = null;
        emit({ activeId: null, status: 'idle', error: null });
      }
    };
    audio.onerror = () => {
      if (currentAudio === audio) {
        currentAudio = null;
        emit({ activeId: track.id, status: 'error', error: 'Audio play nahi ho paaya.' });
      }
    };

    await audio.play();
    emit({ activeId: track.id, status: 'playing', error: null });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return;
    }
    const message = err instanceof Error ? err.message : 'Voice abhi available nahi hai.';
    emit({ activeId: track.id, status: 'error', error: message });
  }
}

/**
 * Natural Hinglish scripts tailored for professional studio TTS narration.
 */
export const VOICE_SCRIPTS = {
  welcome: (day: number, totalDays: number, raised: number, target: number) =>
    `Namaste dost. Welcome to 60 Din Ka Safar. Aaj day ${day} hai ${totalDays} mein se, aur ab tak ₹${raised.toLocaleString('en-IN')} jama ho chuke hain ₹${target.toLocaleString('en-IN')} ke goal mein. Chahe ek rupiya ho ya sau rupiya, aapka har chhota sa saath dil se maayne rakhta hai. Niche UPI se seedha support kar sakte ho. Shukriya yahan aane ke liye.`,
  donateGuide: (amount: string) =>
    `Support karna bahut aasaan hai. Apna amount chuno, jaise ${amount} rupaye, aur Donate via UPI button dabao. QR scan karke ya apni UPI app se pay karo, aur payment ke baad neeche apna Reference ID aur naam daal kar submit kar do. Zero fee, seedha direct support.`,
  firstDonor: (name: string, amount: number) =>
    `Har bade safar ki shuruat ek pehle bharose se hoti hai. Dil se shukriya ${name} bhai ko, jinhone sabse pehle ${amount} rupaye bhej kar is safar ka pehla kadam rakha. Ye jagah hamesha aapke naam rahegi.`,
  story: (storyText: string) =>
    `Chaliye dil se batata hoon ye safar kyun shuru kiya. ${storyText}`,
  thankYou: (name: string, amount: number) => {
    const first = name.trim().split(' ')[0] || 'dost';
    return `Dil se shukriya ${first}! Aapka ${amount} rupaye ka support aur reference ID save ho gaya hai. Jaise hi main verify karunga, aapka naam seedha leaderboard par aur live total mein chamkega. Is safar ka hissa banne ke liye bahut bahut dhanyavaad.`;
  },
};
