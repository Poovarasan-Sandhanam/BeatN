import { dayLightAt, glow, withAlpha } from '../color';

describe('withAlpha', () => {
  it('turns six-digit hex into rgba', () => {
    expect(withAlpha('#4251A8', 0.5)).toBe('rgba(66, 81, 168, 0.5)');
  });

  it('expands three-digit hex', () => {
    expect(withAlpha('#fff', 1)).toBe('rgba(255, 255, 255, 1)');
  });

  it('clamps alpha', () => {
    expect(withAlpha('#000000', 3)).toBe('rgba(0, 0, 0, 1)');
    expect(withAlpha('#000000', -1)).toBe('rgba(0, 0, 0, 0)');
  });

  it('leaves non-hex colours alone', () => {
    expect(withAlpha('rgba(1, 2, 3, 0.4)', 0.9)).toBe('rgba(1, 2, 3, 0.4)');
  });
});

describe('glow', () => {
  it('fades to fully transparent', () => {
    expect(glow('#4251A8', 0.4)).toMatch(/^radial-gradient\(circle at center, rgba\(66, 81, 168, 0.4\) 0%.*rgba\(66, 81, 168, 0\) 68%\)$/);
  });
});

describe('dayLightAt', () => {
  const at = (hour: number) => dayLightAt(new Date(2026, 10, 26, hour, 30));

  it('follows the day', () => {
    expect(at(6)).toBe('dawn');
    expect(at(13)).toBe('day');
    expect(at(19)).toBe('dusk');
    expect(at(23)).toBe('night');
    expect(at(2)).toBe('night');
  });
});
