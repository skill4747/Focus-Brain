import { describe, expect, it } from 'vitest';
import { parseExplanation, sectionTone } from './explanationFormat';

describe('parseExplanation', () => {
  it('keeps a plain explanation as one untitled paragraph section', () => {
    const s = parseExplanation('Phase 2 is sustained by calcium influx.\nIt balances potassium efflux.');
    expect(s).toEqual([{ heading: null, tone: 'neutral', lines: [{ kind: 'text', text: 'Phase 2 is sustained by calcium influx.' }, { kind: 'text', text: 'It balances potassium efflux.' }] }]);
  });

  it('splits headed sections, option notes and bullets', () => {
    const s = parseExplanation('Why B is correct:\nCa2+ entry.\n\nWhy the other options are incorrect:\nA. Phase 0.\nC) Phase 4.\n\nKey concept:\n- Plateau = Ca in, K out.');
    expect(s.map((x) => [x.heading, x.tone])).toEqual([
      ['Why B is correct', 'correct'],
      ['Why the other options are incorrect', 'incorrect'],
      ['Key concept', 'concept'],
    ]);
    expect(s[1].lines).toEqual([{ kind: 'option', label: 'A', text: 'Phase 0.' }, { kind: 'option', label: 'C', text: 'Phase 4.' }]);
    expect(s[2].lines).toEqual([{ kind: 'bullet', text: 'Plateau = Ca in, K out.' }]);
  });

  it('does not treat a lone line ending in a colon as a heading', () => {
    expect(parseExplanation('Remember the ratio:')[0]).toMatchObject({ heading: null, lines: [{ kind: 'text', text: 'Remember the ratio:' }] });
  });

  it('normalises Windows line endings and ignores blank padding', () => {
    expect(parseExplanation('\r\nA.\r\n\r\n\r\nB\r\n')).toHaveLength(2);
  });
});

describe('sectionTone', () => {
  it('reads "incorrect" before "correct"', () => {
    expect(sectionTone('Why A, C and D are incorrect')).toBe('incorrect');
    expect(sectionTone('Why C is correct')).toBe('correct');
    expect(sectionTone('Clinical pearl')).toBe('concept');
    expect(sectionTone('Mechanism')).toBe('neutral');
  });
});
