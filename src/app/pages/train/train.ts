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

  protected onKey(event: KeyboardEvent): void {
    if (this.session.phase() !== 'trial' || event.repeat) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      this.session.end();
      this.view?.setTimeout(() => this.startButton()?.nativeElement.focus(), 0);
      return;
    }
    if (event.key !== ' ' && event.key !== 'Enter') return;
    // preventDefault stops the focused button from also clicking, which would advance twice.
    event.preventDefault();
    this.session.advance();
  }
}
