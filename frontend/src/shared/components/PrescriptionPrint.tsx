import { Fragment, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { Prescription } from '@aorta-iq/shared';
import { api } from '../lib/api';
import { QrLanguageGenerate, type QrLang } from './QrLanguageGenerate';

/**
 * Printable electronic prescription. Two separate templates: English and Arabic.
 * The template is chosen by the current UI language unless `lang` is passed. Doctor ID is NOT
 * printed; the signature shows the doctor's name only. Doctor-facing drug names have the
 * manufacturer suffix removed (drugDisplayName); the stored name is never printed here.
 *
 * Each medicine line carries its own status (delivered or active) and, when delivered, the
 * pharmacist name, pharmacy and date of every delivery of that line. A prescription can be
 * delivered in parts, so lines on the same prescription can differ.
 */

interface Labels {
  title: string;
  prescriptionId: string;
  prescriptionDate: string;
  hospital: string;
  doctorName: string;
  doctorContact: string;
  allergies: string;
  drug: string;
  chemicalName: string;
  instructions: string;
  quantity: string;
  itemStatus: string;
  statusDelivered: string;
  statusActive: string;
  patient: string;
  patientId: string;
  patientName: string;
  dateOfBirth: string;
  patientContact: string;
  age: string;
  gender: string;
  weight: string;
  signature: string;
  notes: string;
  deliveredBy: string;
  pharmacy: string;
  deliveredOn: string;
  genders: Record<string, string>;
}

const EN: Labels = {
  title: 'Electronic prescription',
  prescriptionId: 'Prescription ID',
  prescriptionDate: 'Prescription date',
  hospital: 'Hospital / Clinic',
  doctorName: 'Doctor name',
  doctorContact: 'Doctor contact',
  allergies: 'Drug allergies',
  drug: 'Medicine',
  chemicalName: 'Chemical name',
  instructions: 'Instructions',
  quantity: 'Quantity',
  itemStatus: 'Status',
  statusDelivered: 'Delivered',
  statusActive: 'Active',
  patient: 'Patient',
  patientId: 'Patient ID Number',
  patientName: 'Patient name',
  dateOfBirth: 'Date of birth',
  patientContact: 'Contact number',
  age: 'Age',
  gender: 'Gender',
  weight: 'Weight (kg)',
  signature: 'Electronic signature',
  notes: 'Doctor notes',
  deliveredBy: 'Delivered by (pharmacist)',
  pharmacy: 'Pharmacy',
  deliveredOn: 'Date delivered',
  genders: { male: 'Male', female: 'Female', other: 'Other', unknown: 'Unknown' },
};

const AR: Labels = {
  title: 'الوصفة الطبية الالكترونية',
  prescriptionId: 'رمز الوصفة',
  prescriptionDate: 'تاريخ الوصفة',
  hospital: 'المستشفى / العيادة',
  doctorName: 'اسم الطبيب',
  doctorContact: 'وسيلة تواصل الطبيب',
  allergies: 'الحساسية الدوائية',
  drug: 'الدواء',
  chemicalName: 'الاسم العلمي',
  instructions: 'التعليمات',
  quantity: 'الكمية',
  itemStatus: 'الحالة',
  statusDelivered: 'تم التسليم',
  statusActive: 'نشطة',
  patient: 'المريض',
  patientId: 'الرقم التعريفي للمريض',
  patientName: 'اسم المريض',
  dateOfBirth: 'تاريخ الميلاد',
  patientContact: 'رقم التواصل',
  age: 'العمر',
  gender: 'الجنس',
  weight: 'الوزن (كغم)',
  signature: 'التوقيع الإلكتروني',
  notes: 'ملاحظات الطبيب',
  deliveredBy: 'تم التسليم بواسطة (الصيدلي)',
  pharmacy: 'الصيدلية',
  deliveredOn: 'تاريخ التسليم',
  genders: { male: 'ذكر', female: 'أنثى', other: 'أخرى', unknown: 'غير معروف' },
};

const or = (v: string | number | null | undefined) => (v === null || v === undefined || v === '' ? '' : String(v));

function Template({ L, rx, rtl, qr }: { L: Labels; rx: Prescription; rtl: boolean; qr?: ReactNode }) {
  const issued = rx.prescriptionDate ?? rx.issuedAt.slice(0, 10);
  const gender = rx.patientGender ? (L.genders[rx.patientGender] ?? rx.patientGender) : '';
  return (
    <div
      className="prescription-print mx-auto max-w-2xl border p-6 text-black"
      dir={rtl ? 'rtl' : 'ltr'}
      lang={rtl ? 'ar' : 'en'}
    >
      <h1 className="mb-4 text-center text-xl font-semibold">{L.title}</h1>

      <div className="grid grid-cols-2 gap-2 text-sm">
        <div>
          <strong>{L.prescriptionId}:</strong> {rx.prescriptionCode ?? rx.id}
        </div>
        <div>
          <strong>{L.prescriptionDate}:</strong> {issued}
        </div>
        <div>
          <strong>{L.hospital}:</strong> {or(rx.hospitalName)}
        </div>
        <div>
          <strong>{L.doctorContact}:</strong> {or(rx.doctorContactNumber)}
        </div>
        <div className="col-span-2">
          <strong>{L.doctorName}:</strong> {or(rx.doctorFullName)}
        </div>
      </div>

      {/* Patient block: printed with blank lines when the prescription has no patient record. */}
      <div className="mt-4 rounded border p-3 text-sm">
        <p className="mb-2 font-semibold">{L.patient}</p>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <strong>{L.patientId}:</strong> {or(rx.patientCode)}
          </div>
          <div>
            <strong>{L.patientName}:</strong> {or(rx.patientName)}
          </div>
          <div>
            <strong>{L.dateOfBirth}:</strong> {or(rx.patientDateOfBirth)}
          </div>
          <div>
            <strong>{L.patientContact}:</strong> {or(rx.patientContactNumber)}
          </div>
          <div>
            <strong>{L.age}:</strong> {or(rx.patientAge)}
          </div>
          <div>
            <strong>{L.gender}:</strong> {gender}
          </div>
          <div>
            <strong>{L.weight}:</strong> {or(rx.patientWeightKg)}
          </div>
        </div>
      </div>

      <p className="mt-4 text-sm">
        <strong>{L.allergies}:</strong> {or(rx.drugAllergies) || '—'}
      </p>
      {rx.notes && (
        <p className="mt-2 whitespace-pre-line text-sm">
          <strong>{L.notes}:</strong> {rx.notes}
        </p>
      )}

      <table className="mt-3 w-full border text-sm">
        <thead>
          <tr className="border-b">
            <th className="text-start">#</th>
            <th className="text-start">{L.drug}</th>
            <th className="text-start">{L.chemicalName}</th>
            <th className="text-start">{L.instructions}</th>
            <th className="text-start">{L.quantity}</th>
            <th className="text-start">{L.itemStatus}</th>
          </tr>
        </thead>
        <tbody>
          {rx.items.map((it, i) => {
            const delivered = it.status === 'given';
            // One entry per delivery of this line (a line can be delivered in several parts).
            const deliveries = (it.dispenses ?? []).filter((d) => d.pharmacistName || d.pharmacyName);
            return (
              <Fragment key={it.id}>
                <tr className={`align-top ${deliveries.length > 0 ? '' : 'border-b'}`}>
                  <td>{i + 1}</td>
                  <td>{it.drugDisplayName ?? it.drugName ?? ''}</td>
                  <td>{or(it.drugMolecule)}</td>
                  <td className="whitespace-pre-line">{or(it.instructions)}</td>
                  <td>{it.amount}</td>
                  <td className="whitespace-nowrap font-medium">
                    {delivered ? L.statusDelivered : L.statusActive}
                  </td>
                </tr>
                {deliveries.length > 0 && (
                  <tr className="border-b">
                    <td />
                    <td colSpan={5} className="pb-2 text-xs">
                      {deliveries.map((d, di) => (
                        <div key={di}>
                          {[
                            d.pharmacistName && `${L.deliveredBy}: ${d.pharmacistName}`,
                            d.pharmacyName && `${L.pharmacy}: ${d.pharmacyName}`,
                            d.ts && `${L.deliveredOn}: ${d.ts.slice(0, 10)}`,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                      ))}
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>

      <div className="mt-8 text-sm">
        <p className="mb-6">
          <strong>{L.signature}:</strong> {or(rx.doctorFullName)}
        </p>
      </div>
      {qr}
    </div>
  );
}

/**
 * QR code that opens the public copy of this prescription (/rx/:token). Creating the link is
 * doctor-only on the server, so this is only rendered for the prescribing doctor.
 */
function ShareQr({ id }: { id: string }) {
  const { t } = useTranslation();
  // Nothing is generated until the doctor picks the language the QR code opens in.
  const [lang, setLang] = useState<QrLang | null>(null);
  const share = useQuery({
    queryKey: ['rx-share', id, lang],
    enabled: lang !== null,
    queryFn: () =>
      api.post<{ url: string; qrDataUrl: string; expiresAt: string }>(`/api/rx/prescriptions/${id}/share`, { lang }),
    // One link per prescription and language per session; the server token lasts 30 days.
    staleTime: Infinity,
    retry: false,
  });
  const picker = (
    <div className="mt-6 border-t pt-4 print:hidden">
      <QrLanguageGenerate pending={share.isFetching} onGenerate={setLang} label={t('rxShareGenerate')} />
    </div>
  );
  if (lang === null) return picker;
  if (share.isPending) return <>{picker}<p className="mt-4 text-xs">{t('rxSharePreparing')}</p></>;
  if (share.isError) return <>{picker}<p className="mt-4 text-xs text-red-600">{t('rxShareFailed')}</p></>;
  return (
    <>
    {picker}
    <figure className="mt-6 flex items-center gap-4 border-t pt-4">
      <img src={share.data.qrDataUrl} alt={t('rxShareQrAlt')} className="h-32 w-32" />
      <figcaption className="text-xs">
        <p>{t('rxShareScanHelp')}</p>
        <p className="mt-1">
          {t('rxShareValidUntil')}: {new Date(share.data.expiresAt).toLocaleDateString()}
        </p>
      </figcaption>
    </figure>
    </>
  );
}

/**
 * `shareQr`: add the public QR code (doctor's printed copy). Pharmacists' copies have none.
 * `lang`: print in this language; defaults to the current UI language.
 */
export function PrescriptionPrint({
  prescription,
  shareQr = false,
  lang,
}: {
  prescription: Prescription;
  shareQr?: boolean;
  lang?: 'en' | 'ar';
}) {
  const { i18n } = useTranslation();
  const uiIsAr = (i18n.resolvedLanguage ?? i18n.language ?? '').startsWith('ar');
  const isAr = lang ? lang === 'ar' : uiIsAr;
  const qr = shareQr ? <ShareQr id={prescription.id} /> : undefined;
  return isAr ? (
    <Template L={AR} rx={prescription} rtl qr={qr} />
  ) : (
    <Template L={EN} rx={prescription} rtl={false} qr={qr} />
  );
}
