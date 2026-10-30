'use client';

import * as React from 'react';
import Link from 'next/link';
import { Order } from '@/types';
import { useOrders } from '@/context/orders-context';
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from '@/components/ui/table';
import { PaymentStatusBadge } from '@/components/ui/badge';
import { OrderDetailDrawer } from '@/components/orders/order-detail-drawer';
import { ReceiptPreviewModal } from '@/components/orders/receipt-preview-modal';
import { formatRupiah } from '@/lib/transaction-calculations';

export function ActiveOrdersSection() {
  const { orders } = useOrders();
  const [selectedOrderId, setSelectedOrderId] = React.useState<string | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = React.useState(false);
  const [receiptOrder, setReceiptOrder] = React.useState<Order | null>(null);
  const [isReceiptModalOpen, setIsReceiptModalOpen] = React.useState(false);

  // Take the 5 most recent transactions
  const recentOrders = React.useMemo(() => {
    return orders.slice(0, 5);
  }, [orders]);

  const selectedOrder = React.useMemo(() => {
    if (!selectedOrderId) return null;
    return orders.find((o) => o.id === selectedOrderId) || null;
  }, [selectedOrderId, orders]);

  const handleOpenDetail = (order: Order) => {
    setSelectedOrderId(order.id);
    setIsDrawerOpen(true);
  };

  const handleCloseDetail = () => {
    setIsDrawerOpen(false);
    setSelectedOrderId(null);
  };

  const handleOpenReceipt = (order: Order, e: React.MouseEvent) => {
    e.stopPropagation();
    setReceiptOrder(order);
    setIsReceiptModalOpen(true);
  };

  const formatOrderTime = (isoString?: string) => {
    if (!isoString) return 'Hari ini';
    try {
      const d = new Date(isoString);
      return d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    } catch {
      return isoString;
    }
  };

  return (
    <>
      <div className="bg-surface-container-lowest border border-outline-variant rounded-2xl shadow-2xs overflow-hidden">
        {/* Section Header */}
        <div className="p-4 md:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-outline-variant/30 bg-surface-container-low/40">
          <div>
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[20px] text-primary">
                receipt_long
              </span>
              <h2 className="font-bold text-base md:text-lg text-on-surface">Transaksi Terkini</h2>
              <span className="bg-primary-container text-on-primary text-xs font-bold px-2 py-0.5 rounded-full">
                {orders.length} Transaksi
              </span>
            </div>
            <p className="text-xs text-on-surface-variant mt-0.5">
              Pantau aktivitas penjualan kasir terbaru dan status pelunasan pelanggan.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/orders"
              className="text-xs font-semibold text-primary hover:text-primary-container transition-colors flex items-center gap-1 cursor-pointer"
            >
              <span>Lihat Semua Riwayat</span>
              <span className="material-symbols-outlined text-[16px]">chevron_right</span>
            </Link>
          </div>
        </div>

        {/* Recent Transactions Table */}
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <tr className="border-b border-outline-variant bg-surface-container-low/30">
                <TableHead className="py-3 px-4 font-bold text-xs text-on-surface-variant">
                  No. Transaksi
                </TableHead>
                <TableHead className="py-3 px-4 font-bold text-xs text-on-surface-variant">
                  Waktu
                </TableHead>
                <TableHead className="py-3 px-4 font-bold text-xs text-on-surface-variant">
                  Pelanggan
                </TableHead>
                <TableHead className="py-3 px-4 font-bold text-xs text-on-surface-variant min-w-[200px]">
                  Rincian Produk
                </TableHead>
                <TableHead className="py-3 px-4 font-bold text-xs text-on-surface-variant">
                  Total
                </TableHead>
                <TableHead className="py-3 px-4 font-bold text-xs text-on-surface-variant">
                  Metode
                </TableHead>
                <TableHead className="py-3 px-4 font-bold text-xs text-on-surface-variant">
                  Status
                </TableHead>
                <TableHead className="py-3 px-4 font-bold text-xs text-on-surface-variant text-right">
                  Aksi
                </TableHead>
              </tr>
            </TableHeader>
            <TableBody>
              {recentOrders.length > 0 ? (
                recentOrders.map((order) => {
                  return (
                    <TableRow
                      key={order.id}
                      onClick={() => handleOpenDetail(order)}
                      className="cursor-pointer hover:bg-surface-container-high/40 transition-colors border-b border-outline-variant/30"
                    >
                      <TableCell className="py-3.5 px-4 font-mono font-bold text-xs text-on-surface">
                        {order.orderNumber}
                      </TableCell>
                      <TableCell className="py-3.5 px-4 text-xs text-on-surface-variant whitespace-nowrap">
                        {formatOrderTime(order.createdAt)}
                      </TableCell>
                      <TableCell className="py-3.5 px-4">
                        <div className="min-w-0">
                          <p className="font-semibold text-xs text-on-surface">
                            {order.customerName || 'Pelanggan Umum'}
                          </p>
                          {order.customerPhone && (
                            <p className="text-[11px] text-on-surface-variant truncate">
                              {order.customerPhone}
                            </p>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="py-3.5 px-4 text-xs text-on-surface-variant max-w-xs truncate">
                        {order.itemsSummary}
                      </TableCell>
                      <TableCell className="py-3.5 px-4 font-bold text-xs md:text-sm text-primary whitespace-nowrap">
                        {order.totalAmountFormatted || formatRupiah(order.totalAmount)}
                      </TableCell>
                      <TableCell className="py-3.5 px-4 text-xs font-medium text-on-surface whitespace-nowrap">
                        {order.paymentMethod || 'Tunai'}
                      </TableCell>
                      <TableCell className="py-3.5 px-4 whitespace-nowrap">
                        <PaymentStatusBadge status={order.paymentStatus} />
                      </TableCell>
                      <TableCell className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div
                          className="flex items-center justify-end gap-1.5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={(e) => handleOpenReceipt(order, e)}
                            className="p-1.5 rounded-lg border border-outline-variant hover:bg-surface-container-high text-on-surface-variant hover:text-primary transition-colors cursor-pointer"
                            title="Cetak Struk"
                          >
                            <span className="material-symbols-outlined text-[17px]">print</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenDetail(order)}
                            className="px-2.5 py-1 rounded-lg bg-surface-container-high hover:bg-surface-container-highest text-primary text-xs font-semibold transition-colors cursor-pointer"
                          >
                            Detail
                          </button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })
              ) : (
                <TableRow>
                  <TableCell colSpan={8} className="py-10 text-center">
                    <div className="flex flex-col items-center justify-center gap-1.5 text-on-surface-variant">
                      <span className="material-symbols-outlined text-3xl text-outline">
                        receipt_long
                      </span>
                      <p className="font-semibold text-xs text-on-surface">
                        Belum ada transaksi hari ini
                      </p>
                      <Link
                        href="/pos"
                        className="mt-1 text-xs font-bold text-primary hover:underline"
                      >
                        Mulai transaksi kasir baru →
                      </Link>
                    </div>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* Order Detail Drawer */}
      <OrderDetailDrawer
        order={selectedOrder}
        isOpen={isDrawerOpen}
        onClose={handleCloseDetail}
      />

      {/* Receipt Preview Modal */}
      <ReceiptPreviewModal
        order={receiptOrder}
        isOpen={isReceiptModalOpen}
        onClose={() => {
          setIsReceiptModalOpen(false);
          setReceiptOrder(null);
        }}
      />
    </>
  );
}
