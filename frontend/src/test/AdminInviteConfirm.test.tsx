import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { I18nextProvider } from 'react-i18next';
import i18n from '../shared/lib/i18n';
import AdminPanel from '../features/admin/pages/AdminPanel';
import { api } from '../shared/lib/api';

vi.mock('../shared/lib/api', () => ({
  api: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), del: vi.fn() },
}));
vi.mock('../shared/lib/useAuth', () => ({
  useAuth: () => ({ user: { id: 'admin-1', role: 'admin' } }),
}));

function renderPanel() {
  vi.mocked(api.get).mockImplementation(async () => ({ accounts: [], patients: [], prescriptions: [] }));
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <I18nextProvider i18n={i18n}>
        <AdminPanel />
      </I18nextProvider>
    </QueryClientProvider>,
  );
  return screen.getByRole('combobox') as HTMLSelectElement;
}

describe('admin invite role confirmation', () => {
  it('does not change the role when Admin is picked and the dialog is cancelled', () => {
    const select = renderPanel();
    fireEvent.change(select, { target: { value: 'admin' } });
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: i18n.t('cancel') }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(select.value).toBe('doctor');
  });

  it('keeps the confirm button disabled until INVITE ADMIN is typed exactly', () => {
    const select = renderPanel();
    fireEvent.change(select, { target: { value: 'admin' } });
    const confirm = screen.getByRole('button', { name: i18n.t('inviteAdminConfirm') });
    const field = screen.getByLabelText(/INVITE ADMIN/);
    expect(confirm).toBeDisabled();
    fireEvent.change(field, { target: { value: 'invite admin' } });
    expect(confirm).toBeDisabled();
    fireEvent.change(field, { target: { value: 'INVITE ADMIN' } });
    expect(confirm).toBeEnabled();
    fireEvent.click(confirm);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(select.value).toBe('admin');
  });

  it('closes on Escape and leaves the role unchanged', () => {
    const select = renderPanel();
    fireEvent.change(select, { target: { value: 'admin' } });
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(select.value).toBe('doctor');
  });
});
