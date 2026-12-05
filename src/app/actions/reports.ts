'use server';

import { getSalesReportData } from '@/lib/services/reports-service';
import type { DashboardDateRange } from '@/types/dashboard';
import type { ReportServiceResult } from '@/types/reports';

/**
 * Server Action untuk mengambil data komprehensif Laporan Penjualan Puri Donuts.
 *
 * Keamanan:
 * - Dieksekusi di server dengan otentikasi sesi aktif pengguna (cookies Supabase).
 * - Menghormati RLS PostgreSQL dan role authenticated.
 * - Tanpa service_role key.
 */
export async function getSalesReportAction(
  dateRange: DashboardDateRange
): Promise<ReportServiceResult> {
  return await getSalesReportData(dateRange);
}

