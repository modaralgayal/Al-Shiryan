import { useState, type ReactNode } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import type { Role } from '@aorta-iq/shared';
import { api } from '../../../shared/lib/api';
import { useAuth } from '../../../shared/lib/useAuth';

type Account = { id: string; email: string; role: string; status: string };
type Patient = { id: string; patientId: string; name: string; age: number; gender: string };
type Rx = {
  id: string;
  prescriptionCode: string | null;
  patientId: string;
  doctorFullName: string | null;
  status: string;
  issuedAt: string;
};

const INPUT = 'mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-700/20';

const ROLE_BADGE: Record<string, string> = {
  admin: 'bg-slate-900 text-white',
  doctor: 'bg-brand-50 text-brand-700 ring-1 ring-brand-200',
  pharmacist: 'bg-teal-50 text-teal-700 ring-1 ring-teal-200',
};

const RX_STATUS: Record<string, string> = {
  active: 'bg-green-50 text-green-700 ring-1 ring-green-200',
  partial: 'bg-amber-50 text-amber-700 ring-1 ring-amber-200',
  completed: 'bg-brand-50 text-brand-700 ring-1 ring-brand-200',
  cancelled: 'bg-slate-100 text-slate-600 ring-1 ring-slate-200',
};

const TH = 'px-4 py-2.5 text-start text-xs font-semibold uppercase tracking-wide text-slate-500';
const TD = 'px-4 py-3 text-slate-700';

/** White card with a title row and an optional action on the right. */
function Card({ title, subtitle, action, children }: { title: string; subtitle?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">{title}</h2>
          {subtitle && <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>}
        </div>
        {action}
      </header>
      <div className="p-5">{children}</div>
    </section>
  );
}

/** A count tile for the page header. */
function Stat({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 shadow-sm">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-semibold text-slate-900">{value}</p>
    </div>
  );
}

