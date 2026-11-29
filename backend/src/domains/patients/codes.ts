import { randomInt } from 'node:crypto';
import {
  PATIENT_CODE_ALPHABET,
  PATIENT_CODE_BODY_LENGTH,
  PATIENT_CODE_PREFIX,
  patientCodeSchema,
} from '@aorta-iq/shared';

/**
 * Generates a Patient ID Number, e.g. `PT-K7M2QXW9RT4H`.
 * Uses a CSPRNG (crypto.randomInt, uniform over the alphabet). The alphabet excludes
 * look-alike characters (0/O, 1/I/L) so IDs can be read aloud or typed reliably.
 */
export function makePatientCode(): string {
  let body = '';
  for (let i = 0; i < PATIENT_CODE_BODY_LENGTH; i++) {
    body += PATIENT_CODE_ALPHABET[randomInt(PATIENT_CODE_ALPHABET.length)];
  }
  return `${PATIENT_CODE_PREFIX}${body}`;
}

/** True when the value is a well-formed Patient ID Number (case-sensitive). */
export function isPatientCode(value: string): boolean {
  return patientCodeSchema.safeParse(value).success;
}
