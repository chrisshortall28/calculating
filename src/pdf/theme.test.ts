import { describe, expect, it } from 'vitest';
import { entryNameText } from './theme';

describe('entryNameText', () => {
  it('keeps each skater of a duo whole, so it wraps after the "&"', () => {
    expect(entryNameText({ name: 'Anna Beale & Ryan Murphy', skaterIds: ['a', 'r'] })).toEqual([
      { text: 'Anna Beale &', noWrap: true },
      ' ',
      { text: 'Ryan Murphy', noWrap: true },
    ]);
  });

  it('leaves a solo skater and a team’s own name to wrap as usual', () => {
    expect(entryNameText({ name: 'Anna Beale', skaterIds: ['a'] })).toBe('Anna Beale');
    expect(entryNameText({ name: 'Bristol Precision', skaterIds: ['a', 'b', 'c'] })).toBe(
      'Bristol Precision',
    );
    expect(entryNameText({ name: 'Smith & Jones Club Team', skaterIds: ['a', 'b', 'c'] })).toBe(
      'Smith & Jones Club Team',
    );
  });
});
