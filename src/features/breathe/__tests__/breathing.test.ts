import { BREATHS, CYCLE_MS, EXHALE_MS, INHALE_MS, TOTAL_MS, breathAt } from '../breathing';

describe('breathAt', () => {
  it('lasts one minute', () => {
    expect(TOTAL_MS).toBe(60_000);
  });

  it('breathes out for longer than in', () => {
    expect(EXHALE_MS).toBeGreaterThan(INHALE_MS);
  });

  it('starts on an in-breath', () => {
    expect(breathAt(0)).toEqual({ phase: 'in', breath: 1, remainingMs: INHALE_MS });
  });

  it('turns to the out-breath after the inhale', () => {
    expect(breathAt(INHALE_MS)).toEqual({ phase: 'out', breath: 1, remainingMs: EXHALE_MS });
  });

  it('counts breaths', () => {
    expect(breathAt(CYCLE_MS * 2 + 100)).toMatchObject({ phase: 'in', breath: 3 });
  });

  it('finishes after the last breath', () => {
    expect(breathAt(TOTAL_MS - 1)).toMatchObject({ phase: 'out', breath: BREATHS });
    expect(breathAt(TOTAL_MS)).toEqual({ phase: 'done', breath: BREATHS, remainingMs: 0 });
  });

  it('treats a negative clock as the start', () => {
    expect(breathAt(-50).phase).toBe('in');
  });
});
