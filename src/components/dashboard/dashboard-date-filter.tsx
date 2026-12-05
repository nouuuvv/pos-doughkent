'use client';

import * as React from 'react';
import type { DashboardDateRange, DashboardPeriod } from '@/types/dashboard';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import {
  getTodayRange,
  getYesterdayRange,
  getLast7DaysRange,
  getLast30DaysRange,
  getCustomDateRange,
  isValidCalendarDateString,
  getWibCalendarDate,
} from '@/lib/utils/dashboard-date';

export interface DashboardDateFilterProps {
  currentRange: DashboardDateRange;
  onRangeChange: (range: DashboardDateRange) => void;
  isLoading: boolean;
}

const PRESETS: readonly { value: DashboardPeriod; label: string }[] = [
  { value: 'today', label: 'Hari Ini' },
  { value: 'yesterday', label: 'Kemarin' },
  { value: 'last_7_days', label: '7 Hari' },
  { value: 'last_30_days', label: '30 Hari' },
  { value: 'custom', label: 'Kustom' },
];

function todayIso() {
  const { year, month, day } = getWibCalendarDate();
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function DashboardDateFilter({
  currentRange,
  onRangeChange,
}: DashboardDateFilterProps) {
  const [isCustomOpen, setIsCustomOpen] = React.useState(false);
  const [customStart, setCustomStart] = React.useState(todayIso);
  const [customEnd, setCustomEnd] = React.useState(todayIso);
  const [customError, setCustomError] = React.useState<string | null>(null);

  const handleSelectPreset = (period: DashboardPeriod) => {
    setCustomError(null);
    switch (period) {
      case 'today':
        onRangeChange(getTodayRange());
        break;
      case 'yesterday':
        onRangeChange(getYesterdayRange());
        break;
      case 'last_7_days':
        onRangeChange(getLast7DaysRange());
        break;
      case 'last_30_days':
        onRangeChange(getLast30DaysRange());
        break;
      case 'custom':
        setIsCustomOpen(true);
        break;
    }
  };

  const handleApplyCustom = (e: React.FormEvent) => {
    e.preventDefault();
    setCustomError(null);

    if (!isValidCalendarDateString(customStart) || !isValidCalendarDateString(customEnd)) {
      setCustomError('Format tanggal tidak valid.');
      return;
    }
    if (customStart > customEnd) {
      setCustomError('Tanggal awal tidak boleh melebihi tanggal akhir.');
      return;
    }

    try {
      onRangeChange(getCustomDateRange(customStart, customEnd));
      setIsCustomOpen(false);
    } catch (err) {
      setCustomError(err instanceof Error ? err.message : 'Rentang tanggal tidak valid.');
    }
  };

  return (
    <>
      <div className="overflow-x-auto hide-scrollbar">
        <Segmented
          options={PRESETS}
          value={currentRange.period}
          onChange={handleSelectPreset}
          aria-label="Rentang tanggal"
        />
      </div>

      <Dialog
        open={isCustomOpen}
        onClose={() => setIsCustomOpen(false)}
        title="Pilih Rentang Tanggal"
        footer={
          <>
            <Button variant="secondary" onClick={() => setIsCustomOpen(false)}>
              Batal
            </Button>
            <Button type="submit" form="dashboard-custom-range-form" variant="primary">
              Terapkan
            </Button>
          </>
        }
      >
        <form id="dashboard-custom-range-form" onSubmit={handleApplyCustom} className="space-y-4">
          <Input
            label="Tanggal Awal"
            type="date"
            value={customStart}
            onChange={(e) => setCustomStart(e.target.value)}
            required
          />
          <Input
            label="Tanggal Akhir"
            type="date"
            value={customEnd}
            onChange={(e) => setCustomEnd(e.target.value)}
            required
          />
          {customError && <p className="text-xs font-medium text-danger">{customError}</p>}
        </form>
      </Dialog>
    </>
  );
}
