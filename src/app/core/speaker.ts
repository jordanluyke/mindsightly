import { InjectionToken, Service, inject } from '@angular/core';
import { COLORS, SHAPES, describeTarget } from '@/app/lib/target';

export interface Speaker {
  /** Create the audio context synchronously. Call this inside the user-gesture stack. */
  prepare(): void;
  resume(): Promise<void>;
  speak(text: string): void;
  cue(): void;
  cancel(): void;
}

export const SPEAKER = new InjectionToken<Speaker>('SPEAKER', {
  factory: () => inject(WebSpeaker),
});

interface AudioSession {
  type: string;
}

type AudioContextCtor = new () => AudioContext;

const ANSWERS = COLORS.flatMap((color) =>
  SHAPES.map((shape) => describeTarget({ shape, color: color.id, hex: color.hex })),
);
const ANSWER_SET = new Set(ANSWERS);

@Service()
export class WebSpeaker implements Speaker {
  private context: AudioContext | null = null;
  private clips = new Map<string, AudioBuffer>();
  private loads = new Map<string, Promise<AudioBuffer | null>>();
  private voice: AudioBufferSourceNode | null = null;
  private utterance: SpeechSynthesisUtterance | null = null;
  private speechId = 0;

  prepare(): void {
    this.ensureContext();
    this.loadAnswers();
  }

  resume(): Promise<void> {
    const context = this.context;
    if (!context || context.state === 'running') return Promise.resolve();
    return context.resume().then(() => undefined);
  }

  speak(text: string): void {
    const id = ++this.speechId;
    this.ensureContext();
    const context = this.context;
    if (!context) {
      this.speakWithSynth(text);
      return;
    }
    // The tap may be the first moment the phone will resume audio.
    if (context.state === 'suspended') void context.resume();
    const cached = this.clips.get(text);
    if (cached) {
      this.playBuffer(context, cached);
      return;
    }
    void this.loadClip(text).then((buffer) => {
      if (id !== this.speechId || this.context !== context) return;
      if (!buffer) {
        this.speakWithSynth(text);
        return;
      }
      this.playBuffer(context, buffer);
    });
  }

  cue(): void {
    const context = this.context;
    if (!context) return;
    try {
      const now = context.currentTime;
      const osc = context.createOscillator();
      const gain = context.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.05, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
      osc.connect(gain);
      gain.connect(context.destination);
      osc.start(now);
      osc.stop(now + 0.13);
    } catch {
      // A missed cue still leaves the shape on screen.
    }
  }

  cancel(): void {
    this.speechId += 1;
    this.stopVoice();
    globalThis.speechSynthesis?.cancel();
  }

  private ensureContext(): void {
    usePlaybackSession();
    if (this.context && this.context.state !== 'closed') return;
    const Ctor = audioContextCtor();
    if (!Ctor) return;
    const context = new Ctor();
    this.context = context;
    playSilence(context);
  }

  private loadAnswers(): void {
    for (const phrase of ANSWERS) void this.loadClip(phrase);
  }

  private loadClip(phrase: string): Promise<AudioBuffer | null> {
    const pending = this.loads.get(phrase);
    if (pending) return pending;
    const context = this.context;
    if (!context || !ANSWER_SET.has(phrase)) return Promise.resolve(null);
    const request = Promise.resolve()
      .then(() => fetch(clipUrl(phrase)))
      .then((response) => {
        if (!response.ok) throw new Error('missing voice');
        return response.arrayBuffer();
      })
      .then((bytes) => context.decodeAudioData(bytes.slice(0)))
      .then((buffer) => {
        this.clips.set(phrase, buffer);
        return buffer;
      })
      .catch(() => null);
    this.loads.set(phrase, request);
    return request;
  }

  private playBuffer(context: AudioContext, buffer: AudioBuffer): void {
    this.stopVoice();
    try {
      const source = context.createBufferSource();
      const gain = context.createGain();
      gain.gain.value = 1;
      source.buffer = buffer;
      source.connect(gain);
      gain.connect(context.destination);
      source.onended = () => {
        if (this.voice === source) this.voice = null;
      };
      source.start();
      this.voice = source;
    } catch {
      // A missed word still leaves the answer on screen.
    }
  }

  private stopVoice(): void {
    const source = this.voice;
    this.voice = null;
    if (!source) return;
    source.onended = null;
    try {
      source.stop();
    } catch {
      // The clip can already be finished.
    }
  }

  private speakWithSynth(text: string): void {
    const synth = globalThis.speechSynthesis;
    if (!synth) return;
    // Safari drops speak() when cancel() runs in the same turn.
    if (synth.paused) synth.resume();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'en-US';
    const voice = synth.getVoices().find((item) => item.lang.toLowerCase().startsWith('en'));
    if (voice) utterance.voice = voice;
    // Keep the utterance alive. Mobile Safari collects it before it starts.
    this.utterance = utterance;
    synth.speak(utterance);
  }
}

function usePlaybackSession(): void {
  const nav = globalThis.navigator as (Navigator & { audioSession?: AudioSession }) | undefined;
  const session = nav?.audioSession;
  if (!session || session.type === 'playback') return;
  try {
    session.type = 'playback';
  } catch {
    // A missing or rejected session must not block the start gesture.
  }
}

function audioContextCtor(): AudioContextCtor | null {
  const scope = globalThis as typeof globalThis & { webkitAudioContext?: AudioContextCtor };
  if (typeof scope.AudioContext === 'function') return scope.AudioContext;
  if (typeof scope.webkitAudioContext === 'function') return scope.webkitAudioContext;
  return null;
}

function playSilence(context: AudioContext): void {
  try {
    const buffer = context.createBuffer(1, 1, context.sampleRate);
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(context.destination);
    source.start();
  } catch {
    // Unlock is best-effort. resume() still runs from the gesture.
  }
}

function clipUrl(phrase: string): string {
  const file = `voice/${phrase.replace(' ', '-')}.wav`;
  const href = document.querySelector('base')?.href;
  const url = new URL(file, href || 'http://local/');
  const build = document.documentElement.dataset['build'] ?? '';
  // iOS keeps a cached copy, including a cached miss, until the URL changes.
  if (/^\d{14}$/.test(build)) url.searchParams.set('b', build);
  if (!href) return `/${file}${url.search}`;
  return url.href;
}
