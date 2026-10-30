'use client';

import * as React from 'react';
import { CashflowPoint } from '@/types';

export interface CashflowChartProps {
  data: CashflowPoint[];
}

export function CashflowChart({ data }: CashflowChartProps) {
  const [hoveredIdx, setHoveredIdx] = React.useState<number | null>(null);

  // Chart dimensions
  const height = 200;
  const width = 600;
  const paddingX = 40;
  const paddingY = 25;

  const maxVal = Math.max(...data.flatMap((d) => [d.revenue, d.expense])) * 1.15;

  const pointsCount = data.length;
  const stepX = (width - paddingX * 2) / (pointsCount - 1);

  const getX = (index: number) => paddingX + index * stepX;
  const getY = (val: number) => height - paddingY - (val / maxVal) * (height - paddingY * 2);

  // Build SVG path strings
  const revenuePoints = data.map((d, i) => `${getX(i)},${getY(d.revenue)}`);
  const expensePoints = data.map((d, i) => `${getX(i)},${getY(d.expense)}`);

  const revenuePath = `M ${revenuePoints.join(' L ')}`;
  const expensePath = `M ${expensePoints.join(' L ')}`;

  const revenueArea = `M ${getX(0)},${height - paddingY} L ${revenuePoints.join(' L ')} L ${getX(pointsCount - 1)},${height - paddingY} Z`;

  return (
    <div className="bg-surface-container-lowest border border-outline-variant rounded-xl shadow-2xs overflow-hidden flex flex-col">
      <div className="p-4 md:p-5 flex flex-row items-center justify-between border-b border-outline-variant/30">
        <div>
          <h3 className="font-semibold text-base md:text-lg text-on-surface">Cashflow Overview</h3>
          <p className="text-xs text-on-surface-variant mt-0.5">Revenue vs Operational Expenses</p>
        </div>
        <div className="flex items-center gap-4 text-xs font-medium">
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-primary" />
            <span className="text-on-surface">Revenue</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-error" />
            <span className="text-on-surface">Expense</span>
          </div>
        </div>
      </div>

      <div className="p-4 md:p-6 flex-1 flex flex-col justify-between">

        <div className="relative w-full aspect-[2.8/1] min-h-[190px]">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full h-full overflow-visible"
            preserveAspectRatio="none"
          >
            <defs>
              <linearGradient id="revenueGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#553722" stopOpacity="0.18" />
                <stop offset="100%" stopColor="#553722" stopOpacity="0.0" />
              </linearGradient>
            </defs>

            {/* Horizontal Grid lines */}
            {[0, 0.33, 0.66, 1].map((ratio, i) => {
              const y = paddingY + ratio * (height - paddingY * 2);
              return (
                <line
                  key={i}
                  x1={paddingX}
                  y1={y}
                  x2={width - paddingX}
                  y2={y}
                  stroke="#d4c3ba"
                  strokeOpacity="0.35"
                  strokeDasharray="4 4"
                />
              );
            })}

            {/* Revenue Gradient Fill Area */}
            <path d={revenueArea} fill="url(#revenueGrad)" />

            {/* Expense Line */}
            <path
              d={expensePath}
              fill="none"
              stroke="#ba1a1a"
              strokeWidth="2"
              strokeDasharray="4 2"
            />

            {/* Revenue Main Line */}
            <path
              d={revenuePath}
              fill="none"
              stroke="#553722"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* Interactive Points */}
            {data.map((d, i) => {
              const x = getX(i);
              const revY = getY(d.revenue);
              const expY = getY(d.expense);
              const isHovered = hoveredIdx === i;

              return (
                <g
                  key={i}
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredIdx(i)}
                  onMouseLeave={() => setHoveredIdx(null)}
                >
                  {/* Invisible touch/hover target */}
                  <rect
                    x={x - stepX / 2}
                    y={0}
                    width={stepX}
                    height={height}
                    fill="transparent"
                  />

                  {/* Vertical guide line on hover */}
                  {isHovered && (
                    <line
                      x1={x}
                      y1={paddingY}
                      x2={x}
                      y2={height - paddingY}
                      stroke="#553722"
                      strokeOpacity="0.4"
                      strokeWidth="1.5"
                    />
                  )}

                  {/* Revenue Point */}
                  <circle
                    cx={x}
                    cy={revY}
                    r={isHovered ? 5 : 3.5}
                    fill="#ffffff"
                    stroke="#553722"
                    strokeWidth="2.5"
                    className="transition-all duration-150"
                  />

                  {/* Expense Point */}
                  <circle
                    cx={x}
                    cy={expY}
                    r={isHovered ? 4.5 : 3}
                    fill="#ffffff"
                    stroke="#ba1a1a"
                    strokeWidth="2"
                    className="transition-all duration-150"
                  />

                  {/* X Axis Labels */}
                  <text
                    x={x}
                    y={height - 6}
                    textAnchor="middle"
                    fill={isHovered ? '#1a1c1b' : '#50453e'}
                    fontSize="11"
                    fontWeight={isHovered ? '600' : '400'}
                  >
                    {d.day}
                  </text>
                </g>
              );
            })}
          </svg>

          {/* Hover Tooltip Overlay */}
          {hoveredIdx !== null && (
            <div
              className="absolute pointer-events-none transform -translate-x-1/2 -top-2 bg-on-surface text-surface text-xs rounded-lg px-3 py-2 shadow-lg z-20 whitespace-nowrap"
              style={{
                left: `${(getX(hoveredIdx) / width) * 100}%`,
              }}
            >
              <p className="font-semibold text-primary-fixed">{data[hoveredIdx].date}</p>
              <div className="flex items-center justify-between gap-4 mt-1">
                <span className="text-surface-variant">Revenue:</span>
                <span className="font-medium text-white">
                  Rp {(data[hoveredIdx].revenue / 1000).toLocaleString('id-ID')}k
                </span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="text-surface-variant">Expense:</span>
                <span className="font-medium text-error-container">
                  Rp {(data[hoveredIdx].expense / 1000).toLocaleString('id-ID')}k
                </span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

