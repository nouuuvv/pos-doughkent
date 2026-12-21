'use client';

import * as React from 'react';
import type { SalesTrendPoint, DashboardDateRange } from '@/types/dashboard';
import {
  normalizeSalesTrendInterval,
  expandSingleDayToHourlyBaseline,
  formatChartDateLabel,
  formatSalesTrendCaption,
} from '@/lib/utils/sales-trend-normalizer';
import { formatRupiah } from '@/lib/transaction-calculations';

export interface SalesTrendChartProps {
  salesTrend: SalesTrendPoint[];
  dateRange: DashboardDateRange;
  isLoading: boolean;
}

export function SalesTrendChart({
  salesTrend,
  dateRange,
  isLoading,
}: SalesTrendChartProps) {
  const [hoveredIdx, setHoveredIdx] = React.useState<number | null>(null);

  const isHourly = dateRange.period === 'today' || dateRange.period === 'yesterday';

  // Normalisasi data agar mencakup semua tanggal dalam interval kalender yang dipilih
  const points = React.useMemo(() => {
    const daily = normalizeSalesTrendInterval(salesTrend, dateRange);
    if (isHourly && daily.length === 1) {
      return expandSingleDayToHourlyBaseline(daily[0], daily[0].date);
    }
    return daily;
  }, [salesTrend, dateRange, isHourly]);

  const totalPeriodSales = React.useMemo(() => {
    return points.reduce((acc, p) => acc + p.sales, 0);
  }, [points]);

  const totalPeriodOrders = React.useMemo(() => {
    return points.reduce((acc, p) => acc + p.orders, 0);
  }, [points]);

  const isEmpty = totalPeriodSales === 0 && totalPeriodOrders === 0;

  // Dimensi SVG
  const width = 720;
  const height = 240;
  const paddingX = 48;
  const paddingY = 32;

  const maxVal = React.useMemo(() => {
    const rawMax = Math.max(...points.map((p) => p.sales), 0);
    return rawMax > 0 ? rawMax * 1.15 : 1000000;
  }, [points]);

  const pointsCount = points.length;
  const stepX = pointsCount > 1 ? (width - paddingX * 2) / (pointsCount - 1) : 0;

  const getX = (index: number) => {
    if (pointsCount <= 1) return width / 2;
    return paddingX + index * stepX;
  };

  const getY = (val: number) => {
    if (maxVal === 0) return height - paddingY;
    return height - paddingY - (val / maxVal) * (height - paddingY * 2);
  };

  // Koordinat SVG
  const linePoints = points.map((p, i) => `${getX(i)},${getY(p.sales)}`);
  const linePath = pointsCount > 1 ? `M ${linePoints.join(' L ')}` : '';
  const areaPath =
    pointsCount > 1
      ? `M ${getX(0)},${height - paddingY} L ${linePoints.join(' L ')} L ${getX(pointsCount - 1)},${height - paddingY} Z`
      : '';

  if (isLoading) {
    return (
      <div className="bg-surface border border-line/60 rounded-lg  p-5 flex flex-col justify-between h-[360px] animate-pulse">
        <div className="flex items-center justify-between border-b border-line/20 pb-4">
          <div>
            <div className="h-5 w-36 bg-subtle rounded mb-2" />
            <div className="h-3.5 w-48 bg-subtle rounded" />
          </div>
          <div className="h-7 w-28 bg-subtle rounded" />
        </div>
        <div className="w-full flex-1 flex items-center justify-center">
          <div className="w-full h-40 bg-subtle/40 rounded-lg" />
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
              Tren Penjualan
            </h3>
          </div>
          <p className="text-xs text-ink-muted mt-0.5 font-medium">
            Periode: {formatSalesTrendCaption(dateRange.label, pointsCount, isHourly)}
          </p>
        </div>

        <div className="flex items-center gap-4 text-xs">
          <div className="bg-subtle px-3 py-1.5 rounded-lg border border-line/30 flex items-center gap-2">
            <span className="text-ink-muted font-medium">Total:</span>
            <span className="font-bold text-accent">
              {formatRupiah(totalPeriodSales)}
            </span>
            <span className="text-ink-faint">•</span>
            <span className="font-semibold text-ink">
              {totalPeriodOrders} pesanan
            </span>
          </div>
        </div>
      </div>

      {/* Chart Body */}
      <div className="p-4 md:p-6 flex-1 flex flex-col justify-between">
        {isEmpty ? (
          <div className="flex min-h-[220px] items-center justify-center text-center">
            <p className="text-sm text-ink-muted">Belum ada data transaksi pada periode ini.</p>
          </div>
        ) : (
          <div className="relative w-full aspect-[2.6/1] min-h-[220px]">
            <svg
              viewBox={`0 0 ${width} ${height}`}
              className="w-full h-full overflow-visible"
              preserveAspectRatio="none"
            >
              <defs>
                <linearGradient id="salesTrendGrad" x1="0" y1="0" x2="0" y2="1">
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
                    strokeOpacity="0.4"
                    strokeDasharray="4 4"
                  />
                );
              })}

              {/* Area Gradient Fill */}
              {areaPath && <path d={areaPath} fill="url(#salesTrendGrad)" />}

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

              {/* Interactive Data Points & Hover Triggers */}
              {points.map((p, i) => {
                const cx = getX(i);
                const cy = getY(p.sales);
                const isHovered = hoveredIdx === i;

                return (
                  <g key={p.date} className="cursor-pointer">
                    {/* Vertical guideline on hover */}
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

                    {/* Outer Circle on hover */}
                    {isHovered && (
                      <circle
                        cx={cx}
                        cy={cy}
                        r="7"
                        fill="var(--color-accent)"
                        fillOpacity="0.18"
                      />
                    )}

                    {/* Point Circle */}
                    <circle
                      cx={cx}
                      cy={cy}
                      r={isHovered ? '4.5' : pointsCount > 15 ? '2.5' : '3.5'}
                      fill="var(--color-accent)"
                      stroke="var(--color-surface)"
                      strokeWidth="1.5"
                    />

                    {/* Invisible Hit Area for better touch/mouse target */}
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

            {/* Floating Tooltip */}
            {hoveredIdx !== null && points[hoveredIdx] && (
              <div
                className="absolute z-20 pointer-events-none bg-surface border border-line shadow-lg rounded-lg p-3 text-xs min-w-[150px] transition-all -translate-x-1/2 -translate-y-full mb-3"
                style={{
                  left: `${(getX(hoveredIdx) / width) * 100}%`,
                  top: `${(getY(points[hoveredIdx].sales) / height) * 100}%`,
                }}
              >
                <p className="font-semibold text-ink border-b border-line/30 pb-1 mb-1.5 flex items-center justify-between">
                  <span>{formatChartDateLabel(points[hoveredIdx].date, true)}</span>
                  <span className="text-xs text-ink-muted font-normal">
                    WIB
                  </span>
                </p>
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-ink-muted">Penjualan:</span>
                    <span className="font-bold text-accent">
                      {points[hoveredIdx].salesFormatted}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-ink-muted">Pesanan:</span>
                    <span className="font-semibold text-ink">
                      {points[hoveredIdx].orders} transaksi
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Date Labels Axis */}
        <div className="flex justify-between items-center text-xs font-medium text-ink-muted pt-2 border-t border-line/20 mt-2 px-2 overflow-x-hidden">
          {points.length > 0 && (
            <>
              <span>{formatChartDateLabel(points[0].date)}</span>
              {points.length > 2 && (
                <span>
                  {formatChartDateLabel(points[Math.floor(points.length / 2)].date)}
                </span>
              )}
              {points.length > 1 && (
                <span>{formatChartDateLabel(points[points.length - 1].date)}</span>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

