import { describe, it, expect } from 'vitest';
import { isWithinPrescriptionDeleteWindow, PRESCRIPTION_DELETE_WINDOW_MS } from '@aorta-iq/shared';

describe('prescription delete window (24 hours from issue)', () => {
  const issued = new Date('2026-07-12T08:00:00.000Z');
  const at = (ms: number) => issued.getTime() + ms;

  it('is exactly 24 hours', () => {
    expect(PRESCRIPTION_DELETE_WINDOW_MS).toBe(24 * 60 * 60 * 1000);
  });

  it('allows deletion right after issue', () => {
    expect(isWithinPrescriptionDeleteWindow(issued, at(0))).toBe(true);
  });

  it('allows deletion up to just before 24 hours', () => {
    expect(isWithinPrescriptionDeleteWindow(issued, at(PRESCRIPTION_DELETE_WINDOW_MS - 1))).toBe(true);
  });

  it('refuses deletion at exactly 24 hours and after', () => {
    expect(isWithinPrescriptionDeleteWindow(issued, at(PRESCRIPTION_DELETE_WINDOW_MS))).toBe(false);
    expect(isWithinPrescriptionDeleteWindow(issued, at(PRESCRIPTION_DELETE_WINDOW_MS + 60_000))).toBe(false);
  });
});
