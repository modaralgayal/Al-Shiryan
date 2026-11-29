import { describe, it, expect } from 'vitest';
import { PgDialect } from 'drizzle-orm/pg-core';
import {
  makePrescriptionCode,
  drugsAccountedFor,
  serialize,
  fulfillableSearchCondition,
} from '../domains/prescriptions/service';

describe('makePrescriptionCode', () => {
  it('has the RX-<year>-<6 digits> shape', () => {
    expect(makePrescriptionCode()).toMatch(/^RX-\d{4}-\d{6}$/);
  });
  it('produces varied codes', () => {
    const set = new Set(Array.from({ length: 25 }, () => makePrescriptionCode()));
    expect(set.size).toBeGreaterThan(1);
  });
});

describe('drugsAccountedFor (server-side drug re-validation)', () => {
  it('true when every requested drug exists', () => {
    expect(drugsAccountedFor([{ id: 'a' }, { id: 'b' }], ['a', 'b'])).toBe(true);
  });
  it('false when one is missing', () => {
    expect(drugsAccountedFor([{ id: 'a' }], ['a', 'b'])).toBe(false);
  });
  it('false on duplicates / fewer unique found', () => {
    expect(drugsAccountedFor([{ id: 'a' }, { id: 'a' }], ['a', 'b'])).toBe(false);
  });
});

// Approved rule: nothing is hidden from the pharmacist or admin. Every role gets the full view.
const baseRx = {
  id: 'r1',
  prescriptionCode: 'RX-2026-1',
  patientId: 'p1',
  patientCode: 'PT-ABC123',
  patientName: 'Test Patient',
  patientDateOfBirth: '1990-01-01',
  patientContactNumber: '+964 770 000 0000',
  patientAge: 35,
  patientGender: 'female',
  patientWeightKg: '62.5',
  prescriptionDate: '2026-01-01',
  doctorId: 'd1',
  status: 'active' as const,
  notes: 'secret notes',
  doctorFullName: 'Dr X',
  doctorLicenseId: 'DOC-1',
  hospitalName: 'H',
  doctorContactNumber: '123',
  drugAllergies: 'penicillin',
  electronicSignature: 'SIG',
  issuedAt: new Date('2026-01-01T00:00:00Z'),
  medicationInstructions: null,
};
const items = [
  {
    id: 'i1',
    drugId: 'drug1',
    instructions: '1 tab twice daily',
    amount: 1,
    status: 'pending' as const,
    givenBy: null,
    givenAt: null,
    drugName: 'AMIKACIN-COX',
    drugMolecule: 'AMIKACIN',
  },
];

describe('serialize — full view for every role (approved visibility rules)', () => {
  it('returns patient fields, signature, doctor ID and line items', () => {
    const out = serialize(baseRx as any, items as any);
    expect(out.patientName).toBe('Test Patient');
    expect(out.patientCode).toBe('PT-ABC123');
    expect(out.patientDateOfBirth).toBe('1990-01-01');
    expect(out.patientContactNumber).toBe('+964 770 000 0000');
    expect(out.patientWeightKg).toBe(62.5);
    expect(out.electronicSignature).toBe('SIG');
    expect(out.doctorLicenseId).toBe('DOC-1');
    expect(out.notes).toBe('secret notes');
    expect(out.drugAllergies).toBe('penicillin');
    expect(out.items).toHaveLength(1);
  });

  it('line items carry the stored name, the display name (no company) and the chemical name', () => {
    const out = serialize(baseRx as any, items as any);
    expect(out.items[0]?.drugName).toBe('AMIKACIN-COX');
    expect(out.items[0]?.drugDisplayName).toBe('AMIKACIN');
    expect(out.items[0]?.drugMolecule).toBe('AMIKACIN');
    expect(out.items[0]?.instructions).toBe('1 tab twice daily');
  });

  it('does not expose a dose field', () => {
    const out = serialize(baseRx as any, items as any);
    expect(out.items[0]).not.toHaveProperty('dose');
  });

  it('supports a prescription issued without any patient record (fields are null)', () => {
    const noPatient = { ...baseRx, patientId: null, patientCode: null, patientName: null, patientDateOfBirth: null,
      patientContactNumber: null, patientAge: null, patientGender: null, patientWeightKg: null };
    const out = serialize(noPatient as any, items as any);
    expect(out.patientId).toBeNull();
    expect(out.patientCode).toBeNull();
    expect(out.patientName).toBeNull();
    expect(out.doctorFullName).toBe('Dr X');
  });
});

describe('pharmacist search condition (Prescription ID or Patient ID Number only)', () => {
  const dialect = new PgDialect();
  const text = (q: string) => dialect.sqlToQuery(fulfillableSearchCondition(q)!);

  it('matches on the Prescription ID and the Patient ID Number', () => {
    const { sql, params } = text('RX-2026-482913');
    expect(sql).toMatch(/prescription_code/);
    expect(sql).toMatch(/patient_code/);
    expect(params).toEqual(['RX-2026-482913', 'RX-2026-482913']);
  });

  it('never references the patient name column', () => {
    const { sql } = text('Jane');
    expect(sql).not.toMatch(/patient_name/);
    expect(sql).not.toMatch(/\bname\b/);
  });
});
