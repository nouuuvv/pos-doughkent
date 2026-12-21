'use client';

import * as React from 'react';
import type { SalesTrendPoint, DashboardDateRange } from '@/types/dashboard';
import type { SalesChartAggregation, AggregatedSalesTrendPoint } from '@/types/reports';
import {
  normalizeSalesTrendInterval,
  formatChartDateLabel,
} from '@/lib/utils/sales-trend-normalizer';
import { formatRupiah } from '@/lib/transaction-calculations';

export interface ReportSalesChartProps {
  salesTrend: SalesTrendPoint[];
  dateRange: DashboardDateRange;
  isLoading: boolean;
}

/**
 * Agregasi titik penjualan harian menjadi mingguan atau bulanan.
 */
function aggregateTrend(
  points: SalesTrendPoint[],
  aggregation: SalesChartAggregation
): AggregatedSalesTrendPoint[] {
  if (points.length === 0) return [];

  if (aggregation === 'daily') {
    return points.map((p) => ({
      key: p.date,
      label: formatChartDateLabel(p.date),
      sales: p.sales,
      salesFormatted: p.salesFormatted,
      orders: p.orders,
    }));
  }

  if (aggregation === 'weekly') {
    const buckets: AggregatedSalesTrendPoint[] = [];
    const chunkSize = 7;

    for (let i = 0; i < points.length; i += chunkSize) {
      const chunk = points.slice(i, i + chunkSize);
      const totalSales = chunk.reduce((sum, c) => sum + c.sales, 0);
      const totalOrders = chunk.reduce((sum, c) => sum + c.orders, 0);
      const startLabel = formatChartDateLabel(chunk[0].date);
      const endLabel = formatChartDateLabel(chunk[chunk.length - 1].date);
      const label = `${startLabel} - ${endLabel}`;

      buckets.push({
        key: `week-${i}`,
        label,
        sales: totalSales,
        salesFormatted: formatRupiah(totalSales),
        orders: totalOrders,
      });
    }

    return buckets;
  }

  if (aggregation === 'monthly') {
    const monthMap = new Map<string, { sales: number; orders: number; monthName: string }>();

    for (const p of points) {
      const [year, month] = p.date.split('-');
      const key = `${year}-${month}`;

      const existing = monthMap.get(key);
      if (existing) {
        existing.sales += p.sales;
        existing.orders += p.orders;
      } else {
        const d = new Date(Date.UTC(Number(year), Number(month) - 1, 1));
        const monthName = d.toLocaleDateString('id-ID', { month: 'short', year: 'numeric', timeZone: 'UTC' });
        monthMap.set(key, {
          sales: p.sales,
          orders: p.orders,
          monthName,
        });
      }
    }

    return Array.from(monthMap.entries()).map(([k, v]) => ({
      key: k,
      label: v.monthName,
      sales: v.sales,
      salesFormatted: formatRupiah(v.sales),
      orders: v.orders,
    }));
  }

  return [];
}

