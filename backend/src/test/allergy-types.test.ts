import { describe, it, expect } from 'vitest';
import { ehrSectionsSchema } from '@aorta-iq/shared';

/** Allergy kinds: a patient can have a drug allergy, another allergy, or both. */
const parseAllergy = (allergy: unknown) =>
  ehrSectionsSchema.safeParse({ allergies: [allergy] });

describe('allergy type (drug, other, or both)', () => {
  it('accepts a single kind as a list', () => {
    const r = parseAllergy({ type: ['drug'], substance: 'Penicillin' });
    expect(r.success).toBe(true);
    expect(r.success && r.data.allergies[0]!.type).toEqual(['drug']);
  });

  it('accepts both kinds together', () => {
    const r = parseAllergy({ type: ['drug', 'other'], substance: 'Penicillin and latex' });
    expect(r.success).toBe(true);
    expect(r.success && r.data.allergies[0]!.type).toEqual(['drug', 'other']);
  });

  it('reads an entry saved as a single string (before the list existed) as a one-item list', () => {
    const r = parseAllergy({ type: 'other', substance: 'Latex' });
    expect(r.success).toBe(true);
    expect(r.success && r.data.allergies[0]!.type).toEqual(['other']);
  });

  it('refuses no kind at all', () => {
    expect(parseAllergy({ type: [], substance: 'Latex' }).success).toBe(false);
  });

  it('refuses the same kind twice and unknown kinds', () => {
    expect(parseAllergy({ type: ['drug', 'drug'], substance: 'X' }).success).toBe(false);
    expect(parseAllergy({ type: ['food'], substance: 'X' }).success).toBe(false);
  });
});
