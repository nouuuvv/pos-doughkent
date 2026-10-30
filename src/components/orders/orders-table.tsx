'use client';

import * as React from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Order } from '@/types';
import { PaymentStatusBadge } from '@/components/ui/badge';
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from '@/components/ui/table';
import { OrderDetailDrawer } from './order-detail-drawer';
import { ReceiptPreviewModal } from './receipt-preview-modal';
import { CreateOrderModal } from './create-order-modal';
import { formatRupiah } from '@/lib/transaction-calculations';
import {
  fetchOrders,
  fetchOrderReceipt,
  type TabCounts,
} from '@/lib/services/orders-service';
import type { RecordPaymentPayload } from '@/context/orders-context';

export interface OrdersTableProps {
  initialOrders?: Order[];
  onCreateTrigger?: (openFn: () => void) => void;
}

type PaymentTabFilter = 'ALL' | 'PAID' | 'UNPAID';

function OrdersTableContent({ onCreateTrigger }: OrdersTableProps) {
  const searchParams = useSearchParams();

  // Read initial filter from URL if present
  const initialPaymentParam = searchParams.get('payment') as PaymentTabFilter | null;

  // Filter States
  const [activeTab, setActiveTab] = React.useState<PaymentTabFilter>(
    initialPaymentParam || 'ALL'
  );
  const [searchQuery, setSearchQuery] = React.useState('');
  const [debouncedSearchQuery, setDebouncedSearchQuery] = React.useState('');
  const [paymentMethodFilter, setPaymentMethodFilter] = React.useState<string>('ALL');
  const [dateFilter, setDateFilter] = React.useState<'ALL' | 'TODAY'>('ALL');

  // Pagination & Data States
  const [orders, setOrders] = React.useState<Order[]>([]);
  const [isLoading, setIsLoading] = React.useState<boolean>(true);
  const [error, setError] = React.useState<string | null>(null);
  const [page, setPage] = React.useState<number>(1);
  const [pageSize] = React.useState<number>(10);
  const [totalCount, setTotalCount] = React.useState<number>(0);
  const [totalPages, setTotalPages] = React.useState<number>(1);
  const [tabCounts, setTabCounts] = React.useState<TabCounts>({
    ALL: 0,
    PAID: 0,
    UNPAID: 0,
  });

  // Modals & Drawers
  const [selectedOrderId, setSelectedOrderId] = React.useState<string | null>(null);
  const [isDetailDrawerOpen, setIsDetailDrawerOpen] = React.useState(false);
  const [isCreateModalOpen, setIsCreateModalOpen] = React.useState(false);
  const [receiptOrder, setReceiptOrder] = React.useState<Order | null>(null);
  const [isReceiptModalOpen, setIsReceiptModalOpen] = React.useState(false);
  const [isLoadingReceipt, setIsLoadingReceipt] = React.useState(false);

  // Debounce search query input (300ms)
  React.useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearchQuery(searchQuery);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Reset to page 1 whenever any filter changes
  React.useEffect(() => {
    setPage(1);
  }, [activeTab, paymentMethodFilter, dateFilter, debouncedSearchQuery]);

  // Expose open trigger if requested by parent
  React.useEffect(() => {
    if (onCreateTrigger) {
      onCreateTrigger(() => setIsCreateModalOpen(true));
    }
  }, [onCreateTrigger]);

  // Load orders from Supabase service layer
  const loadOrders = React.useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const result = await fetchOrders({
        page,
        pageSize,
        paymentStatus: activeTab,
        paymentMethod: paymentMethodFilter,
        searchQuery: debouncedSearchQuery,
        dateFilter,
      });

      setOrders(result.orders);
      setTotalCount(result.totalCount);
      setTotalPages(result.totalPages);
      setTabCounts(result.counts);
    } catch (err: unknown) {
      console.error('Failed to load orders from Supabase:', err);
      const msg =
        err instanceof Error
          ? err.message
          : 'Terjadi kesalahan saat memuat data transaksi dari database.';
      setError(msg);
    } finally {
      setIsLoading(false);
    }
  }, [page, pageSize, activeTab, paymentMethodFilter, debouncedSearchQuery, dateFilter]);

  React.useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  const handleCreateOrder = (newOrder: Order) => {
    setOrders((prev) => [newOrder, ...prev]);
    setSelectedOrderId(newOrder.id);
    setIsDetailDrawerOpen(true);
  };

  const selectedOrder = React.useMemo(() => {
    if (!selectedOrderId) return null;
    return orders.find((o) => o.id === selectedOrderId) || null;
  }, [selectedOrderId, orders]);

  const handleOpenDetail = (order: Order) => {
    setSelectedOrderId(order.id);
    setIsDetailDrawerOpen(true);
  };

  const handleCloseDetail = () => {
    setIsDetailDrawerOpen(false);
    setSelectedOrderId(null);
  };

  const handleOpenReceipt = async (order: Order, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setIsLoadingReceipt(true);
    try {
      // Attempt to fetch official RPC receipt snapshot from Supabase
      const officialReceipt = await fetchOrderReceipt(order.id);
      setReceiptOrder(officialReceipt || order);
    } catch (err) {
      console.warn('Fallback to row snapshot for receipt preview:', err);
      setReceiptOrder(order);
    } finally {
      setIsLoadingReceipt(false);
      setIsReceiptModalOpen(true);
    }
  };

  const handleRecordPayment = (orderId: string, paymentData: RecordPaymentPayload) => {
    // Optimistic in-memory update for UI drawer
    setOrders((prev) =>
      prev.map((o) =>
        o.id === orderId
          ? {
              ...o,
              paymentStatus: 'PAID',
              paymentMethod: paymentData.paymentMethod,
              paymentMethodDescription: paymentData.paymentMethodDescription,
              paymentAmount: paymentData.paymentAmount,
              paymentAmountFormatted: paymentData.paymentAmountFormatted,
              cashReceived: paymentData.cashReceived,
              cashReceivedFormatted: paymentData.cashReceivedFormatted,
              changeAmount: paymentData.changeAmount,
              changeAmountFormatted: paymentData.changeAmountFormatted,
              paidAt: paymentData.paidAt,
            }
          : o
      )
    );
  };

  // Distinct payment methods from existing orders
  const availableMethods = React.useMemo(() => {
    const set = new Set<string>();
    orders.forEach((o) => {
      if (o.paymentMethod) set.add(o.paymentMethod);
    });
    return Array.from(set);
  }, [orders]);

  // Format date helper
  const formatDateTime = (isoString?: string) => {
    if (!isoString) return 'Hari ini';
    try {
      const d = new Date(isoString);
      return d.toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return isoString;
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl md:text-[30px] font-bold text-on-surface tracking-tight leading-tight">
              Riwayat Transaksi
            </h1>
            <span className="bg-primary-container text-on-primary text-xs font-bold px-2.5 py-0.5 rounded-full">
              {tabCounts.ALL} Total
            </span>
          </div>
          <p className="text-xs md:text-sm text-on-surface-variant mt-1">
            Daftar lengkap transaksi penjualan kasir, status pembayaran, dan cetak struk dari database.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsCreateModalOpen(true)}
            className="px-4 py-2.5 bg-primary-container text-on-primary rounded-xl text-xs md:text-sm font-bold hover:bg-surface-tint transition-all flex items-center gap-2 shadow-sm active:scale-[0.98] cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">add</span>
            <span>Buat Pesanan</span>
          </button>
          <Link
            href="/pos"
            className="px-3.5 py-2.5 bg-surface-container-low hover:bg-surface-container-high border border-outline-variant text-on-surface rounded-xl text-xs md:text-sm font-semibold transition-colors flex items-center gap-1.5 shadow-2xs cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">point_of_sale</span>
            <span>Buka Kasir POS</span>
          </Link>
        </div>
      </div>

      {/* Main Container Card */}
      <div className="bg-surface-container-lowest border border-outline-variant rounded-2xl shadow-2xs overflow-hidden">
        {/* Payment Status Tabs */}
        <div className="flex border-b border-outline-variant bg-surface-container-low/40 px-4 pt-2 gap-2 overflow-x-auto hide-scrollbar">
          {[
            { key: 'ALL' as const, label: 'Semua Transaksi', count: tabCounts.ALL },
            { key: 'PAID' as const, label: 'Lunas', count: tabCounts.PAID },
            { key: 'UNPAID' as const, label: 'Belum Dibayar', count: tabCounts.UNPAID },
          ].map((tab) => {
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`pb-3 px-3 text-xs md:text-sm font-semibold border-b-2 transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'border-primary text-primary font-bold'
                    : 'border-transparent text-on-surface-variant hover:text-on-surface'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`text-[10px] px-2 py-0.5 rounded-full ${
                    isActive
                      ? 'bg-primary-container text-on-primary'
                      : 'bg-surface-container-high text-on-surface-variant'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Search & Filter Toolbar */}
        <div className="p-4 border-b border-outline-variant/30 bg-surface-container-low/20 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          {/* Search Input */}
          <div className="relative flex-1 max-w-md">
            <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-outline text-[18px]">
              search
            </span>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari no. transaksi, pelanggan, atau telepon..."
              className="w-full pl-9 pr-8 py-2 bg-surface-container-lowest border border-outline-variant rounded-xl text-xs md:text-sm text-on-surface placeholder:text-outline focus:border-primary focus:ring-1 focus:ring-primary outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-outline hover:text-on-surface p-1"
                aria-label="Hapus kata kunci"
              >
                <span className="material-symbols-outlined text-[16px]">close</span>
              </button>
            )}
          </div>

          {/* Filters: Method & Date */}
          <div className="flex items-center gap-2 flex-wrap">
            {/* Payment Method Filter */}
            <div className="relative">
              <select
                value={paymentMethodFilter}
                onChange={(e) => setPaymentMethodFilter(e.target.value)}
                className="appearance-none bg-surface-container-lowest border border-outline-variant rounded-xl pl-3 pr-7 py-2 text-xs text-on-surface font-medium focus:border-primary focus:ring-1 focus:ring-primary outline-none cursor-pointer"
              >
                <option value="ALL">Semua Metode</option>
                <option value="Tunai">Tunai</option>
                <option value="QRIS">QRIS</option>
                <option value="Transfer Bank">Transfer Bank</option>
                <option value="Lainnya">Lainnya</option>
                {availableMethods
                  .filter((m) => !['Tunai', 'QRIS', 'Transfer Bank', 'Lainnya'].includes(m))
                  .map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
              </select>
              <span className="material-symbols-outlined text-outline text-[16px] absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none">
                arrow_drop_down
              </span>
            </div>

            {/* Date Filter */}
            <div className="relative">
              <select
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value as 'ALL' | 'TODAY')}
                className="appearance-none bg-surface-container-lowest border border-outline-variant rounded-xl pl-3 pr-7 py-2 text-xs text-on-surface font-medium focus:border-primary focus:ring-1 focus:ring-primary outline-none cursor-pointer"
              >
                <option value="ALL">Semua Tanggal</option>
                <option value="TODAY">Hari Ini</option>
              </select>
              <span className="material-symbols-outlined text-outline text-[16px] absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none">
                arrow_drop_down
              </span>
            </div>

            {(searchQuery || paymentMethodFilter !== 'ALL' || dateFilter !== 'ALL') && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setPaymentMethodFilter('ALL');
                  setDateFilter('ALL');
                }}
                className="px-2.5 py-1.5 text-xs text-primary hover:text-primary-container font-semibold transition-colors cursor-pointer"
              >
                Reset
              </button>
            )}
          </div>
        </div>

        {/* Transaction Table */}
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <tr className="border-b border-outline-variant bg-surface-container-low/40">
                <TableHead className="py-3 px-4 font-bold text-xs text-on-surface-variant">
                  No. Transaksi
                </TableHead>
                <TableHead className="py-3 px-4 font-bold text-xs text-on-surface-variant">
                  Tanggal &amp; Waktu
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
                  Status Pembayaran
                </TableHead>
                <TableHead className="py-3 px-4 font-bold text-xs text-on-surface-variant text-right">
                  Aksi
                </TableHead>
              </tr>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                /* Loading Skeleton Rows */
                Array.from({ length: 5 }).map((_, idx) => (
                  <TableRow key={`skeleton-row-${idx}`} className="animate-pulse border-b border-outline-variant/20">
                    <TableCell className="py-4 px-4">
                      <div className="h-4 bg-surface-container-high rounded w-24 mb-1"></div>
                      <div className="h-3 bg-surface-container rounded w-16"></div>
                    </TableCell>
                    <TableCell className="py-4 px-4">
                      <div className="h-4 bg-surface-container-high rounded w-28"></div>
                    </TableCell>
                    <TableCell className="py-4 px-4">
                      <div className="h-4 bg-surface-container-high rounded w-32 mb-1"></div>
                      <div className="h-3 bg-surface-container rounded w-20"></div>
                    </TableCell>
                    <TableCell className="py-4 px-4">
                      <div className="h-4 bg-surface-container-high rounded w-44"></div>
                    </TableCell>
                    <TableCell className="py-4 px-4">
                      <div className="h-4 bg-surface-container-high rounded w-20"></div>
                    </TableCell>
                    <TableCell className="py-4 px-4">
                      <div className="h-4 bg-surface-container-high rounded w-16"></div>
                    </TableCell>
                    <TableCell className="py-4 px-4">
                      <div className="h-5 bg-surface-container-high rounded-full w-14"></div>
                    </TableCell>
                    <TableCell className="py-4 px-4 text-right">
                      <div className="h-7 bg-surface-container-high rounded w-16 ml-auto"></div>
                    </TableCell>
                  </TableRow>
                ))
              ) : error ? (
                /* Error State */
                <TableRow>
                  <TableCell colSpan={8} className="py-12 text-center">
                    <div className="flex flex-col items-center justify-center gap-2 text-error">
                      <span className="material-symbols-outlined text-4xl">error</span>
                      <p className="font-semibold text-sm">Gagal Memuat Riwayat Transaksi</p>
                      <p className="text-xs text-on-surface-variant max-w-md">{error}</p>
                      <button
                        type="button"
                        onClick={loadOrders}
                        className="mt-2 px-3.5 py-1.5 bg-primary text-on-primary rounded-xl text-xs font-bold hover:bg-surface-tint transition-all flex items-center gap-1.5 shadow-2xs cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[16px]">refresh</span>
                        <span>Coba Lagi</span>
                      </button>
                    </div>
                  </TableCell>
                </TableRow>
              ) : orders.length > 0 ? (
                /* Orders List */
                orders.map((order) => {
                  return (
                    <TableRow
                      key={order.id}
                      onClick={() => handleOpenDetail(order)}
                      className="cursor-pointer hover:bg-surface-container-high/40 transition-colors border-b border-outline-variant/30"
                    >
                      {/* 1. Transaction Number & Cashier */}
                      <TableCell className="py-3.5 px-4 font-mono font-bold text-xs text-on-surface">
                        <div>{order.orderNumber}</div>
                        {order.cashierName && (
                          <div className="text-[10px] text-on-surface-variant flex items-center gap-0.5 font-sans font-normal mt-0.5">
                            <span className="material-symbols-outlined text-[12px] text-outline">
                              badge
                            </span>
                            <span>{order.cashierName}</span>
                          </div>
                        )}
                      </TableCell>

                      {/* 2. Date */}
                      <TableCell className="py-3.5 px-4 text-xs text-on-surface-variant whitespace-nowrap">
                        {formatDateTime(order.createdAt)}
                      </TableCell>

                      {/* 3. Customer */}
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

                      {/* 4. Items Summary */}
                      <TableCell className="py-3.5 px-4 text-xs text-on-surface-variant max-w-xs truncate">
                        {order.itemsSummary}
                      </TableCell>

                      {/* 5. Total */}
                      <TableCell className="py-3.5 px-4 whitespace-nowrap">
                        <div className="font-bold text-xs md:text-sm text-primary">
                          {order.totalAmountFormatted || formatRupiah(order.totalAmount)}
                        </div>
                        {order.discountAmount ? (
                          <div className="text-[10px] text-emerald-700">
                            Disc: -{formatRupiah(order.discountAmount)}
                          </div>
                        ) : null}
                      </TableCell>

                      {/* 6. Payment Method */}
                      <TableCell className="py-3.5 px-4 text-xs font-medium text-on-surface whitespace-nowrap">
                        <span className="flex items-center gap-1">
                          <span className="material-symbols-outlined text-[15px] text-outline">
                            {order.paymentMethod?.toLowerCase().includes('qris')
                              ? 'qr_code_scanner'
                              : order.paymentMethod?.toLowerCase().includes('transfer')
                              ? 'account_balance'
                              : 'payments'}
                          </span>
                          <span>{order.paymentMethod || 'Tunai'}</span>
                        </span>
                      </TableCell>

                      {/* 7. Payment Status */}
                      <TableCell className="py-3.5 px-4 whitespace-nowrap">
                        <PaymentStatusBadge status={order.paymentStatus} />
                      </TableCell>

                      {/* 8. Actions: Cetak Struk & Detail */}
                      <TableCell className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div
                          className="flex items-center justify-end gap-1.5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={(e) => handleOpenReceipt(order, e)}
                            disabled={isLoadingReceipt}
                            className="p-1.5 rounded-lg border border-outline-variant hover:bg-surface-container-high text-on-surface-variant hover:text-primary transition-colors cursor-pointer"
                            title="Cetak Struk Resmi"
                            aria-label={`Cetak Struk ${order.orderNumber}`}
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
                /* Empty State */
                <TableRow>
                  <TableCell colSpan={8} className="py-12 text-center">
                    <div className="flex flex-col items-center justify-center gap-2 text-on-surface-variant">
                      <span className="material-symbols-outlined text-4xl text-outline">
                        receipt_long
                      </span>
                      <p className="font-semibold text-sm text-on-surface">
                        Tidak ada transaksi yang ditemukan
                      </p>
                      <p className="text-xs text-on-surface-variant max-w-sm">
                        {searchQuery || paymentMethodFilter !== 'ALL' || dateFilter !== 'ALL' || activeTab !== 'ALL'
                          ? 'Sesuaikan kata kunci pencarian atau ganti filter status pembayaran di atas.'
                          : 'Belum ada transaksi di database. Buka Kasir POS untuk melakukan transaksi pertama.'}
                      </p>
                      <Link
                        href="/pos"
                        className="mt-2 px-3 py-1.5 bg-primary-container text-on-primary rounded-lg text-xs font-bold hover:bg-surface-tint transition-all flex items-center gap-1.5 shadow-2xs cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[16px]">point_of_sale</span>
                        <span>Buka Kasir POS</span>
                      </Link>
                    </div>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>

        {/* Table Footer: Summary & Pagination */}
        <div className="p-4 border-t border-outline-variant/30 bg-surface-container-low/30 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-on-surface-variant">
          <div className="flex items-center gap-2">
            <span>
              Menampilkan {orders.length > 0 ? (page - 1) * pageSize + 1 : 0} -{' '}
              {Math.min(page * pageSize, totalCount)} dari {totalCount} transaksi
            </span>
            <button
              type="button"
              onClick={loadOrders}
              disabled={isLoading}
              title="Segarkan riwayat transaksi"
              className="p-1 text-on-surface-variant hover:text-primary rounded-lg hover:bg-surface-container-high transition-colors cursor-pointer disabled:opacity-50"
            >
              <span className={`material-symbols-outlined text-[16px] ${isLoading ? 'animate-spin' : ''}`}>
                refresh
              </span>
            </button>
          </div>

          {/* Pagination Controls */}
          {totalPages > 1 && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1 || isLoading}
                className="px-2.5 py-1.5 rounded-lg border border-outline-variant bg-surface-container-lowest hover:bg-surface-container-high text-on-surface disabled:opacity-40 disabled:cursor-not-allowed font-medium transition-colors flex items-center gap-1 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[16px]">chevron_left</span>
                <span>Sebelumnya</span>
              </button>

              <span className="px-3 py-1 text-xs font-semibold text-on-surface bg-surface-container-low rounded-lg border border-outline-variant/40">
                Halaman {page} dari {totalPages}
              </span>

              <button
                type="button"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages || isLoading}
                className="px-2.5 py-1.5 rounded-lg border border-outline-variant bg-surface-container-lowest hover:bg-surface-container-high text-on-surface disabled:opacity-40 disabled:cursor-not-allowed font-medium transition-colors flex items-center gap-1 cursor-pointer"
              >
                <span>Berikutnya</span>
                <span className="material-symbols-outlined text-[16px]">chevron_right</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Order Detail Drawer */}
      <OrderDetailDrawer
        order={selectedOrder}
        isOpen={isDetailDrawerOpen}
        onClose={handleCloseDetail}
        onRecordPayment={handleRecordPayment}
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

      {/* Create Order Modal */}
      <CreateOrderModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onCreateOrder={handleCreateOrder}
      />
    </div>
  );
}

export function OrdersTable(props: OrdersTableProps) {
  return (
    <React.Suspense
      fallback={
        <div className="p-8 text-center text-sm text-on-surface-variant flex items-center justify-center gap-2">
          <span className="material-symbols-outlined text-xl animate-spin">refresh</span>
          Memuat riwayat transaksi...
        </div>
      }
    >
      <OrdersTableContent {...props} />
    </React.Suspense>
  );
}
