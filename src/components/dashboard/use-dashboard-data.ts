'use client';

import * as React from 'react';
import { getTodayRange } from '@/lib/utils/dashboard-date';
import { getDashboardSummaryAction } from '@/app/actions/dashboard';
import type {
  DashboardDateRange,
  DashboardSummary,
  DashboardServiceError,
} from '@/types/dashboard';

export interface UseDashboardDataReturn {
  data: DashboardSummary | null;
  isLoading: boolean;
  error: DashboardServiceError | null;
  dateRange: DashboardDateRange;
  setDateRange: (newRange: DashboardDateRange) => void;
  refetch: () => void;
  lastUpdated: Date | null;
}

/**
 * Custom hook untuk manajemen data dashboard operasional.
 *
 * Fitur:
 * - Mengambil data via Server Action `getDashboardSummaryAction`.
 * - Mencegah race condition ketika filter tanggal berubah cepat (request ID & cleanup guard).
 * - Mencegah state update setelah komponen unmount.
 * - Mengelola status loading, empty, dan error secara aman.
 * - Menghindari pemanggilan setState sinkron dalam effect body (kompatibel React 19).
 * - Tanpa polling otomatis untuk menjaga stabilitas & performa.
 */
export function useDashboardData(
  initialRange: DashboardDateRange = getTodayRange()
): UseDashboardDataReturn {
  const [dateRange, setDateRangeState] = React.useState<DashboardDateRange>(initialRange);
  const [data, setData] = React.useState<DashboardSummary | null>(null);
  const [isLoading, setIsLoading] = React.useState<boolean>(true);
  const [error, setError] = React.useState<DashboardServiceError | null>(null);
  const [lastUpdated, setLastUpdated] = React.useState<Date | null>(null);
  const [reloadTrigger, setReloadTrigger] = React.useState<number>(0);

  // Counter untuk identifikasi urutan request & mencegah race condition
  const requestIdRef = React.useRef(0);
  const isMountedRef = React.useRef(true);

  React.useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // Fetch data secara asinkron saat dateRange atau reloadTrigger berubah
  React.useEffect(() => {
    let ignore = false;
    const currentRequestId = ++requestIdRef.current;

    getDashboardSummaryAction(dateRange)
      .then((result) => {
        if (ignore || !isMountedRef.current || currentRequestId !== requestIdRef.current) {
          return;
        }

        if (result.success) {
          setData(result.data);
          setError(null);
          setLastUpdated(new Date());
        } else {
          // Tangani error dari service layer (tanpa fallback dummy data)
          setData(null);
          setError(result.error);
        }
      })
      .catch((err) => {
        if (ignore || !isMountedRef.current || currentRequestId !== requestIdRef.current) {
          return;
        }

        setData(null);
        setError({
          code: 'NETWORK_OR_SERVER_ACTION_ERROR',
          message: err instanceof Error ? err.message : 'Unknown network error',
          userMessage:
            'Gagal menghubungi server untuk memuat data dashboard. Periksa koneksi Anda.',
        });
      })
      .finally(() => {
        if (!ignore && isMountedRef.current && currentRequestId === requestIdRef.current) {
          setIsLoading(false);
        }
      });

    return () => {
      ignore = true;
    };
  }, [dateRange, reloadTrigger]);

  const setDateRange = React.useCallback(
    (newRange: DashboardDateRange) => {
      // Hindari fetch ulang jika range sama persis
      if (
        newRange.startDate === dateRange.startDate &&
        newRange.endDate === dateRange.endDate &&
        newRange.period === dateRange.period
      ) {
        return;
      }
      setIsLoading(true);
      setError(null);
      setDateRangeState(newRange);
    },
    [dateRange]
  );

  const refetch = React.useCallback(() => {
    setIsLoading(true);
    setError(null);
    setReloadTrigger((prev) => prev + 1);
  }, []);

  return {
    data,
    isLoading,
    error,
    dateRange,
    setDateRange,
    refetch,
    lastUpdated,
  };
}
