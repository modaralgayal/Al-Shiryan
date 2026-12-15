import { describe, it, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import i18n from '../shared/lib/i18n';
import { PrescriptionPrint } from '../shared/components/PrescriptionPrint';
import type { Prescription } from '@aorta-iq/shared';

/** One line prescribed 5, of which 3 were dispensed on one visit: 2 remain active. */
const rx = {
  id: '11111111-1111-4111-8111-111111111111',
  prescriptionCode: 'RX-2026-000001',
  patientId: null,
  patientCode: 'P-1',
  patientName: 'Layla Hassan',
  patientDateOfBirth: '1990-01-01',
  patientContactNumber: '+964 770 000 0000',
  patientAge: 36,
  patientGender: 'female',
  patientWeightKg: 60,
  prescriptionDate: '2026-03-01',
  doctorId: '22222222-2222-4222-8222-222222222222',
  status: 'partial',
  notes: null,
  doctorFullName: 'Dr. Omar',
  doctorLicenseId: 'DR-9',
  hospitalName: 'Al Noor Hospital',
  doctorContactNumber: '+964 770 111 1111',
  drugAllergies: 'Penicillin',
  electronicSignature: 'sig',
  issuedAt: '2026-03-01T08:00:00.000Z',
  items: [
    {
      id: '33333333-3333-4333-8333-333333333333',
      drugId: '44444444-4444-4444-8444-444444444444',
      instructions: '1 tablet twice daily',
      amount: 5,
      status: 'pending',
      quantityDispensed: 3,
      quantityRemaining: 2,
      givenBy: null,
      givenAt: null,
      drugName: 'Amoxicillin 500mg Hikma',
      drugDisplayName: 'Amoxicillin 500mg',
      drugMolecule: 'Amoxicillin',
      dispenses: [
        {
          quantity: 3,
          pharmacistName: 'Sara Ali',
          pharmacistLicenseId: 'PH-778',
          pharmacyName: 'Al Shifa Pharmacy',
          ts: '2026-03-02T09:00:00.000Z',
        },
      ],
    },
  ],
} as unknown as Prescription;

function renderIn(lang: 'en' | 'ar') {
  return render(
    <I18nextProvider i18n={i18n}>
      <PrescriptionPrint prescription={rx} lang={lang} />
    </I18nextProvider>,
  );
}

/** The medicine row: cells are #, medicine, chemical name, instructions, prescribed, dispensed, remaining, status. */
function medicineCells() {
  const row = screen.getAllByRole('row')[1]!;
  return within(row)
    .getAllByRole('cell')
    .map((c) => c.textContent?.trim());
}

describe('printed prescription quantities', () => {
  it('shows prescribed, dispensed and remaining in English', () => {
    renderIn('en');
    const cells = medicineCells();
    expect(cells.slice(4, 8)).toEqual(['5', '3', '2', 'Partly delivered']);
  });

  it('shows the same three numbers in Arabic (Western digits, same order)', () => {
    renderIn('ar');
    const cells = medicineCells();
    expect(cells.slice(4, 8)).toEqual(['5', '3', '2', 'سُلِّم جزء منها']);
  });

  it('lists the delivered quantity under the line', () => {
    renderIn('en');
    expect(screen.getByText(/Quantity delivered: 3/)).toBeTruthy();
  });
});
