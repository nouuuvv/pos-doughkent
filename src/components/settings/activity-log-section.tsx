'use client';

import * as React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Segmented } from '@/components/ui/segmented';
import {
  describeAuditEntry,
  formatAuditTimeWib,
  getAuditCategory,
  type AuditCategory,
} from '@/lib/audit/describe';
import type { AuditLogEntry } from '@/types/settings';

const CATEGORY_OPTIONS: readonly { value: AuditCategory; label: string }[] = [
  { value: 'ALL', label: 'Semua' },
  { value: 'staff', label: 'Karyawan' },
  { value: 'permissions', label: 'Hak akses' },
  { value: 'pin', label: 'PIN' },
  { value: 'settings', label: 'Pengaturan toko' },
];

type RangePreset = 'all' | 'today' | '7d' | '30d';

const RANGE_OPTIONS: readonly { value: RangePreset; label: string }[] = [
  { value: 'today', label: 'Hari ini' },
  { value: '7d', label: '7 hari' },
  { value: '30d', label: '30 hari' },
  { value: 'all', label: 'Semua' },
];

function parseIdDate(value: string): Date | null {
  const m = value.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return null;
  const [, dd, mm, yyyy] = m;
  const d = new Date(Number(yyyy), Number(mm) - 1, Number(dd));
  return Number.isNaN(d.getTime()) ? null : d;
}

function getWibStartOfTodayMs(): number {
  const now = new Date();
  const wibStr = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
  return new Date(`${wibStr}T00:00:00+07:00`).getTime();
}

export function ActivityLogSection({ logs }: { logs: AuditLogEntry[] }) {
  const [category, setCategory] = React.useState<AuditCategory>('ALL');
  const [range, setRange] = React.useState<RangePreset>('7d');
  const [fromInput, setFromInput] = React.useState('');
  const [toInput, setToInput] = React.useState('');

  const filtered = React.useMemo(() => {
    const startOfToday = getWibStartOfTodayMs();
    const customFrom = parseIdDate(fromInput);
    const customTo = parseIdDate(toInput);

    return logs.filter((entry) => {
      if (category !== 'ALL' && getAuditCategory(entry) !== category) return false;
      const ts = new Date(entry.created_at).getTime();
      if (customFrom && ts < customFrom.getTime()) return false;
      if (customTo && ts > customTo.getTime() + 86_400_000 - 1) return false;

      if (!customFrom && !customTo) {
        if (range === 'today' && ts < startOfToday) return false;
        if (range === '7d' && ts < startOfToday - 6 * 86_400_000) return false;
        if (range === '30d' && ts < startOfToday - 29 * 86_400_000) return false;
      }
      return true;
    });
  }, [logs, category, range, fromInput, toInput]);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Aktivitas</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-col gap-3">
          <div className="overflow-x-auto hide-scrollbar">
            <Segmented
              options={CATEGORY_OPTIONS}
              value={category}
              onChange={setCategory}
              aria-label="Filter kategori aktivitas"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Segmented
              options={RANGE_OPTIONS}
              value={range}
              onChange={(v) => {
                setRange(v);
                setFromInput('');
                setToInput('');
              }}
              aria-label="Filter rentang waktu aktivitas"
            />
            <div className="flex items-center gap-1.5 text-xs text-ink-muted">
              <input
                type="text"
                inputMode="numeric"
                placeholder="dd/mm/yyyy"
                aria-label="Dari tanggal (dd/mm/yyyy)"
                value={fromInput}
                onChange={(e) => setFromInput(e.target.value)}
                className="h-9 w-28 rounded-lg border border-line bg-surface px-2.5 text-xs text-ink placeholder:text-ink-faint focus:border-accent focus:outline-none"
              />
              <span>–</span>
              <input
                type="text"
                inputMode="numeric"
                placeholder="dd/mm/yyyy"
                aria-label="Sampai tanggal (dd/mm/yyyy)"
                value={toInput}
                onChange={(e) => setToInput(e.target.value)}
                className="h-9 w-28 rounded-lg border border-line bg-surface px-2.5 text-xs text-ink placeholder:text-ink-faint focus:border-accent focus:outline-none"
              />
            </div>
          </div>
        </div>

        {filtered.length === 0 ? (
          <EmptyState message="Belum ada aktivitas yang tercatat." />
        ) : (
          <ul className="divide-y divide-line">
            {filtered.map((entry) => (
              <li
                key={entry.id}
                className="flex flex-col gap-0.5 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <p className="text-sm text-ink">{describeAuditEntry(entry)}</p>
                <span className="shrink-0 text-xs text-ink-muted tabular-nums">
                  {formatAuditTimeWib(entry.created_at)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
