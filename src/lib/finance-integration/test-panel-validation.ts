export interface TestPanelValidationResult {
  valid: boolean;
  error: string | null;
}

const MAX_DAYS = 365 * 5 + 2;

/**
 * Client-side pre-flight validation for Settings > Integrasi "Uji endpoint",
 * aligned with src/lib/finance-integration/validator.ts:
 * - limit must be an integer between 1 and 100
 * - from must be <= to
 * - from..to range must not exceed 5 years
 */
export function validateTestPanelInputs(params: {
  from: string;
  to: string;
  limit: string;
}): TestPanelValidationResult {
  const limitTrimmed = params.limit.trim();
  if (limitTrimmed !== '') {
    if (!/^\d+$/.test(limitTrimmed)) {
      return { valid: false, error: 'Limit harus berupa bilangan bulat antara 1 dan 100.' };
    }
    const n = Number.parseInt(limitTrimmed, 10);
    if (n < 1 || n > 100) {
      return { valid: false, error: 'Limit harus berada dalam rentang 1 hingga 100.' };
    }
  }

  if (params.from.trim() && params.to.trim()) {
    const fromMs = Date.parse(`${params.from.trim()}T00:00:00+07:00`);
    const toMs = Date.parse(`${params.to.trim()}T00:00:00+07:00`);
    if (!Number.isNaN(fromMs) && !Number.isNaN(toMs)) {
      if (fromMs > toMs) {
        return { valid: false, error: "Tanggal 'Dari' tidak boleh lebih baru dari 'Sampai'." };
      }
      const diffDays = (toMs - fromMs) / 86_400_000;
      if (diffDays > MAX_DAYS) {
        return {
          valid: false,
          error: 'Rentang tanggal maksimal 5 tahun. Persempit rentang tanggal.',
        };
      }
    }
  }

  return { valid: true, error: null };
}
