import { isHeavyMood, kindWordsFor } from '../kindWords';

describe('kindWordsFor', () => {
  const morning = new Date(2026, 10, 26, 8, 0);
  const evening = new Date(2026, 10, 26, 22, 0);
  const tomorrow = new Date(2026, 10, 27, 8, 0);

  it('keeps the same line all day', () => {
    expect(kindWordsFor(morning, 'calm')).toBe(kindWordsFor(evening, 'calm'));
  });

  it('changes the line from one day to the next', () => {
    expect(kindWordsFor(tomorrow, 'calm')).not.toBe(kindWordsFor(morning, 'calm'));
  });

  it('uses a gentler set after a heavy entry', () => {
    const gentle = new Set(
      Array.from({ length: 14 }, (_, d) => kindWordsFor(new Date(2026, 0, 1 + d), 'sad')),
    );
    const everyday = new Set(
      Array.from({ length: 14 }, (_, d) => kindWordsFor(new Date(2026, 0, 1 + d), 'happy')),
    );
    for (const line of gentle) expect(everyday.has(line)).toBe(false);
  });

  it('treats no entries as an ordinary day', () => {
    expect(kindWordsFor(morning, null)).toBe(kindWordsFor(morning, 'neutral'));
  });
});

describe('isHeavyMood', () => {
  it('flags low moods only', () => {
    expect(isHeavyMood('sad')).toBe(true);
    expect(isHeavyMood('stressed')).toBe(true);
    expect(isHeavyMood('tired')).toBe(true);
    expect(isHeavyMood('calm')).toBe(false);
    expect(isHeavyMood('mixed')).toBe(false);
    expect(isHeavyMood(undefined)).toBe(false);
  });
});
