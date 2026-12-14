import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { I18nextProvider } from 'react-i18next';
import i18n from '../shared/lib/i18n';
import PatientDetail from '../features/patients/pages/PatientDetail';
import { api } from '../shared/lib/api';

vi.mock('../shared/lib/api', () => ({
  api: { get: vi.fn(), patch: vi.fn(), post: vi.fn() },
  ApiError: class extends Error {},
}));
vi.mock('../shared/lib/useAuth', () => ({
  useAuth: () => ({ user: { id: 'doc-1', role: 'doctor' } }),
}));

const patient = {
  id: 'p1',
  patientId: 'PAT-001',
  name: 'Layla Test',
  gender: 'female',
  dateOfBirth: '1990-01-01',
  contactNumber: '0700',
  age: 35,
  medicalHistory: { chronicDiseases: 'Hypertension' },
  allergies: [{ type: 'drug', substance: 'Penicillin', severity: 'severe', recordedAt: new Date().toISOString() }],
  currentMedications: [{ name: 'Amlodipine', dose: '5 mg', frequency: 'daily' }],
  encounters: [
    { facilityName: 'Old Clinic', visitDate: '2023-02-01', diagnosis: 'Old diagnosis' },
    { facilityName: 'Main Hospital', visitDate: '2024-06-10', diagnosis: 'Acute bronchitis' },
  ],
  labTests: [{ facilityName: 'Lab', testName: 'Haemoglobin', value: 13.2, unit: 'g/dL', reportedAt: '2024-05-01' }],
  radiology: [],
  documents: [],
};

const rxOwn = {
  id: 'rx-1',
  prescriptionCode: 'RX-100',
  status: 'active',
  issuedAt: '2024-06-10T08:00:00.000Z',
  doctorFullName: 'Dr Test',
  canDelete: true,
  items: [{ drugName: 'Amoxicillin', amount: 1, status: 'pending', dispenses: [] }],
};
const rxOther = { ...rxOwn, id: 'rx-2', prescriptionCode: 'RX-200', canDelete: false };
const rxDetails = {
  ...rxOwn,
  id: 'rx-3',
  prescriptionCode: 'RX-300',
  hospitalName: 'Main Hospital',
  doctorContactNumber: '0771234',
  drugAllergies: 'Penicillin',
  notes: 'Take after food',
  signed: true,
};

function renderChart(rx: unknown[] = []) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  vi.mocked(api.get).mockImplementation(async (url: string) => {
    if (url.includes('lab-trends')) return { series: [] };
    return { patient, electronicPrescriptions: rx };
  });
  return render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={['/patients/p1']}>
          <Routes>
            <Route path="/patients/:id" element={<PatientDetail />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    </I18nextProvider>,
  );
}

describe('EHR summary and tab layout', () => {
  beforeEach(() => {
    vi.mocked(api.get).mockReset();
    i18n.changeLanguage('en');
  });

  it('opens on Summary with the latest item from each section', async () => {
    renderChart();
    expect(await screen.findByText('Acute bronchitis')).toBeInTheDocument();
    expect(screen.queryByText('Old diagnosis')).not.toBeInTheDocument();
    expect(screen.getByText('Penicillin')).toBeInTheDocument();
    expect(screen.getByText('Amlodipine')).toBeInTheDocument();
    expect(screen.getByText('Haemoglobin')).toBeInTheDocument();
    expect(screen.getByText('Hypertension')).toBeInTheDocument();
  });

  it('shows six tabs for a doctor, with Summary first', async () => {
    renderChart();
    await screen.findByText('Acute bronchitis');
    const tabs = screen.getAllByRole('tab').map((el) => el.textContent);
    expect(tabs).toEqual(['Summary', 'Visits', 'Medications', 'Results', 'Profile', 'Patient QR code']);
  });

  it('links the write-prescription action to this patient', async () => {
    renderChart();
    const link = await screen.findByRole('link', { name: /write prescription/i });
    expect(link).toHaveAttribute('href', '/prescriptions/new?patient=p1');
  });

  it('keeps allergies inside the Medications tab, not a tab of their own', async () => {
    renderChart();
    await screen.findByText('Acute bronchitis');
    fireEvent.click(screen.getByRole('tab', { name: 'Medications' }));
    const section = await screen.findByRole('heading', { name: 'Allergies' });
    expect(section).toBeInTheDocument();
    expect(within(section.closest('section')!).getByText('Penicillin', { exact: false })).toBeInTheDocument();
  });

  it('offers Renew, Update and Delete on the doctor\'s own prescriptions in the chart', async () => {
    renderChart([rxOwn]);
    await screen.findByText('Acute bronchitis');
    fireEvent.click(screen.getByRole('tab', { name: 'Medications' }));
    expect(await screen.findByRole('button', { name: 'Renew' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Update' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Delete' })).toBeInTheDocument();
  });

  it('shows hospital, doctor contact, drug allergies, notes and signature status on each prescription', async () => {
    renderChart([rxDetails]);
    await screen.findByText('Acute bronchitis');
    fireEvent.click(screen.getByRole('tab', { name: 'Medications' }));
    expect(await screen.findByText('Main Hospital')).toBeInTheDocument();
    expect(screen.getByText('0771234')).toBeInTheDocument();
    expect(screen.getByText('Take after food')).toBeInTheDocument();
    expect(screen.getByText(/Signed/)).toBeInTheDocument();
    // On this tab the allergy list renders as one combined line, so an exact match is the prescription's drug allergy.
    expect(screen.getByText('Penicillin')).toBeInTheDocument();
  });

  it('hides Delete on prescriptions written by another doctor, but keeps Renew and Update', async () => {
    renderChart([rxOther]);
    await screen.findByText('Acute bronchitis');
    fireEvent.click(screen.getByRole('tab', { name: 'Medications' }));
    expect(await screen.findByRole('button', { name: 'Renew' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
  });

  it('View all on the last-visit card opens the Visits tab', async () => {
    renderChart();
    await screen.findByText('Acute bronchitis');
    const lastVisitCard = screen.getByRole('heading', { name: 'Last visit' }).closest('section')!;
    fireEvent.click(within(lastVisitCard).getByRole('button', { name: 'View all' }));
    expect(screen.getByRole('tab', { name: 'Visits', selected: true })).toBeInTheDocument();
  });
});
