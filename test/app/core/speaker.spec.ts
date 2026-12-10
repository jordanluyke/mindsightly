import { WebSpeaker } from '@/app/core/speaker';

class FakeUtterance {
  lang = '';
  volume = 1;

  constructor(public text = '') {}
}

class FakeSynth {
  paused = false;
  spoken: FakeUtterance[] = [];
  cancels = 0;
  resumes = 0;
  voiceReads = 0;

  getVoices(): SpeechSynthesisVoice[] {
    this.voiceReads += 1;
    return [];
  }

  cancel(): void {
    this.cancels += 1;
  }

  resume(): void {
    this.resumes += 1;
    this.paused = false;
  }

  speak(utterance: FakeUtterance): void {
    this.spoken.push(utterance);
  }
}

describe('WebSpeaker', () => {
  let synth: FakeSynth;
  let speaker: WebSpeaker;
  let restore: () => void;

  beforeEach(() => {
    synth = new FakeSynth();
    restore = installSynth(synth);
    speaker = new WebSpeaker();
  });

  afterEach(() => {
    restore();
  });

  it('speaks an answer without canceling in that turn', () => {
    speaker.speak('red triangle');

    expect(synth.cancels).toBe(0);
    expect(synth.resumes).toBe(0);
    expect(synth.spoken.map((utterance) => utterance.text)).toEqual(['red triangle']);
    expect(synth.spoken[0]?.lang).toBe('en-US');
  });

  it('resumes a paused synth and then speaks', () => {
    synth.paused = true;

    speaker.speak('blue circle');

    expect(synth.resumes).toBe(1);
    expect(synth.paused).toBe(false);
    expect(synth.spoken.map((utterance) => utterance.text)).toEqual(['blue circle']);
  });

  it('primes silent speech and asks iOS for playback during start', () => {
    const session = { type: 'auto' };
    const nav = globalThis.navigator as Navigator & { audioSession?: { type: string } };
    const previous = nav.audioSession;
    nav.audioSession = session;
    try {
      speaker.prepare();
      expect(session.type).toBe('playback');
      expect(synth.voiceReads).toBe(1);
      expect(synth.spoken.map((utterance) => utterance.text)).toEqual([' ']);
      expect(synth.spoken[0]?.volume).toBe(0);
    } finally {
      if (previous) nav.audioSession = previous;
      else delete nav.audioSession;
    }
  });
});

function installSynth(synth: FakeSynth): () => void {
  const previous = {
    speechSynthesis: Object.getOwnPropertyDescriptor(globalThis, 'speechSynthesis'),
    SpeechSynthesisUtterance: Object.getOwnPropertyDescriptor(
      globalThis,
      'SpeechSynthesisUtterance',
    ),
    AudioContext: Object.getOwnPropertyDescriptor(globalThis, 'AudioContext'),
    webkitAudioContext: Object.getOwnPropertyDescriptor(globalThis, 'webkitAudioContext'),
  };
  define('speechSynthesis', synth);
  define('SpeechSynthesisUtterance', FakeUtterance);
  define('AudioContext', undefined);
  define('webkitAudioContext', undefined);
  return () => {
    restore('speechSynthesis', previous.speechSynthesis);
    restore('SpeechSynthesisUtterance', previous.SpeechSynthesisUtterance);
    restore('AudioContext', previous.AudioContext);
    restore('webkitAudioContext', previous.webkitAudioContext);
  };
}

function define(key: string, value: unknown): void {
  Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
}

function restore(key: string, descriptor: PropertyDescriptor | undefined): void {
  if (descriptor) Object.defineProperty(globalThis, key, descriptor);
  else delete (globalThis as Record<string, unknown>)[key];
}
