import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { I18nextProvider } from 'react-i18next';
import i18n from '../shared/lib/i18n';
import PatientSearch from '../features/patients/pages/PatientSearch';
import { api } from '../shared/lib/api';

vi.mock('../shared/lib/api', () => ({
  api: { get: vi.fn(), del: vi.fn() },
}));
vi.mock('../shared/lib/useAuth', () => ({
  useAuth: () => ({ user: { id: 'doc-1', role: 'doctor' } }),
}));

const patients = [
  { id: 'p1', patientId: 'PT-1', name: 'New Test', age: 23, gender: 'male' },
  { id: 'p2', patientId: 'PT-2', name: 'Second Patient', age: 40, gender: 'female' },
];

const rx = {
  id: 'rx-1',
  prescriptionCode: 'RX-2026-1',
  status: 'active',
  issuedAt: '2026-07-12T08:00:00.000Z',
  doctorFullName: 'dctr',
  items: [],
};

describe('Find Patient prescriptions panel', () => {
  it('opens the selected patient\'s prescriptions directly under their own row', async () => {
    vi.mocked(api.get).mockImplementation(async (url: string) => {
      if (url === '/api/patients') return { patients };
      if (url.startsWith('/api/prescriptions')) return { prescriptions: [rx] };
      return { patients: [] };
    });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <I18nextProvider i18n={i18n}>
        <QueryClientProvider client={qc}>
          <MemoryRouter>
            <PatientSearch />
          </MemoryRouter>
        </QueryClientProvider>
      </I18nextProvider>,
    );

    fireEvent.click(await screen.findByRole('button', { name: /New Test/ }));
    expect(await screen.findByText('RX-2026-1')).toBeInTheDocument();

    const selectedRow = screen.getByRole('button', { name: /New Test/ });
    const otherRow = screen.getByRole('button', { name: /Second Patient/ });
    const rxLabel = screen.getByText('RX-2026-1');

    // Panel sits after the selected row and before the next patient row, not below the whole list.
    expect(selectedRow.compareDocumentPosition(rxLabel) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(rxLabel.compareDocumentPosition(otherRow) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
