import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import i18n from '../shared/lib/i18n';
import { ContactForm } from '../features/portal/components/ContactForm';
import { api } from '../shared/lib/api';

vi.mock('../shared/lib/api', () => ({ api: { post: vi.fn() } }));

function renderForm() {
  return render(
    <I18nextProvider i18n={i18n}>
      <ContactForm />
    </I18nextProvider>,
  );
}

function fill(values: Record<'name' | 'company' | 'email' | 'phone' | 'message', string>) {
  fireEvent.change(screen.getByLabelText('Name'), { target: { value: values.name } });
  fireEvent.change(screen.getByLabelText('Company'), { target: { value: values.company } });
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: values.email } });
  fireEvent.change(screen.getByLabelText('Phone'), { target: { value: values.phone } });
  fireEvent.change(screen.getByLabelText('Message'), { target: { value: values.message } });
}

const valid = {
  name: 'Layla Hassan',
  company: 'Baghdad Clinic',
  email: 'layla@example.com',
  phone: '+964 770 123 4567',
  message: 'We would like to learn more about the platform.',
};

describe('ContactForm', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    i18n.changeLanguage('en');
  });

  it('shows a translated error for an invalid email and does not submit', async () => {
    renderForm();
    fill({ ...valid, email: 'not-an-email' });
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
    expect(await screen.findByText('Please enter a valid email address.')).toBeInTheDocument();
    expect(api.post).not.toHaveBeenCalled();
  });

  it('shows errors for a too-short name and message', async () => {
    renderForm();
    fill({ ...valid, name: 'L', message: 'short' });
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
    expect(await screen.findByText('Please enter your name.')).toBeInTheDocument();
    expect(await screen.findByText('Please write a message of at least 10 characters.')).toBeInTheDocument();
    expect(api.post).not.toHaveBeenCalled();
  });

  it('posts a valid submission to /api/contact and confirms it', async () => {
    vi.mocked(api.post).mockResolvedValueOnce({ ok: true, id: 'c-1' });
    renderForm();
    fill(valid);
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
    expect(await screen.findByText('Thank you. Your message has been sent.')).toBeInTheDocument();
    expect(api.post).toHaveBeenCalledWith('/api/contact', expect.objectContaining({ email: 'layla@example.com' }));
  });

  it('shows the rate-limit message when the server returns rate_limited', async () => {
    vi.mocked(api.post).mockRejectedValueOnce(new Error('rate_limited'));
    renderForm();
    fill(valid);
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
    await waitFor(() =>
      expect(screen.getByText('Too many messages were sent from this connection. Please try again later.')).toBeInTheDocument(),
    );
  });
});
