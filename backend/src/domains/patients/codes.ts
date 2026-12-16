import { randomInt } from 'node:crypto';
import {
  PATIENT_CODE_DIGIT_COUNT,
  PATIENT_CODE_DIGITS,
  PATIENT_CODE_LETTER_COUNT,
  PATIENT_CODE_LETTERS,
  PATIENT_CODE_PREFIX,
  patientCodeSchema,
} from '@aorta-iq/shared';

function randomFrom(chars: string, count: number): string {
  let out = '';
  for (let i = 0; i < count; i++) out += chars[randomInt(chars.length)];
  return out;
}

/**
 * Generates a Patient ID Number, e.g. `IQ-EREG-163`: prefix, 4 random letters, dash, 3 random digits.
 * Uses a CSPRNG (crypto.randomInt, uniform over each character set).
 * Uniqueness is NOT checked here; the caller checks the database (see assignPatientCode).
 */
export function makePatientCode(): string {
  return `${PATIENT_CODE_PREFIX}${randomFrom(PATIENT_CODE_LETTERS, PATIENT_CODE_LETTER_COUNT)}-${randomFrom(PATIENT_CODE_DIGITS, PATIENT_CODE_DIGIT_COUNT)}`;
}

/** True when the value is a well-formed Patient ID Number (case-sensitive). */
export function isPatientCode(value: string): boolean {
  return patientCodeSchema.safeParse(value).success;
}