export default function AdminPanel() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const qc = useQueryClient();
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Role>('doctor');
  const [inviteLink, setInviteLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [emailSent, setEmailSent] = useState<boolean | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  // Choosing Admin opens a confirmation first; the role only changes once the phrase is typed.
  const [adminPromptOpen, setAdminPromptOpen] = useState(false);
  const [oversight, setOversight] = useState<'rx' | 'ehr'>('rx');

  const accounts = useQuery({
    queryKey: ['admin-accounts'],
    queryFn: () => api.get<{ accounts: Account[] }>('/api/admin/accounts'),
  });
  const patients = useQuery({
    queryKey: ['admin-patients'],
    queryFn: () => api.get<{ patients: Patient[] }>('/api/admin/patients'),
  });
  const rxs = useQuery({
    queryKey: ['admin-prescriptions'],
    queryFn: () => api.get<{ prescriptions: Rx[] }>('/api/admin/prescriptions'),
  });
  const patientName = (id: string) => patients.data?.patients.find((p) => p.id === id)?.name ?? id;

  const invite = useMutation({
    mutationFn: () =>
      api.post<{ token: string; inviteLink: string; emailSent: boolean }>('/api/admin/invites', { email, role }),
    onSuccess: (data) => {
      setEmail('');
      setInviteLink(data.inviteLink);
      setEmailSent(data.emailSent);
      setCopied(false);
    },
  });

  const del = useMutation({
    mutationFn: (id: string) => api.del<{ ok: boolean }>(`/api/admin/accounts/${id}`),
    onSuccess: () => {
      setConfirmingId(null);
      qc.invalidateQueries({ queryKey: ['admin-accounts'] });
    },
  });

  const accountRows = accounts.data?.accounts ?? [];
  const rxRows = rxs.data?.prescriptions ?? [];
  const patientRows = patients.data?.patients ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{t('adminPanel')}</h1>
        <p className="mt-1 text-sm text-slate-500">{t('adminPanelIntro')}</p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label={t('accounts')} value={accountRows.length} />
        <Stat label={t('prescriptions')} value={rxRows.length} />
        <Stat label={t('patients')} value={patientRows.length} />
      </div>

      <Card title={t('invite')} subtitle={t('inviteIntro')}>
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_auto] sm:items-end">
          <div>
            <label className="block text-sm font-medium text-slate-700" htmlFor="invite-role">{t('inviteRole')}</label>
            <select
              id="invite-role"
              value={role}
              onChange={(e) => {
                const next = e.target.value as Role;
                if (next === 'admin' && role !== 'admin') setAdminPromptOpen(true);
                else setRole(next);
              }}
              className={INPUT}
            >
              <option value="doctor">{t('roleDoctor')}</option>
              <option value="pharmacist">{t('rolePharmacist')}</option>
              <option value="admin">{t('roleAdmin')}</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700" htmlFor="invite-email">{t('email')}</label>
            <input id="invite-email" value={email} onChange={(e) => setEmail(e.target.value)} className={INPUT} />
          </div>
          <button
            type="button"
            onClick={() => {
              setInviteLink(null);
              setEmailSent(null);
              invite.mutate();
            }}
            disabled={invite.isPending}
            className="rounded-lg bg-brand-700 px-5 py-2 text-sm font-medium text-white shadow-sm hover:opacity-90 disabled:opacity-50"
          >
            {t('invite')}
          </button>
        </div>

        {adminPromptOpen && (
          <AdminRoleConfirm
            onCancel={() => setAdminPromptOpen(false)}
            onConfirm={() => {
              setRole('admin');
              setAdminPromptOpen(false);
            }}
          />
        )}
        {invite.isError && <p role="alert" className="mt-4 text-sm text-red-600">{(invite.error as Error).message}</p>}
        {inviteLink && (
          <div className="mt-5 space-y-2 rounded-lg border border-green-200 bg-green-50/60 p-4">
            {emailSent === true && <p className="text-sm font-medium text-green-700">{t('inviteEmailed')}</p>}
            {emailSent === false && <p className="text-sm font-medium text-amber-700">{t('inviteNotEmailed')}</p>}
            <p className="text-sm font-medium text-slate-800">{t('inviteLink')}</p>
            <p className="text-xs text-slate-500">{t('inviteManualNote')}</p>
            <div className="flex items-center gap-2">
              <input
                readOnly
                value={inviteLink}
                onFocus={(e) => e.currentTarget.select()}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs"
                dir="ltr"
              />
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(inviteLink).then(() => {
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1500);
                  });
                }}
                className="shrink-0 rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:opacity-90"
              >
                {copied ? t('copied') : t('copyLink')}
              </button>
            </div>
          </div>
        )}
      </Card>

      <Card title={t('accounts')} subtitle={t('accountsIntro')}>
        {del.isError && <p role="alert" className="mb-3 text-sm text-red-600">{(del.error as Error).message}</p>}
        <div className="overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full text-sm">
            <thead className="bg-slate-50">
              <tr>
                <th scope="col" className={TH}>{t('email')}</th>
                <th scope="col" className={TH}>{t('inviteRole')}</th>
                <th scope="col" className={TH}>{t('status')}</th>
                <th scope="col" className="px-4 py-2.5"><span className="sr-only">{t('actions')}</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {accountRows.map((a) => {
                const isSelf = a.id === user?.id;
                const confirming = confirmingId === a.id;
                return (
                  <tr key={a.id} className="hover:bg-slate-50">
                    <td className={`${TD} break-all font-medium text-slate-900`}>{a.email}</td>
                    <td className={TD}>
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${ROLE_BADGE[a.role] ?? 'bg-slate-100 text-slate-700'}`}>{a.role}</span>
                    </td>
                    <td className={TD}>{a.status}</td>
                    <td className="px-4 py-3 text-end">
                      {isSelf ? (
                        <span className="text-xs text-slate-400">{t('cannotDeleteSelf')}</span>
                      ) : confirming ? (
                        <span className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            disabled={del.isPending}
                            onClick={() => del.mutate(a.id)}
                            className="rounded-md bg-red-600 px-3 py-1 text-xs font-medium text-white disabled:opacity-50"
                          >
                            {t('confirmDelete')}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmingId(null)}
                            className="rounded-md border border-slate-300 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            {t('cancel')}
                          </button>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmingId(a.id)}
                          className="rounded-md border border-red-200 px-3 py-1 text-xs font-medium text-red-600 hover:bg-red-50"
                        >
                          {t('delete')}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {accounts.isLoading && <p className="mt-3 text-sm text-slate-500">{t('loading')}</p>}
      </Card>

      <Card title={t('oversight')} subtitle={t('oversightIntro')}>
        <div role="tablist" className="mb-5 inline-flex rounded-lg bg-slate-100 p-1">
          {(['rx', 'ehr'] as const).map((k) => (
            <button
              key={k}
              role="tab"
              aria-selected={oversight === k}
              onClick={() => setOversight(k)}
              className={`rounded-md px-4 py-1.5 text-sm font-medium transition ${
                oversight === k ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              {k === 'rx' ? t('prescriptions') : t('patients')}
            </button>
          ))}
        </div>

        {oversight === 'rx' ? (
          <>
            <p className="mb-3 text-sm text-slate-500">{t('adminLimitedView')}</p>
            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full text-sm">
                <thead className="bg-slate-50">
                  <tr>
                    <th scope="col" className={TH}>{t('prescriptionCode')}</th>
                    <th scope="col" className={TH}>{t('patients')}</th>
                    <th scope="col" className={TH}>{t('doctorName')}</th>
                    <th scope="col" className={TH}>{t('status')}</th>
                    <th scope="col" className={TH}>{t('issued')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rxRows.map((rx) => (
                    <tr key={rx.id} className="hover:bg-slate-50">
                      <td className={`${TD} font-mono text-xs`} dir="ltr">{rx.prescriptionCode ?? rx.id}</td>
                      <td className={TD}>{patientName(rx.patientId)}</td>
                      <td className={TD}>{rx.doctorFullName ?? '—'}</td>
                      <td className={TD}>
                        <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${RX_STATUS[rx.status] ?? 'bg-slate-100 text-slate-600'}`}>
                          {t(`rxStatus_${rx.status}`, { defaultValue: rx.status })}
                        </span>
                      </td>
                      <td className={`${TD} whitespace-nowrap`} dir="ltr">{new Date(rx.issuedAt).toLocaleDateString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {rxs.data && rxRows.length === 0 && <p className="mt-3 text-sm text-slate-500">{t('noPrescriptions')}</p>}
          </>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full text-sm">
              <thead className="bg-slate-50">
                <tr>
                  <th scope="col" className={TH}>{t('name')}</th>
                  <th scope="col" className={TH}>{t('patientId')}</th>
                  <th scope="col" className={TH}>{t('age')}</th>
                  <th scope="col" className={TH}>{t('gender')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {patientRows.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className={`${TD} font-medium text-slate-900`}>{p.name}</td>
                    <td className={`${TD} font-mono text-xs`} dir="ltr">{p.patientId}</td>
                    <td className={TD}>{p.age ?? '—'}</td>
                    <td className={TD}>{t(`gender_${p.gender}`, { defaultValue: p.gender })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

/** The phrase an admin must type to confirm inviting another admin. Matched exactly. */
const ADMIN_CONFIRM_PHRASE = 'INVITE ADMIN';

/**
 * Modal shown when Admin is picked as the invite role. Confirm stays disabled until the exact
 * phrase is typed, so an admin invite cannot happen by accident.
 */
function AdminRoleConfirm({ onConfirm, onCancel }: { onConfirm: () => void; onCancel: () => void }) {
  const { t } = useTranslation();
  const [typed, setTyped] = useState('');
  const matches = typed === ADMIN_CONFIRM_PHRASE;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
      onKeyDown={(e) => {
        if (e.key === 'Escape') onCancel();
      }}
    >
      <div role="dialog" aria-modal="true" aria-labelledby="admin-confirm-title" className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
        <h3 id="admin-confirm-title" className="text-lg font-semibold text-slate-900">{t('inviteAdminTitle')}</h3>
        <p className="mt-2 text-sm text-slate-600">{t('inviteAdminWarning')}</p>
        <form
          className="mt-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (matches) onConfirm();
          }}
        >
          <label htmlFor="admin-confirm-phrase" className="block text-sm font-medium text-slate-700">
            {t('inviteAdminType')} <span className="font-mono font-semibold" dir="ltr">{ADMIN_CONFIRM_PHRASE}</span>
          </label>
          <input
            id="admin-confirm-phrase"
            autoFocus
            autoComplete="off"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            className="mt-1 w-full rounded border px-3 py-2 font-mono"
            dir="ltr"
          />
          <div className="mt-5 flex justify-end gap-2">
            <button type="button" onClick={onCancel} className="rounded border px-4 py-2 text-sm">
              {t('cancel')}
            </button>
            <button
              type="submit"
              disabled={!matches}
              className="rounded bg-red-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
            >
              {t('inviteAdminConfirm')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
