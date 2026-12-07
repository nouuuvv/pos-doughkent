'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { ChevronDown, Download, FileSpreadsheet, FileText } from 'lucide-react';
import { useCan } from '@/context/user-context';
import { Button } from '@/components/ui/button';
import { DashboardDateFilter } from '@/components/dashboard/dashboard-date-filter';
import { DashboardErrorState } from '@/components/dashboard/dashboard-error-state';
import { useReportsData } from '@/components/reports/use-reports-data';
import { ReportSummaryCards } from '@/components/reports/report-summary-cards';
import { ReportSalesChart } from '@/components/reports/report-sales-chart';
import { ReportProductAnalysis } from '@/components/reports/report-product-analysis';
import { ReportPaymentAnalysis } from '@/components/reports/report-payment-analysis';
import { ReportTransactionsTable } from '@/components/reports/report-transactions-table';
import { generateReportCsv, printReportPdf } from '@/lib/utils/report-export';

export default function ReportsPage() {
  const router = useRouter();
  const canViewReports = useCan('menu.reports');
  const canExport = useCan('reports.export');
  const { data: reportData, dateRange, setDateRange, isLoading, error, refetch } = useReportsData();
  const [menuOpen, setMenuOpen] = React.useState(false);
  const menuRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!canViewReports) {
      router.replace('/pos?denied=laporan');
    }
  }, [canViewReports, router]);

  React.useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  const isDisabled = isLoading || !reportData;
  if (!canViewReports) return null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-line pb-4 lg:flex-row lg:items-end">
        <div className="flex items-center justify-between gap-4">
          <h1 className="text-2xl font-semibold text-ink">Laporan</h1>
          <div ref={menuRef} className="relative lg:hidden">
            {canExport && (
              <Button
                variant="secondary"
                disabled={isDisabled}
                icon={<Download className="size-4" />}
                onClick={() => setMenuOpen((o) => !o)}
              >
                Ekspor
                <ChevronDown className="size-4" />
              </Button>
            )}
            {menuOpen && reportData && (
              <ExportMenu
                onPdf={() => {
                  setMenuOpen(false);
                  printReportPdf(reportData);
                }}
                onCsv={() => {
                  setMenuOpen(false);
                  generateReportCsv(reportData);
                }}
              />
            )}
          </div>
        </div>

        <div className="flex items-center gap-3">
          <DashboardDateFilter
            currentRange={dateRange}
            onRangeChange={setDateRange}
            isLoading={isLoading}
          />
          <div ref={menuRef} className="relative hidden lg:block">
            {canExport && (
              <Button
                variant="secondary"
                disabled={isDisabled}
                icon={<Download className="size-4" />}
                onClick={() => setMenuOpen((o) => !o)}
              >
                Ekspor
                <ChevronDown className="size-4" />
              </Button>
            )}
            {menuOpen && reportData && (
              <ExportMenu
                onPdf={() => {
                  setMenuOpen(false);
                  printReportPdf(reportData);
                }}
                onCsv={() => {
                  setMenuOpen(false);
                  generateReportCsv(reportData);
                }}
              />
            )}
          </div>
        </div>
      </div>

      {error && <DashboardErrorState error={error} onRetry={refetch} isLoading={isLoading} />}

      <ReportSummaryCards summary={reportData?.summary ?? null} isLoading={isLoading} />

      <ReportSalesChart
        salesTrend={reportData?.salesTrend || []}
        dateRange={dateRange}
        isLoading={isLoading}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <ReportProductAnalysis
          products={reportData?.products || []}
          bestSellingProduct={reportData?.bestSellingProduct || null}
          lowestSellingProduct={reportData?.lowestSellingProduct || null}
          isLoading={isLoading}
        />
        <ReportPaymentAnalysis
          paymentMethods={reportData?.paymentMethods || []}
          totalSales={reportData?.summary.totalSales || 0}
          isLoading={isLoading}
        />
      </div>

      <ReportTransactionsTable
        transactions={reportData?.transactions || []}
        isLoading={isLoading}
      />
    </div>
  );
}

function ExportMenu({ onPdf, onCsv }: { onPdf: () => void; onCsv: () => void }) {
  return (
    <div
      role="menu"
      className="absolute right-0 top-11 z-40 w-44 rounded-lg border border-line bg-surface p-1 shadow-lg"
    >
      <button
        type="button"
        role="menuitem"
        onClick={onPdf}
        className="flex h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-sm text-ink hover:bg-subtle cursor-pointer"
      >
        <FileText className="size-4 text-ink-muted" />
        <span>Unduh PDF</span>
      </button>
      <button
        type="button"
        role="menuitem"
        onClick={onCsv}
        className="flex h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-sm text-ink hover:bg-subtle cursor-pointer"
      >
        <FileSpreadsheet className="size-4 text-ink-muted" />
        <span>Ekspor CSV</span>
      </button>
    </div>
  );
}
