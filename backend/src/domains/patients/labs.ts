import { LAB_TREND_ANALYTES, type Patient } from '@aorta-iq/shared';

interface LabTrendPoint {
  date: string;
  value: number;
}

interface LabTrendSeries {
  key: string;
  label: string;
  unit: string;
  points: LabTrendPoint[];
}

/** Lower-case, letters/digits only, single spaces, so "HbA1c" == "hba1c" == "HBA1C". */
export function normalizeTestName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Numeric value of a lab test: the structured `value`, else a number parsed from `result`. */
function numericValue(test: { value?: number; result?: string }): number | null {
  if (typeof test.value === 'number' && Number.isFinite(test.value)) return test.value;
  if (test.result) {
    const n = Number(test.result.trim());
    if (Number.isFinite(n)) return n;
  }
  return null;
}

/**
 * Builds one time series per configured analyte (LAB_TREND_ANALYTES). Tests match an
 * analyte only on an exact normalised alias, so "Hemoglobin A1c" never counts as
 * "Hemoglobin". Points are sorted oldest first for charting.
 */
export function buildLabTrends(labTests: Patient['labTests']): LabTrendSeries[] {
  return LAB_TREND_ANALYTES.map((analyte) => {
    const aliases = new Set<string>(analyte.aliases.map(normalizeTestName));
    const points: LabTrendPoint[] = [];
    for (const test of labTests) {
      if (!aliases.has(normalizeTestName(test.testName))) continue;
      const value = numericValue(test);
      if (value === null) continue;
      points.push({ date: test.reportedAt, value });
    }
    points.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    return { key: analyte.key, label: analyte.label, unit: analyte.unit, points };
  });
}
