'use server';

import { getDashboardSummary } from '@/lib/services/dashboard-service';
import type { DashboardDateRange, DashboardServiceResult } from '@/types/dashboard';

/**
 * Server Action untuk mengambil data ringkasan dashboard operasional.
 *
 * Keamanan:
 * - Dijalankan di sisi server dengan sesi autentikasi pengguna aktif (via cookies).
 * - Menggunakan role authenticated (SECURITY INVOKER pada PostgreSQL RPC).
 * - Tidak menggunakan service role key.
 * - Bebas dari cache bersama (Setiap request dievaluasi dinamis untuk user terkait).
 */
export async function getDashboardSummaryAction(
  dateRange: DashboardDateRange
): Promise<DashboardServiceResult> {
  return await getDashboardSummary(dateRange);
}

