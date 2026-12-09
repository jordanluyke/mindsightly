import { describeTarget, pickTarget, type Target } from '@/app/lib/target';

describe('pickTarget', () => {
  function draw(...values: number[]): Target {
    let index = 0;
    return pickTarget(() => values[index++] ?? 0);
  }

  it('maps the low end to a red triangle', () => {
    expect(draw(0, 0)).toEqual({ shape: 'triangle', color: 'red', hex: '#ff2b2b' });
  });

  it('maps the middle to a blue circle', () => {
    expect(draw(0.34, 0.34)).toEqual({ shape: 'circle', color: 'blue', hex: '#2f6bff' });
  });

  it('maps the high end to a yellow square', () => {
    expect(draw(0.67, 0.99)).toEqual({ shape: 'square', color: 'yellow', hex: '#ffe14a' });
  });

  it('keeps a value of 1 inside the lists', () => {
    expect(draw(1, 1)).toEqual({ shape: 'square', color: 'yellow', hex: '#ffe14a' });
  });

  it('can draw the same target twice', () => {
    const random = () => 0;
    expect(pickTarget(random)).toEqual(pickTarget(random));
  });
});

describe('describeTarget', () => {
  it('says the color and then the shape', () => {
    expect(describeTarget({ shape: 'circle', color: 'blue', hex: '#2f6bff' })).toBe('blue circle');
  });
});
