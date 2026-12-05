import { describe, expect, it } from 'vitest';
import { escapeLike, formatDuration, formatMinutes, formatPercent, percent, slugify, truncate } from './utils';

describe('utils', () => {
  it('slugifies names with accents and punctuation', () => {
    expect(slugify('  Obstetrics & Gynaecology ')).toBe('obstetrics-gynaecology');
    expect(slugify('Pédiatrie')).toBe('pediatrie');
  });
  it('formats percentages and handles missing values', () => {
    expect(formatPercent(12.5)).toBe('12.5%');
    expect(formatPercent(80)).toBe('80%');
    expect(formatPercent('66.67')).toBe('66.7%');
    expect(formatPercent(null)).toBe('—');
  });
  it('computes percentages without dividing by zero', () => {
    expect(percent(1, 3)).toBe(33.3);
    expect(percent(5, 0)).toBe(0);
  });
  it('formats durations', () => {
    expect(formatDuration(65)).toBe('01:05');
    expect(formatDuration(3725)).toBe('1:02:05');
    expect(formatDuration(-5)).toBe('00:00');
    expect(formatMinutes(200)).toBe('3 h 20 min');
    expect(formatMinutes(45)).toBe('45 min');
  });
  it('escapes LIKE wildcards', () => {
    expect(escapeLike('50%_off\\')).toBe('50\\%\\_off\\\\');
  });
  it('truncates long text', () => {
    expect(truncate('abcdef', 4).length).toBeLessThanOrEqual(4);
    expect(truncate('abc', 4)).toBe('abc');
  });
});

describe('plural', () => {
  it('pluralises counts', async () => {
    const { plural } = await import('./utils');
    expect(plural(1, 'question')).toBe('1 question');
    expect(plural(5, 'question')).toBe('5 questions');
    expect(plural(0, 'attempt')).toBe('0 attempts');
    expect(plural(2, 'study day', 'study days')).toBe('2 study days');
  });
});
