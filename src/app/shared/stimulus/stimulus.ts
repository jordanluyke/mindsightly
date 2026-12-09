import { Component, input } from '@angular/core';
import type { Shape } from '@/app/lib/target';

@Component({
  selector: 'app-stimulus',
  templateUrl: './stimulus.html',
  styleUrl: './stimulus.scss',
})
export class Stimulus {
  readonly shape = input.required<Shape>();
  readonly fill = input.required<string>();
}
