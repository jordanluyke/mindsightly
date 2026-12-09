import { InjectionToken } from '@angular/core';

export const RANDOM = new InjectionToken<() => number>('RANDOM', {
  factory: () => {
    const values = new Uint32Array(1);
    return () => {
      crypto.getRandomValues(values);
      return values[0] / 4294967296;
    };
  },
});
