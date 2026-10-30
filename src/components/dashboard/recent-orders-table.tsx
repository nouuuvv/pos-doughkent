import * as React from 'react';
import Link from 'next/link';
import { Order } from '@/types';
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from '@/components/ui/table';
import { ProductionStatusBadge, PaymentStatusBadge } from '@/components/ui/badge';

export interface RecentOrdersTableProps {
  orders: Order[];
}

export function RecentOrdersTable({ orders }: RecentOrdersTableProps) {
  return (
    <div className="bg-surface-container-lowest border border-outline-variant rounded-xl shadow-2xs overflow-hidden">
      <div className="p-4 md:p-5 flex items-center justify-between border-b border-outline-variant/30">
        <div>
          <h3 className="font-semibold text-base md:text-lg text-on-surface">Recent Orders</h3>
          <p className="text-xs text-on-surface-variant mt-0.5">
            Latest operational order activity
          </p>
        </div>
        <Link
          href="/orders"
          className="text-xs font-semibold text-primary hover:text-primary-container transition-colors flex items-center gap-1"
        >
          View All Orders
          <span className="material-symbols-outlined text-[16px]">chevron_right</span>
        </Link>
      </div>

      <div className="p-0">

        <Table>
          <TableHeader>
            <tr>
              <TableHead>Order</TableHead>
              <TableHead>Customer</TableHead>
              <TableHead className="hidden lg:table-cell">Items</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Total</TableHead>
            </tr>
          </TableHeader>
          <TableBody>
            {orders.map((order) => (
              <TableRow key={order.id}>
                {/* Order Number & Pickup */}
                <TableCell className="font-medium text-xs md:text-sm">
                  <div className="font-semibold text-primary">{order.orderNumber}</div>
                  <div className="text-[11px] text-on-surface-variant">
                    {order.pickupTime}
                  </div>
                </TableCell>

                {/* Customer */}
                <TableCell>
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-full bg-surface-container-high flex items-center justify-center text-xs font-semibold text-primary">
                      {order.customerName.charAt(0)}
                    </div>
                    <div className="truncate max-w-[120px] md:max-w-[160px]">
                      <p className="font-medium text-xs md:text-sm truncate text-on-surface">
                        {order.customerName}
                      </p>
                      <p className="text-[11px] text-on-surface-variant truncate">
                        {order.customerPhone}
                      </p>
                    </div>
                  </div>
                </TableCell>

                {/* Items summary */}
                <TableCell className="hidden lg:table-cell max-w-[200px] truncate text-xs text-on-surface-variant">
                  {order.itemsSummary}
                </TableCell>

                {/* Production & Payment Status */}
                <TableCell>
                  <div className="flex flex-col gap-1 items-start">
                    {order.productionStatus && <ProductionStatusBadge status={order.productionStatus} />}
                    <PaymentStatusBadge status={order.paymentStatus} />
                  </div>
                </TableCell>

                {/* Total */}
                <TableCell className="text-right font-semibold text-xs md:text-sm text-on-surface">
                  {order.totalAmountFormatted}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

