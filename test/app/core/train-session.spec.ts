import { TestBed } from '@angular/core/testing';
import { RANDOM } from '@/app/core/random';
import { SPEAKER, type Speaker } from '@/app/core/speaker';
import { TrainSession } from '@/app/core/train-session';

class FakeSpeaker implements Speaker {
  calls: string[] = [];
  spoken: string[] = [];

  prepare(): void {
    this.calls.push('prepare');
  }

  resume(): Promise<void> {
    this.calls.push('resume');
    return Promise.resolve();
  }

  speak(text: string): void {
    this.spoken.push(text);
    this.calls.push('speak');
  }

  cue(): void {
    this.calls.push('cue');
  }

  cancel(): void {
    this.calls.push('cancel');
  }
}

describe('TrainSession', () => {
  let speaker: FakeSpeaker;
  let values: number[];
  let session: TrainSession;

  beforeEach(() => {
    speaker = new FakeSpeaker();
    values = [0, 0];
    TestBed.configureTestingModule({
      providers: [
        TrainSession,
        { provide: SPEAKER, useValue: speaker },
        {
          provide: RANDOM,
          useValue: () => values.shift() ?? 0,
        },
      ],
    });
    session = TestBed.inject(TrainSession);
  });

  afterEach(() => {
    session.end();
  });

  it('deals a hidden target from the start gesture', () => {
    session.start();
    expect(speaker.calls.slice(0, 4)).toEqual(['prepare', 'resume', 'cancel', 'cue']);
    expect(speaker.spoken).toEqual([]);
    expect(session.phase()).toBe('trial');
    expect(session.revealed()).toBe(false);
    expect(session.answer()).toBe('');
    expect(session.target()).toEqual({ shape: 'triangle', color: 'red', hex: '#ff2b2b' });
  });

  it('speaks the current target and leaves it up', () => {
    session.start();
    session.advance();
    expect(session.revealed()).toBe(true);
    expect(session.answer()).toBe('red triangle');
    expect(speaker.spoken).toEqual(['red triangle']);
    expect(session.target()).toEqual({ shape: 'triangle', color: 'red', hex: '#ff2b2b' });
    expect(speaker.calls.filter((call) => call === 'cue')).toHaveLength(1);
  });

  it('can deal the same target again', () => {
    session.start();
    session.advance();
    session.advance();
    expect(session.revealed()).toBe(false);
    expect(session.answer()).toBe('');
    expect(session.target()).toEqual({ shape: 'triangle', color: 'red', hex: '#ff2b2b' });
    expect(speaker.calls).toEqual(['prepare', 'resume', 'cancel', 'cue', 'speak', 'cancel', 'cue']);
  });

  it('deals a new target after the answer has been spoken', () => {
    values = [0, 0, 0.9, 0.9];
    session.start();
    session.advance();
    session.advance();
    expect(session.revealed()).toBe(false);
    expect(session.target()).toEqual({ shape: 'square', color: 'yellow', hex: '#ffe14a' });
    expect(speaker.spoken).toEqual(['red triangle']);
  });

  it('ignores advance before the session starts', () => {
    session.advance();
    expect(session.phase()).toBe('intro');
    expect(speaker.calls).toEqual([]);
  });

  it('returns to the intro and stops speech', () => {
    session.start();
    session.advance();
    session.end();
    expect(session.phase()).toBe('intro');
    expect(session.target()).toBeNull();
    expect(session.revealed()).toBe(false);
    expect(session.answer()).toBe('');
    expect(speaker.calls.at(-1)).toBe('cancel');
  });
});
