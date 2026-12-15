import { z } from 'zod';
import { prescriptionStatusSchema, prescriptionItemStatusSchema, genderSchema } from './enums';

/**
 * One medication line: a single drug, with its own instructions (dose is stated inside
 * the instructions, so there is no separate dose field). `amount` is the quantity prescribed;
 * the pharmacist may dispense less than this, and the rest stays active on the prescription.
 */
const prescriptionItemInputSchema = z.object({
  drugId: z.string().uuid(),
  instructions: z.string().max(1000).optional(),
  amount: z.number().int().positive().default(1),
});

/** Patient fields on a prescription (optional). Stored as a snapshot on the prescription,
 *  so a prescription issued without an EHR record still carries the patient details. */
const prescriptionPatientSchema = z.object({
  // Link to the EHR record (optional). When set, the server re-derives the snapshot from it.
  patientId: z.string().uuid().optional(),
  // "Patient ID Number": the system-generated record ID (not the national ID).
  patientCode: z.string().max(64).optional(),
  patientName: z.string().max(200).optional(),
  patientDateOfBirth: z.string().max(20).optional(),
  patientContactNumber: z.string().max(40).optional(),
  patientAge: z.number().int().nonnegative().max(150).optional(),
  patientGender: genderSchema.optional(),
  patientWeightKg: z.number().positive().max(500).optional(),
});

/**
 * Every patient field is required when a prescription is issued. A prescription for a patient
 * already on file takes these from the record; a new patient is created from them.
 */
const requiredPatientSchema = prescriptionPatientSchema.extend({
  patientName: z.string().trim().min(1).max(200),
  patientDateOfBirth: z.string().min(1).max(20),
  patientContactNumber: z.string().trim().min(1).max(40),
  patientAge: z.number().int().nonnegative().max(150),
  patientGender: genderSchema,
  patientWeightKg: z.number().positive().max(500),
});

export const prescriptionCreateSchema = requiredPatientSchema.extend({
  prescriptionDate: z.string().max(20).optional(), // ISO date chosen by the doctor
  notes: z.string().max(2000).optional(),
  items: z.array(prescriptionItemInputSchema).min(1),
  // Prescriber identity. The backend re-derives name + doctor ID from the authenticated
  // user, so these values are never trusted from the client.
  doctorFullName: z.string().min(1),
  hospitalName: z.string().trim().min(1, 'hospital_required').max(160),
  doctorContactNumber: z.string().trim().min(1, 'doctor_contact_required').max(40),
  drugAllergies: z.string().trim().min(1, 'allergies_required').max(2000),
});
export type PrescriptionCreate = z.infer<typeof prescriptionCreateSchema>;

const prescriptionItemSchema = prescriptionItemInputSchema.omit({ instructions: true }).extend({
  id: z.string().uuid(),
  instructions: z.string().nullable(),
  status: prescriptionItemStatusSchema,
  // Quantity dispensed so far (a line can be dispensed in parts). `status` is 'given' only once
  // quantityRemaining is 0. quantityRemaining = amount - quantityDispensed.
  quantityDispensed: z.number().int().nonnegative(),
  quantityRemaining: z.number().int().nonnegative(),
  givenBy: z.string().uuid().nullable(),
  givenAt: z.string().nullable(),
  // drugName = stored name (full, used by pharmacist / admin).
  // drugDisplayName = doctor-facing name with the manufacturer suffix removed.
  drugName: z.string().nullable().optional(),
  drugDisplayName: z.string().nullable().optional(),
  drugMolecule: z.string().nullable().optional(),
  // Dispensing signature, filled once a pharmacist has given the line.
  dispensedByName: z.string().nullable().optional(),
  dispensedByPharmacistId: z.string().nullable().optional(), // chemical / generic name
  dispensedByPharmacy: z.string().nullable().optional(), // pharmacy or hospital where it was dispensed
  // Every dispense recorded against this line, oldest first. A partial dispensation can
  // involve several pharmacies, so the UI lists one entry per dispense.
  dispenses: z
    .array(
      z.object({
        quantity: z.number().int().positive(),
        pharmacistName: z.string().nullable(),
        pharmacistLicenseId: z.string().nullable(),
        pharmacyName: z.string().nullable(),
        ts: z.string(),
      }),
    )
    .optional(),
});
export type PrescriptionItem = z.infer<typeof prescriptionItemSchema>;

const prescriptionSchema = z.object({
  id: z.string().uuid(),
  prescriptionCode: z.string().optional(), // human-facing Prescription ID
  patientId: z.string().uuid().nullable(),
  patientCode: z.string().nullable(),
  patientName: z.string().nullable(),
  patientDateOfBirth: z.string().nullable(),
  patientContactNumber: z.string().nullable(),
  patientAge: z.number().nullable(),
  patientGender: z.string().nullable(),
  patientWeightKg: z.number().nullable(),
  prescriptionDate: z.string().nullable(),
  doctorId: z.string().uuid(),
  status: prescriptionStatusSchema,
  notes: z.string().nullable(),
  doctorFullName: z.string().nullable(),
  doctorLicenseId: z.string().nullable(), // Doctor ID
  hospitalName: z.string().nullable(),
  doctorContactNumber: z.string().nullable(),
  drugAllergies: z.string().nullable(),
  electronicSignature: z.string().nullable(),
  issuedAt: z.string(),
  items: z.array(prescriptionItemSchema),
});
export type Prescription = z.infer<typeof prescriptionSchema>;

/**
 * One line to dispense now: how many units the pharmacist is giving. The server checks the
 * quantity against what is still remaining on the line.
 */
export const dispenseLineSchema = z.object({
  itemId: z.string().uuid(),
  quantity: z.number().int().positive().max(100000),
});
export type DispenseLine = z.infer<typeof dispenseLineSchema>;

/**
 * Pharmacist dispenses some quantity of one or more lines. A line may be given in part: its
 * unused remainder stays active on the prescription. The prescription stays active until ALL
 * lines are fully given.
 */
export const dispenseInputSchema = z.object({
  items: z.array(dispenseLineSchema).min(1),
  // Entered by the pharmacist for each dispense: a pharmacy can have several pharmacists.
  pharmacistName: z.string().trim().min(2, 'pharmacist_name_required').max(120),
  pharmacistLicenseId: z.string().trim().min(3, 'pharmacist_id_required').max(60),
  pharmacyName: z.string().trim().min(2, 'pharmacy_name_required').max(160),
});
export type DispenseInput = z.infer<typeof dispenseInputSchema>;

/** Correcting a prescription creates a new version. The patient is kept from the original. */
export const prescriptionReviseSchema = prescriptionCreateSchema.omit({
  patientId: true,
  patientCode: true,
  patientName: true,
  patientDateOfBirth: true,
  patientContactNumber: true,
  patientAge: true,
  patientGender: true,
  patientWeightKg: true,
});
export type PrescriptionRevise = z.infer<typeof prescriptionReviseSchema>;

/** Pharmacist search: by Prescription ID or Patient ID Number ONLY. No name search. */
export const fulfillableQuerySchema = z.object({
  q: z.string().trim().min(1).max(64).optional(),
});
