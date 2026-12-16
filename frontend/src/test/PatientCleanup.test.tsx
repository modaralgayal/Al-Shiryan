import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { I18nextProvider } from 'react-i18next';
import i18n from '../shared/lib/i18n';
import PatientSearch from '../features/patients/pages/PatientSearch';
import { api } from '../shared/lib/api';

vi.mock('../shared/lib/api', () => ({
  api: { get: vi.fn(), del: vi.fn(), post: vi.fn() },
}));
vi.mock('../shared/lib/useAuth', () => ({
  useAuth: () => ({ user: { id: 'admin-1', role: 'admin' } }),
}));

const patients = [{ id: 'p1', patientId: 'IQ-EREG-163', name: 'New Test', age: 23, gender: 'male' }];

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <PatientSearch />
        </MemoryRouter>
      </QueryClientProvider>
    </I18nextProvider>,
  );
}

describe('admin patient cleanup', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(api.get).mockResolvedValue({ patients });
  });

  it('shows the per-patient delete control to admins', async () => {
    renderPage();
    expect(await screen.findByRole('button', { name: 'Delete' })).toBeInTheDocument();
  });

  it('deletes one patient only after the user confirms', async () => {
    vi.mocked(api.del).mockResolvedValue(undefined);
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Delete' }));
    expect(api.del).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(api.del).toHaveBeenCalledWith('/api/patients/p1'));
    confirmSpy.mockRestore();
  });
});
