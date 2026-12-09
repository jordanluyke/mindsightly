export const SHAPES = ['triangle', 'circle', 'square'] as const;
export type Shape = (typeof SHAPES)[number];

export const COLORS = [
  { id: 'red', hex: '#ff2b2b' },
  { id: 'blue', hex: '#2f6bff' },
  { id: 'yellow', hex: '#ffe14a' },
] as const;

export type ColorId = (typeof COLORS)[number]['id'];

export interface Target {
  shape: Shape;
  color: ColorId;
  hex: string;
}

/** Uniform draw. The same target may be drawn twice in a row. */
export function pickTarget(random: () => number): Target {
  const shape = SHAPES[pickIndex(random(), SHAPES.length)];
  const color = COLORS[pickIndex(random(), COLORS.length)];
  return { shape, color: color.id, hex: color.hex };
}

export function describeTarget(target: Target): string {
  return `${target.color} ${target.shape}`;
}

function pickIndex(value: number, length: number): number {
  const index = Math.floor(value * length);
  if (!Number.isFinite(index) || index < 0) return 0;
  if (index >= length) return length - 1;
  return index;
}
