import { z } from 'zod';
import { DRUG_COMPANY_SUFFIXES } from './drugCompanies';

/** Seeded from the client's provided drug list. Doctors may ONLY pick from this. */
const drugSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1),
  // Doctor-facing name with the trailing manufacturer suffix removed (display only).
  displayName: z.string().min(1).optional(),
  form: z.string().min(1),
  strength: z.string(), // may be empty when the pack states none
  pack: z.string().nullable().optional(),
  molecule: z.string().nullable().optional(), // chemical / generic name
  createdAt: z.string(),
});
export type Drug = z.infer<typeof drugSchema>;

const COMPANY_SET = new Set(DRUG_COMPANY_SUFFIXES);
const TRAILING_SUFFIX = /^(.*\S)\s*-\s*([A-Z][A-Z ]*)$/;

/**
 * Doctor-facing drug name: strips a trailing manufacturer suffix from the stored name.
 * "5-HTP-NOW" -> "5-HTP", "AMIKACIN-COX" -> "AMIKACIN". Names without a known suffix
 * are returned unchanged. The stored name is never modified; this is display only.
 */
export function displayDrugName(name: string): string {
  const trimmed = name.trim();
  const m = TRAILING_SUFFIX.exec(trimmed);
  if (m && COMPANY_SET.has(m[2]!.trim())) return m[1]!.trim();
  return trimmed;
}

/** Autocomplete query — never free text into a prescription. An empty `q` returns
 *  the full seeded list (used by list views to resolve drug names). */
export const drugAutocompleteQuery = z.object({
  q: z.string().max(100),
});
