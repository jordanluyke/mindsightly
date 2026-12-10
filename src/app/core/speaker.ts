import { InjectionToken, Service, inject } from '@angular/core';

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

@Service()
export class WebSpeaker implements Speaker {
  private context: AudioContext | null = null;

  prepare(): void {
    this.ensureContext();
    this.primeSpeech();
  }

  resume(): Promise<void> {
    const context = this.context;
    if (!context || context.state === 'running') return Promise.resolve();
    return context.resume().then(() => undefined);
  }

  speak(text: string): void {
    const synth = globalThis.speechSynthesis;
    if (!synth) return;
    // Safari drops speak() when cancel() runs in the same turn. Stop speech from
    // the deal or end gesture, then speak on a later tap.
    if (synth.paused) synth.resume();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'en-US';
    synth.speak(utterance);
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

  private primeSpeech(): void {
    const synth = globalThis.speechSynthesis;
    if (!synth) return;
    // Reading the list starts the iOS voice load before the first answer.
    synth.getVoices();
    const utterance = new SpeechSynthesisUtterance(' ');
    utterance.volume = 0;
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