export function ReportSalesChart({
  salesTrend,
  dateRange,
  isLoading,
}: ReportSalesChartProps) {
  const [aggregation, setAggregation] = React.useState<SalesChartAggregation>('daily');
  const [hoveredIdx, setHoveredIdx] = React.useState<number | null>(null);

  // Normalisasi tanggal kalender kontinu
  const continuousPoints = React.useMemo(() => {
    return normalizeSalesTrendInterval(salesTrend, dateRange);
  }, [salesTrend, dateRange]);

  // Titik data teragregasi
  const aggregatedPoints = React.useMemo(() => {
    return aggregateTrend(continuousPoints, aggregation);
  }, [continuousPoints, aggregation]);

  const totalPeriodSales = React.useMemo(() => {
    return aggregatedPoints.reduce((acc, p) => acc + p.sales, 0);
  }, [aggregatedPoints]);

  const totalPeriodOrders = React.useMemo(() => {
    return aggregatedPoints.reduce((acc, p) => acc + p.orders, 0);
  }, [aggregatedPoints]);

  const isEmpty = totalPeriodSales === 0 && totalPeriodOrders === 0;

  // Dimensi SVG
  const width = 720;
  const height = 240;
  const paddingX = 48;
  const paddingY = 32;

  const maxVal = React.useMemo(() => {
    const rawMax = Math.max(...aggregatedPoints.map((p) => p.sales), 0);
    return rawMax > 0 ? rawMax * 1.15 : 1000000;
  }, [aggregatedPoints]);

  const pointsCount = aggregatedPoints.length;
  const stepX = pointsCount > 1 ? (width - paddingX * 2) / (pointsCount - 1) : 0;

  const getX = (index: number) => {
    if (pointsCount <= 1) return width / 2;
    return paddingX + index * stepX;
  };

  const getY = (val: number) => {
    if (maxVal === 0) return height - paddingY;
    return height - paddingY - (val / maxVal) * (height - paddingY * 2);
  };

  const linePoints = aggregatedPoints.map((p, i) => `${getX(i)},${getY(p.sales)}`);
  const linePath = pointsCount > 1 ? `M ${linePoints.join(' L ')}` : '';
  const areaPath =
    pointsCount > 1
      ? `M ${getX(0)},${height - paddingY} L ${linePoints.join(' L ')} L ${getX(pointsCount - 1)},${height - paddingY} Z`
      : '';

  if (isLoading) {
    return (
      <div className="bg-surface border border-line/60 rounded-lg  p-5 flex flex-col justify-between h-[380px] animate-pulse">
        <div className="flex items-center justify-between border-b border-line/20 pb-4">
          <div>
            <div className="h-5 w-40 bg-subtle rounded mb-2" />
            <div className="h-3.5 w-52 bg-subtle rounded" />
          </div>
          <div className="h-8 w-48 bg-subtle rounded-lg" />
        </div>
        <div className="w-full flex-1 flex items-center justify-center">
          <div className="w-full h-44 bg-subtle/40 rounded-lg" />
        </div>
      </div>
    );
  }

  return (
    <div className="bg-surface border border-line rounded-lg  overflow-hidden flex flex-col">
      {/* Chart Header */}
      <div className="p-4 md:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-line/30">
        <div>
          <div className="flex items-center gap-2">
            
            <h3 className="font-bold text-base md:text-lg text-ink">
              Grafik Penjualan &amp; Volume Transaksi
            </h3>
          </div>
          <p className="text-xs text-ink-muted mt-0.5 font-medium">
            Menganalisis fluktuasi pendapatan toko pada periode terpilih (Khusus transaksi PAID)
          </p>
        </div>

        {/* Aggregation Switcher */}
        <div className="flex items-center gap-2">
          <div className="inline-flex p-0.5 bg-subtle border border-line/50 rounded-lg text-xs font-semibold">
            <button
              type="button"
              onClick={() => setAggregation('daily')}
              className={`px-2.5 py-1 rounded-md transition-all cursor-pointer ${
                aggregation === 'daily'
                  ? 'bg-surface text-accent font-bold '
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              Harian
            </button>
            <button
              type="button"
              onClick={() => setAggregation('weekly')}
              className={`px-2.5 py-1 rounded-md transition-all cursor-pointer ${
                aggregation === 'weekly'
                  ? 'bg-surface text-accent font-bold '
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              Mingguan
            </button>
            <button
              type="button"
              onClick={() => setAggregation('monthly')}
              className={`px-2.5 py-1 rounded-md transition-all cursor-pointer ${
                aggregation === 'monthly'
                  ? 'bg-surface text-accent font-bold '
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              Bulanan
            </button>
          </div>
        </div>
      </div>

      {/* Chart Body */}
      <div className="p-4 md:p-6 flex-1 flex flex-col justify-between">
        {isEmpty ? (
          <div className="min-h-[220px] flex flex-col items-center justify-center text-center p-6 bg-subtle/20 rounded-lg border border-dashed border-line/50">
            
            <p className="text-sm font-semibold text-ink">
              Tidak ada data penjualan pada periode ini
            </p>
            <p className="text-xs text-ink-muted mt-1 max-w-sm">
              Grafik penjualan akan terisi otomatis berdasarkan transaksi kasir berstatus PAID.
            </p>
          </div>
        ) : (
          <div className="relative w-full aspect-[2.6/1] min-h-[220px]">
            <svg
              viewBox={`0 0 ${width} ${height}`}
              className="w-full h-full overflow-visible"
              preserveAspectRatio="none"
            >
              <defs>
                <linearGradient id="reportTrendGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--color-accent)" stopOpacity="0.22" />
                  <stop offset="100%" stopColor="var(--color-accent)" stopOpacity="0.0" />
                </linearGradient>
              </defs>

              {/* Grid Lines */}
              {[0, 0.25, 0.5, 0.75, 1].map((ratio, i) => {
                const y = paddingY + ratio * (height - paddingY * 2);
                return (
                  <line
                    key={i}
                    x1={paddingX}
                    y1={y}
                    x2={width - paddingX}
                    y2={y}
                    stroke="var(--color-line)"
                    strokeOpacity="0.35"
                    strokeDasharray="4 4"
                  />
                );
              })}

              {/* Area Gradient Fill */}
              {areaPath && <path d={areaPath} fill="url(#reportTrendGrad)" />}

              {/* Main Line */}
              {linePath && (
                <path
                  d={linePath}
                  fill="none"
                  stroke="var(--color-accent)"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}

              {/* Points */}
              {aggregatedPoints.map((p, i) => {
                const cx = getX(i);
                const cy = getY(p.sales);
                const isHovered = hoveredIdx === i;

                return (
                  <g key={p.key} className="cursor-pointer">
                    {isHovered && (
                      <line
                        x1={cx}
                        y1={paddingY}
                        x2={cx}
                        y2={height - paddingY}
                        stroke="var(--color-ink-muted)"
                        strokeWidth="1.5"
                        strokeDasharray="3 3"
                      />
                    )}
                    {isHovered && (
                      <circle cx={cx} cy={cy} r="7" fill="var(--color-accent)" fillOpacity="0.18" />
                    )}
                    <circle
                      cx={cx}
                      cy={cy}
                      r={isHovered ? '4.5' : pointsCount > 15 ? '2.5' : '3.5'}
                      fill="var(--color-accent)"
                      stroke="var(--color-surface)"
                      strokeWidth="1.5"
                    />
                    <rect
                      x={cx - (stepX || 30) / 2}
                      y={0}
                      width={stepX || 30}
                      height={height}
                      fill="transparent"
                      onMouseEnter={() => setHoveredIdx(i)}
                      onMouseLeave={() => setHoveredIdx(null)}
                    />
                  </g>
                );
              })}
            </svg>

            {/* Hover Tooltip */}
            {hoveredIdx !== null && aggregatedPoints[hoveredIdx] && (
              <div
                className="absolute z-20 pointer-events-none bg-surface border border-line shadow-lg rounded-lg p-3 text-xs min-w-[160px] transition-all -translate-x-1/2 -translate-y-full mb-3"
                style={{
                  left: `${(getX(hoveredIdx) / width) * 100}%`,
                  top: `${(getY(aggregatedPoints[hoveredIdx].sales) / height) * 100}%`,
                }}
              >
                <p className="font-semibold text-ink border-b border-line/30 pb-1 mb-1.5 flex items-center justify-between">
                  <span>{aggregatedPoints[hoveredIdx].label}</span>
                  <span className="text-xs text-ink-muted font-normal">WIB</span>
                </p>
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-ink-muted">Penjualan:</span>
                    <span className="font-bold text-accent">
                      {aggregatedPoints[hoveredIdx].salesFormatted}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-ink-muted">Transaksi:</span>
                    <span className="font-semibold text-ink">
                      {aggregatedPoints[hoveredIdx].orders} transaksi
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Axis Labels */}
        <div className="flex justify-between items-center text-xs font-medium text-ink-muted pt-2 border-t border-line/20 mt-2 px-2 overflow-x-hidden">
          {aggregatedPoints.length > 0 && (
            <>
              <span>{aggregatedPoints[0].label}</span>
              {aggregatedPoints.length > 2 && (
                <span>
                  {aggregatedPoints[Math.floor(aggregatedPoints.length / 2)].label}
                </span>
              )}
              {aggregatedPoints.length > 1 && (
                <span>{aggregatedPoints[aggregatedPoints.length - 1].label}</span>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

