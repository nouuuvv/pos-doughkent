import * as React from 'react';
import { SectionHeading } from '@/components/ui/section-heading';
import { Button } from '@/components/ui/button';
import {
  mockKPIStats,
  mockCashflowData,
  mockTopProducts,
  mockOrderStatusDistribution,
} from '@/lib/mock-data';
import { KPIGrid } from '@/components/dashboard/kpi-grid';
import { CashflowChart } from '@/components/dashboard/cashflow-chart';
import { TopProductsCard } from '@/components/dashboard/top-products-card';
import { StatusDonutChart } from '@/components/dashboard/status-donut-chart';

export const metadata = {
  title: 'Laporan Penjualan | Puri Donuts Operasional',
  description: 'Analisis bisnis, laporan pendapatan bulanan, dan performa menu terlaris.',
};

export default function ReportsPage() {
  return (
    <div className="space-y-6 md:space-y-8">
      {/* Page Header */}
      <SectionHeading
        title="Laporan & Analisis Penjualan"
        description="Pantau performa bisnis, pertumbuhan pendapatan bulanan, dan sebaran menu donat favorit."
        action={
          <div className="flex gap-2">
            <Button variant="outline" icon="file_download">
              Unduh PDF
            </Button>
            <Button variant="primary" icon="download">
              Ekspor CSV
            </Button>
          </div>
        }
      />

      {/* Revenue & Volume Analytics Grid */}
      <KPIGrid stats={mockKPIStats} />

      {/* Analytics Charts & Summaries */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 md:gap-8 items-start">
        {/* Left / Main Trend Chart (65%) */}
        <div className="lg:col-span-2 space-y-6 md:space-y-8">
          <CashflowChart data={mockCashflowData} />
        </div>

        {/* Right / Breakdown Column (35%) */}
        <div className="lg:col-span-1 space-y-6 md:space-y-8">
          <TopProductsCard products={mockTopProducts} />
          <StatusDonutChart distribution={mockOrderStatusDistribution} />
        </div>
      </div>
    </div>
  );
}
