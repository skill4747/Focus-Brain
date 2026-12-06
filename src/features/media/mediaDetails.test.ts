import { describe, expect, it } from 'vitest';
import { emptyDetails, validateDetails } from './mediaDetails';

describe('validateDetails', () => {
  it('requires title, alt text, credit and licence', () => {
    expect(Object.keys(validateDetails(emptyDetails)).sort()).toEqual(['alt_text', 'credit', 'licence', 'title']);
  });
  it('accepts a complete entry and checks the source address', () => {
    const ok = { ...emptyDetails, title: 'Chest film', alt_text: 'Posteroanterior chest radiograph', credit: 'Dept. of Radiology', licence: 'Used with written permission' };
    expect(validateDetails(ok)).toEqual({});
    expect(validateDetails({ ...ok, source_url: 'javascript:alert(1)' })).toHaveProperty('source_url');
    expect(validateDetails({ ...ok, source_url: 'https://example.org/x' })).toEqual({});
  });
});
