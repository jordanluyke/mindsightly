import { WebSpeaker } from '@/app/core/speaker';

class FakeUtterance {
  lang = '';
  volume = 1;
  voice: SpeechSynthesisVoice | null = null;

  constructor(public text = '') {}
}

class FakeSynth {
  paused = false;
  spoken: FakeUtterance[] = [];
  cancels = 0;
  resumes = 0;
  voices: SpeechSynthesisVoice[] = [];

  getVoices(): SpeechSynthesisVoice[] {
    return this.voices;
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

class Decoded {
  constructor(readonly bytes: number) {}
}

class FakeGain {
  gain = { value: 1 };

  connect(node: unknown): unknown {
    return node;
  }
}

class FakeSource {
  buffer: unknown = null;
  started = false;
  stopped = false;
  onended: (() => void) | null = null;

  connect(node: unknown): unknown {
    return node;
  }

  start(): void {
    this.started = true;
  }

  stop(): void {
    if (this.stopped) throw new Error('stopped');
    this.stopped = true;
  }
}

class FakeContext {
  static latest: FakeContext | null = null;

  state: AudioContextState = 'running';
  sampleRate = 22050;
  currentTime = 0;
  destination = {};
  resumes = 0;
  sources: FakeSource[] = [];

  constructor() {
    FakeContext.latest = this;
  }

  resume(): Promise<void> {
    this.resumes += 1;
    this.state = 'running';
    return Promise.resolve();
  }

  createBuffer(): { length: number } {
    return { length: 1 };
  }

  createBufferSource(): FakeSource {
    const source = new FakeSource();
    this.sources.push(source);
    return source;
  }

  createGain(): FakeGain {
    return new FakeGain();
  }

  decodeAudioData(bytes: ArrayBuffer): Promise<Decoded> {
    return Promise.resolve(new Decoded(bytes.byteLength));
  }
}

describe('WebSpeaker', () => {
  let synth: FakeSynth;
  let speaker: WebSpeaker;
  let restore: () => void;
  let fetches: string[];

  beforeEach(() => {
    synth = new FakeSynth();
    fetches = [];
    FakeContext.latest = null;
    delete document.documentElement.dataset['build'];
    restore = install({
      synth,
      AudioContext: undefined,
      fetch: () => Promise.reject(new Error('unexpected fetch')),
    });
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

  it('keeps an English voice on the fallback utterance', () => {
    const voice = { lang: 'en-US', name: 'Samantha' } as SpeechSynthesisVoice;
    synth.voices = [voice];

    speaker.speak('yellow square');

    expect(synth.spoken[0]?.voice).toBe(voice);
  });

  it('asks iOS for playback during start', () => {
    const session = { type: 'auto' };
    const nav = globalThis.navigator as Navigator & { audioSession?: { type: string } };
    const previous = nav.audioSession;
    nav.audioSession = session;
    try {
      speaker.prepare();
      expect(session.type).toBe('playback');
      expect(synth.spoken).toEqual([]);
      expect(fetches).toEqual([]);
    } finally {
      if (previous) nav.audioSession = previous;
      else delete nav.audioSession;
    }
  });

  it('plays a decoded answer on the audio context', async () => {
    useContext(synth, fetches);
    speaker = new WebSpeaker();
    speaker.prepare();
    await settle();

    speaker.speak('red triangle');

    const context = FakeContext.latest;
    expect(context).not.toBeNull();
    expect(voiceClips(context!).map((source) => source.buffer)).toEqual([expect.any(Decoded)]);
    expect(synth.spoken).toEqual([]);
    expect(fetches.map((url) => url.slice(url.lastIndexOf('/') + 1)).sort()).toEqual([
      'blue-circle.wav',
      'blue-square.wav',
      'blue-triangle.wav',
      'red-circle.wav',
      'red-square.wav',
      'red-triangle.wav',
      'yellow-circle.wav',
      'yellow-square.wav',
      'yellow-triangle.wav',
    ]);
  });

  it('adds the build id to voice clips so iOS fetches the new files', async () => {
    document.documentElement.dataset['build'] = '20261210080700';
    useContext(synth, fetches);
    speaker = new WebSpeaker();
    speaker.prepare();
    await settle();

    expect(fetches.every((url) => url.includes('b=20261210080700'))).toBe(true);
  });

  it('resumes a suspended context before the answer', async () => {
    useContext(synth, fetches);
    speaker = new WebSpeaker();
    speaker.prepare();
    await settle();
    const context = FakeContext.latest!;
    context.state = 'suspended';

    speaker.speak('blue circle');

    expect(context.resumes).toBe(1);
    expect(voiceClips(context).some((source) => source.started)).toBe(true);
  });

  it('stops the answer clip', async () => {
    useContext(synth, fetches);
    speaker = new WebSpeaker();
    speaker.prepare();
    await settle();
    speaker.speak('yellow square');
    const clip = voiceClips(FakeContext.latest!).at(-1);

    speaker.cancel();

    expect(clip?.stopped).toBe(true);
  });

  it('does not play a clip that was canceled while loading', async () => {
    const pending: Array<(response: Response) => void> = [];
    useContext(
      synth,
      fetches,
      () =>
        new Promise((resolve) => {
          pending.push(resolve);
        }),
    );
    speaker = new WebSpeaker();
    speaker.prepare();
    speaker.speak('red triangle');
    speaker.cancel();
    for (const resolve of pending) resolve(clipResponse());
    await settle();

    expect(voiceClips(FakeContext.latest!)).toEqual([]);
    expect(synth.spoken).toEqual([]);
  });

  it('falls back to speech when the clip is missing', async () => {
    useContext(synth, fetches, () => Promise.resolve(missingClip()));
    speaker = new WebSpeaker();
    speaker.prepare();
    await settle();

    speaker.speak('red triangle');
    await settle();

    expect(voiceClips(FakeContext.latest!)).toEqual([]);
    expect(synth.cancels).toBe(0);
    expect(synth.spoken.map((utterance) => utterance.text)).toEqual(['red triangle']);
  });
});

function useContext(
  synth: FakeSynth,
  fetches: string[],
  fetchImpl?: (url: string) => Promise<Response>,
): void {
  install({
    synth,
    AudioContext: FakeContext,
    fetch: (url: string) => {
      fetches.push(url);
      if (fetchImpl) return fetchImpl(url);
      return Promise.resolve(clipResponse());
    },
  });
}

function clipResponse(): Response {
  return {
    ok: true,
    arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)),
  } as Response;
}

function missingClip(): Response {
  return {
    ok: false,
    arrayBuffer: () => Promise.resolve(new ArrayBuffer(0)),
  } as Response;
}

async function settle(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

function voiceClips(context: FakeContext): FakeSource[] {
  return context.sources.filter((source) => source.buffer instanceof Decoded && source.started);
}

function install(options: {
  synth: FakeSynth;
  AudioContext: typeof FakeContext | undefined;
  fetch: (url: string) => Promise<Response>;
}): () => void {
  const previous = {
    speechSynthesis: Object.getOwnPropertyDescriptor(globalThis, 'speechSynthesis'),
    SpeechSynthesisUtterance: Object.getOwnPropertyDescriptor(
      globalThis,
      'SpeechSynthesisUtterance',
    ),
    AudioContext: Object.getOwnPropertyDescriptor(globalThis, 'AudioContext'),
    webkitAudioContext: Object.getOwnPropertyDescriptor(globalThis, 'webkitAudioContext'),
    fetch: Object.getOwnPropertyDescriptor(globalThis, 'fetch'),
  };
  define('speechSynthesis', options.synth);
  define('SpeechSynthesisUtterance', FakeUtterance);
  define('AudioContext', options.AudioContext);
  define('webkitAudioContext', undefined);
  define('fetch', (input: string) => options.fetch(String(input)));
  return () => {
    restore('speechSynthesis', previous.speechSynthesis);
    restore('SpeechSynthesisUtterance', previous.SpeechSynthesisUtterance);
    restore('AudioContext', previous.AudioContext);
    restore('webkitAudioContext', previous.webkitAudioContext);
    restore('fetch', previous.fetch);
  };
}

function define(key: string, value: unknown): void {
  Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
}

function restore(key: string, descriptor: PropertyDescriptor | undefined): void {
  if (descriptor) Object.defineProperty(globalThis, key, descriptor);
  else delete (globalThis as Record<string, unknown>)[key];
}
