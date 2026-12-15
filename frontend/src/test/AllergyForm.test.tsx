import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import i18n from '../shared/lib/i18n';
import { AddEntry, ALLERGY_FIELDS } from '../features/patients/pages/PatientDetail';

function renderForm(onAdd: (v: Record<string, unknown>) => void) {
  return render(
    <I18nextProvider i18n={i18n}>
      <AddEntry fields={ALLERGY_FIELDS} onAdd={onAdd} pending={false} />
    </I18nextProvider>,
  );
}

describe('allergy type form', () => {
  it('lets the doctor pick both drug and other', async () => {
    const calls: Record<string, unknown>[] = [];
    renderForm((v) => calls.push(v));
    fireEvent.click(screen.getByLabelText('Drug'));
    fireEvent.click(screen.getByLabelText('Other'));
    fireEvent.change(screen.getByLabelText(/Substance/), { target: { value: 'Latex' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]).toMatchObject({ type: ['drug', 'other'], substance: 'Latex' });
  });

  it('refuses to save with no kind chosen', async () => {
    const calls: Record<string, unknown>[] = [];
    renderForm((v) => calls.push(v));
    fireEvent.change(screen.getByLabelText(/Substance/), { target: { value: 'Latex' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    await waitFor(() => expect(screen.getByText('This field is required.')).toBeTruthy());
    expect(calls).toHaveLength(0);
  });
});
