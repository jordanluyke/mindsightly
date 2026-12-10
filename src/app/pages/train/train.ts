import { DOCUMENT } from '@angular/common';
import { Component, DestroyRef, ElementRef, inject, viewChild } from '@angular/core';
import { TrainSession } from '@/app/core/train-session';
import { Stimulus } from '@/app/shared/stimulus/stimulus';

@Component({
  selector: 'app-train',
  imports: [Stimulus],
  templateUrl: './train.html',
  styleUrl: './train.scss',
  host: {
    '(document:keydown)': 'onKey($event)',
  },
})
export class Train {
  protected readonly session = inject(TrainSession);

  private readonly view = inject(DOCUMENT).defaultView;
  private readonly stage = viewChild<ElementRef<HTMLButtonElement>>('stage');
  private readonly startButton = viewChild<ElementRef<HTMLButtonElement>>('startButton');
  private readonly endButton = viewChild<ElementRef<HTMLButtonElement>>('endButton');

  constructor() {
    const view = this.view;
    if (view) this.session.attach(view);
    inject(DestroyRef).onDestroy(() => {
      this.session.end();
      this.session.detach();
    });
  }

  protected start(): void {
    this.session.start();
    this.view?.setTimeout(() => this.stage()?.nativeElement.focus(), 0);
  }

  protected advance(): void {
    this.session.advance();
  }

  protected end(): void {
    this.session.end();
    this.view?.setTimeout(() => this.startButton()?.nativeElement.focus(), 0);
  }

  protected onKey(event: KeyboardEvent): void {
    if (this.session.phase() === 'intro' || event.repeat) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      this.end();
      return;
    }
    if (this.session.phase() !== 'trial') return;
    if (event.key !== ' ' && event.key !== 'Enter') return;
    // Space and Enter on End activate that button. Anywhere else they deal the next step,
    // and preventDefault stops a focused stage button from also clicking.
    if (event.target === this.endButton()?.nativeElement) return;
    event.preventDefault();
    this.session.advance();
  }
}
