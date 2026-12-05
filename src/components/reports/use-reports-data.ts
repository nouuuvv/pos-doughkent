'use client';

import * as React from 'react';
import { getLast7DaysRange } from '@/lib/utils/dashboard-date';
import { getSalesReportAction } from '@/app/actions/reports';
import type { DashboardDateRange, DashboardServiceError } from '@/types/dashboard';
import type { SalesReportData } from '@/types/reports';

export interface UseReportsDataReturn {
  data: SalesReportData | null;
  isLoading: boolean;
  error: DashboardServiceError | null;
  dateRange: DashboardDateRange;
  setDateRange: (newRange: DashboardDateRange) => void;
  refetch: () => void;
  lastUpdated: Date | null;
}

export function useReportsData(
  initialRange: DashboardDateRange = getLast7DaysRange()
): UseReportsDataReturn {
  const [dateRange, setDateRangeState] = React.useState<DashboardDateRange>(initialRange);
  const [data, setData] = React.useState<SalesReportData | null>(null);
  const [isLoading, setIsLoading] = React.useState<boolean>(true);
  const [error, setError] = React.useState<DashboardServiceError | null>(null);
  const [lastUpdated, setLastUpdated] = React.useState<Date | null>(null);
  const [reloadTrigger, setReloadTrigger] = React.useState<number>(0);

  const requestIdRef = React.useRef(0);
  const isMountedRef = React.useRef(true);

  React.useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  React.useEffect(() => {
    let ignore = false;
    const currentRequestId = ++requestIdRef.current;

    getSalesReportAction(dateRange)
      .then((result) => {
        if (ignore || !isMountedRef.current || currentRequestId !== requestIdRef.current) {
          return;
        }

        if (result.success) {
          setData(result.data);
          setError(null);
          setLastUpdated(new Date());
        } else {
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
          code: 'REPORT_NETWORK_ERROR',
          message: err instanceof Error ? err.message : 'Unknown network error',
          userMessage: 'Gagal memuat data laporan dari server. Periksa koneksi Anda.',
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

