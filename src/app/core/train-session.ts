import { Service, computed, inject, signal } from '@angular/core';
import { RANDOM } from '@/app/core/random';
import { SPEAKER } from '@/app/core/speaker';
import { describeTarget, pickTarget, type Target } from '@/app/lib/target';

type Phase = 'intro' | 'countdown' | 'trial';

const COUNTDOWN_FROM = 3;
const COUNTDOWN_STEP_MS = 1000;

interface WakeLock {
  release(): Promise<void>;
}

@Service()
export class TrainSession {
  private readonly speaker = inject(SPEAKER);
  private readonly random = inject(RANDOM);

  private readonly phaseState = signal<Phase>('intro');
  private readonly countdownState = signal<number | null>(null);
  private readonly targetState = signal<Target | null>(null);
  private readonly revealedState = signal(false);

  readonly phase = this.phaseState.asReadonly();
  readonly countdown = this.countdownState.asReadonly();
  readonly target = this.targetState.asReadonly();
  readonly revealed = this.revealedState.asReadonly();
  readonly answer = computed(() => {
    const target = this.targetState();
    if (!this.revealedState() || !target) return '';
    return describeTarget(target);
  });

  private view: Window | null = null;
  private onVisible: (() => void) | null = null;
  private wakeLock: WakeLock | null = null;
  private countdownTimer: ReturnType<typeof setInterval> | null = null;

  attach(view: Window): void {
    if (this.view === view) return;
    this.detach();
    this.view = view;
    this.onVisible = () => {
      if (view.document.visibilityState === 'visible' && this.phaseState() !== 'intro') {
        this.wakeLock = null;
        void this.acquireWakeLock();
      }
    };
    view.document.addEventListener('visibilitychange', this.onVisible);
  }

  detach(): void {
    if (this.view && this.onVisible) {
      this.view.document.removeEventListener('visibilitychange', this.onVisible);
    }
    this.view = null;
    this.onVisible = null;
  }

  /** Call from the start click so audio and speech stay on the gesture stack. */
  start(): void {
    this.speaker.prepare();
    void this.speaker.resume();
    this.beginCountdown();
    void this.acquireWakeLock();
  }

  advance(): void {
    if (this.phaseState() !== 'trial') return;
    const target = this.targetState();
    if (!target) return;
    if (!this.revealedState()) {
      this.revealedState.set(true);
      this.speaker.speak(describeTarget(target));
      return;
    }
    this.deal();
  }

  end(): void {
    this.clearCountdown();
    this.speaker.cancel();
    void this.releaseWakeLock();
    this.phaseState.set('intro');
    this.countdownState.set(null);
    this.targetState.set(null);
    this.revealedState.set(false);
  }

  private beginCountdown(): void {
    this.clearCountdown();
    this.speaker.cancel();
    this.targetState.set(null);
    this.revealedState.set(false);
    this.countdownState.set(COUNTDOWN_FROM);
    this.phaseState.set('countdown');
    this.countdownTimer = setInterval(() => this.tickCountdown(), COUNTDOWN_STEP_MS);
  }

  private tickCountdown(): void {
    const count = this.countdownState();
    if (count == null) {
      this.clearCountdown();
      return;
    }
    if (count > 1) {
      this.countdownState.set(count - 1);
      return;
    }
    this.clearCountdown();
    this.countdownState.set(null);
    this.deal();
  }

  private clearCountdown(): void {
    if (this.countdownTimer == null) return;
    clearInterval(this.countdownTimer);
    this.countdownTimer = null;
  }

  private deal(): void {
    this.speaker.cancel();
    this.targetState.set(pickTarget(this.random));
    this.revealedState.set(false);
    this.phaseState.set('trial');
    this.speaker.cue();
  }

  private async acquireWakeLock(): Promise<void> {
    const view = this.view;
    if (!view || this.wakeLock) return;
    const nav = view.navigator as Navigator & {
      wakeLock?: { request(type: 'screen'): Promise<WakeLock> };
    };
    try {
      this.wakeLock = (await nav.wakeLock?.request('screen')) ?? null;
    } catch {
      this.wakeLock = null;
    }
  }

  private async releaseWakeLock(): Promise<void> {
    const lock = this.wakeLock;
    this.wakeLock = null;
    try {
      await lock?.release();
    } catch {
      // The browser may already have released it.
    }
  }
}
