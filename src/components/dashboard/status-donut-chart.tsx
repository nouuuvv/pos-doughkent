'use client';

import * as React from 'react';
import { OrderStatusDistribution } from '@/types';

export interface StatusDonutChartProps {
  distribution: OrderStatusDistribution[];
}

export function StatusDonutChart({ distribution }: StatusDonutChartProps) {
  const [hoveredIdx, setHoveredIdx] = React.useState<number | null>(null);

  const totalOrders = distribution.reduce((sum, item) => sum + item.count, 0);

  // SVG parameters
  const size = 180;
  const strokeWidth = 26;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  // Precompute segment dash arrays and offsets pure-functionally
  const segments = React.useMemo(() => {
    return distribution.map((item, index) => {
      const priorPercentageSum = distribution
        .slice(0, index)
        .reduce((sum, d) => sum + d.percentage, 0);
      const dashLength = (item.percentage / 100) * circumference;
      const dashOffset = -((priorPercentageSum / 100) * circumference);
      return {
        ...item,
        dashLength,
        dashOffset,
      };
    });
  }, [distribution, circumference]);

  return (
    <div className="bg-surface-container-lowest border border-outline-variant rounded-xl shadow-2xs overflow-hidden flex flex-col">
      <div className="p-4 md:p-5 border-b border-outline-variant/30">
        <h3 className="font-semibold text-base md:text-lg text-on-surface">Order Status Distribution</h3>
        <p className="text-xs text-on-surface-variant mt-0.5">Current operational queue</p>
      </div>

      <div className="p-4 md:p-5 flex-1 flex flex-col items-center justify-between gap-4">

        {/* SVG Donut */}
        <div className="relative w-[180px] h-[180px] flex items-center justify-center">
          <svg
            width={size}
            height={size}
            viewBox={`0 0 ${size} ${size}`}
            className="transform -rotate-90 overflow-visible"
          >
            {/* Background base circle */}
            <circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="transparent"
              stroke="#efeeec"
              strokeWidth={strokeWidth}
            />

            {/* Segments */}
            {segments.map((item, idx) => {
              const isHovered = hoveredIdx === idx;

              return (
                <circle
                  key={item.status}
                  cx={size / 2}
                  cy={size / 2}
                  r={radius}
                  fill="transparent"
                  stroke={item.colorHex}
                  strokeWidth={isHovered ? strokeWidth + 4 : strokeWidth}
                  strokeDasharray={`${item.dashLength} ${circumference - item.dashLength}`}
                  strokeDashoffset={item.dashOffset}
                  strokeLinecap="round"
                  className="transition-all duration-200 cursor-pointer"
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                />
              );
            })}
          </svg>

          {/* Center Info Text */}
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center">
            {hoveredIdx !== null ? (
              <>
                <span className="text-xl font-bold text-on-surface leading-none">
                  {distribution[hoveredIdx].count}
                </span>
                <span className="text-[11px] font-semibold text-primary mt-0.5">
                  {distribution[hoveredIdx].label}
                </span>
                <span className="text-[10px] text-on-surface-variant">
                  {distribution[hoveredIdx].percentage}%
                </span>
              </>
            ) : (
              <>
                <span className="text-2xl font-bold text-on-surface leading-none">
                  {totalOrders}
                </span>
                <span className="text-xs font-medium text-on-surface-variant mt-0.5">
                  Total Orders
                </span>
              </>
            )}
          </div>
        </div>

        {/* Legend */}
        <div className="grid grid-cols-2 gap-x-4 gap-y-2 w-full pt-2 border-t border-outline-variant/20">
          {distribution.map((item, idx) => (
            <div
              key={item.status}
              className={`flex items-center justify-between text-xs cursor-pointer p-1 rounded-md transition-colors ${
                hoveredIdx === idx ? 'bg-surface-container-high font-semibold' : ''
              }`}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
            >
              <div className="flex items-center gap-1.5 truncate">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: item.colorHex }}
                />
                <span className="text-on-surface-variant truncate">{item.label}</span>
              </div>
              <span className="font-semibold text-on-surface shrink-0 ml-1">
                {item.count}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

