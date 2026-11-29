import { describe, it, expect } from 'vitest';
import { displayDrugName } from '@aorta-iq/shared';

// Doctor-facing names drop the trailing manufacturer suffix. The stored name is never changed.
describe('displayDrugName', () => {
  it('strips a known company suffix', () => {
    expect(displayDrugName('5-HTP-NOW')).toBe('5-HTP');
    expect(displayDrugName('AMIKACIN-COX')).toBe('AMIKACIN');
  });

  it('keeps the chemical part when a symbol is in the name', () => {
    expect(displayDrugName('CALCIUM+D-BASIC')).toBe('CALCIUM+D');
  });

  it('returns names without a known suffix unchanged', () => {
    expect(displayDrugName('PARACETAMOL')).toBe('PARACETAMOL');
    expect(displayDrugName('AMOXICILLIN 500 MG')).toBe('AMOXICILLIN 500 MG');
  });

  it('keeps a name that is only a suffix', () => {
    expect(displayDrugName('-NOW')).toBe('-NOW');
  });
});
