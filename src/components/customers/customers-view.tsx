'use client';

import * as React from 'react';
import { Customer, CustomerFavoriteProduct, LoyaltyTier, Order } from '@/types';
import {
  fetchCustomers,
  fetchCustomerOrders,
  fetchCustomerFavoriteProducts,
} from '@/lib/services/customers-service';
import { AddCustomerModal } from './add-customer-modal';
import { OrderDetailDrawer } from '@/components/orders/order-detail-drawer';

interface CustomersViewProps {
  initialCustomers?: Customer[];
}

export function CustomersView({ initialCustomers }: CustomersViewProps) {
  const [customers, setCustomers] = React.useState<Customer[]>(initialCustomers || []);
  const [isLoading, setIsLoading] = React.useState(!initialCustomers || initialCustomers.length === 0);
  const [error, setError] = React.useState<string | null>(null);

  const [searchQuery, setSearchQuery] = React.useState('');
  const [selectedTier, setSelectedTier] = React.useState<string>('ALL');
  const [selectedCustomerId, setSelectedCustomerId] = React.useState<string>(
    initialCustomers?.[0]?.id || ''
  );
  const [filterMenuOpen, setFilterMenuOpen] = React.useState(false);
  const [isCustomerModalOpen, setIsCustomerModalOpen] = React.useState(false);
  const [editingCustomer, setEditingCustomer] = React.useState<Customer | null>(null);
  const [feedback, setFeedback] = React.useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Customer purchase history & favorites state
  const [customerOrders, setCustomerOrders] = React.useState<Order[]>([]);
  const [ordersPage, setOrdersPage] = React.useState<number>(1);
  const [totalCustomerOrders, setTotalCustomerOrders] = React.useState<number>(0);
  const [totalOrdersPages, setTotalOrdersPages] = React.useState<number>(1);
  const [isLoadingOrders, setIsLoadingOrders] = React.useState<boolean>(false);
  const [ordersError, setOrdersError] = React.useState<string | null>(null);

  const [favoriteProducts, setFavoriteProducts] = React.useState<CustomerFavoriteProduct[]>([]);
  const [isLoadingFavorites, setIsLoadingFavorites] = React.useState<boolean>(false);

  // Transaction Detail Drawer
  const [selectedOrderDetail, setSelectedOrderDetail] = React.useState<Order | null>(null);
  const [isOrderDetailOpen, setIsOrderDetailOpen] = React.useState<boolean>(false);

  // Load customers from Supabase with aggregate statistics
  const loadCustomers = React.useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await fetchCustomers();
      setCustomers(data);
      if (data.length > 0) {
        setSelectedCustomerId((prev) => (prev && data.some((c) => c.id === prev) ? prev : data[0].id));
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal memuat direktori pelanggan dari database';
      setError(msg);
    } finally {
      setIsLoading(false);
    }
  }, []);

  React.useEffect(() => {
    loadCustomers();
  }, [loadCustomers]);

  // Load purchase history for selected customer
  const loadCustomerOrdersData = React.useCallback(async (custId: string, page: number) => {
    if (!custId) return;
    setIsLoadingOrders(true);
    setOrdersError(null);
    try {
      const res = await fetchCustomerOrders(custId, page, 5);
      setCustomerOrders(res.orders);
      setTotalCustomerOrders(res.totalCount);
      setTotalOrdersPages(res.totalPages);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal memuat riwayat transaksi pelanggan';
      setOrdersError(msg);
    } finally {
      setIsLoadingOrders(false);
    }
  }, []);

  // Load favorite products for selected customer
  const loadCustomerFavoritesData = React.useCallback(async (custId: string) => {
    if (!custId) return;
    setIsLoadingFavorites(true);
    try {
      const favs = await fetchCustomerFavoriteProducts(custId, 3);
      setFavoriteProducts(favs);
    } catch (err) {
      console.warn('Failed loading favorites:', err);
      setFavoriteProducts([]);
    } finally {
      setIsLoadingFavorites(false);
    }
  }, []);

  // When selected customer changes, reset orders page and load details
  React.useEffect(() => {
    if (selectedCustomerId) {
      setOrdersPage(1);
      loadCustomerOrdersData(selectedCustomerId, 1);
      loadCustomerFavoritesData(selectedCustomerId);
    } else {
      setCustomerOrders([]);
      setFavoriteProducts([]);
    }
  }, [selectedCustomerId, loadCustomerOrdersData, loadCustomerFavoritesData]);

  // When pagination changes for the current selected customer
  const handlePageChange = (newPage: number) => {
    setOrdersPage(newPage);
    if (selectedCustomerId) {
      loadCustomerOrdersData(selectedCustomerId, newPage);
    }
  };

  // Clear feedback after 4s
  React.useEffect(() => {
    if (feedback) {
      const timer = setTimeout(() => setFeedback(null), 4000);
      return () => clearTimeout(timer);
    }
  }, [feedback]);

  const handleOpenAdd = () => {
    setEditingCustomer(null);
    setIsCustomerModalOpen(true);
  };

  const handleOpenEdit = (customer: Customer) => {
    setEditingCustomer(customer);
    setIsCustomerModalOpen(true);
  };

  const handleCustomerSuccess = (customer: Customer, mode: 'create' | 'edit') => {
    if (mode === 'create') {
      setCustomers((prev) => [customer, ...prev]);
      setSelectedCustomerId(customer.id);
      setFeedback({
        type: 'success',
        message: `Pelanggan "${customer.name}" berhasil ditambahkan.`,
      });
    } else {
      setCustomers((prev) =>
        prev.map((c) => (c.id === customer.id ? customer : c))
      );
      setFeedback({
        type: 'success',
        message: `Data pelanggan "${customer.name}" berhasil diperbarui.`,
      });
    }
  };

  // Filter customers by search query and tier
  const filteredCustomers = React.useMemo(() => {
    return customers.filter((cust) => {
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        cust.name.toLowerCase().includes(q) ||
        cust.email.toLowerCase().includes(q) ||
        cust.phoneWhatsApp.toLowerCase().includes(q) ||
        (cust.customerIdCode && cust.customerIdCode.toLowerCase().includes(q));

      const matchesTier =
        selectedTier === 'ALL' || cust.loyaltyTier.toUpperCase() === selectedTier.toUpperCase();

      return matchesSearch && matchesTier;
    });
  }, [customers, searchQuery, selectedTier]);

  // Selected customer object
  const selectedCustomer = React.useMemo(() => {
    return (
      filteredCustomers.find((c) => c.id === selectedCustomerId) ||
      customers.find((c) => c.id === selectedCustomerId) ||
      filteredCustomers[0] ||
      customers[0]
    );
  }, [filteredCustomers, customers, selectedCustomerId]);

  const renderTierBadge = (tier: LoyaltyTier) => {
    switch (tier) {
      case 'GOLD':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-900 border border-amber-300">
            <span className="material-symbols-outlined text-[14px] mr-1 text-amber-700">workspace_premium</span>
            Gold
          </span>
        );
      case 'SILVER':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-800 border border-slate-300">
            <span className="material-symbols-outlined text-[14px] mr-1 text-slate-600">workspace_premium</span>
            Silver
          </span>
        );
      case 'BRONZE':
      default:
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-orange-100 text-orange-900 border border-orange-300">
            <span className="material-symbols-outlined text-[14px] mr-1 text-orange-700">workspace_premium</span>
            Bronze
          </span>
        );
    }
  };

  const getInitials = (name: string) => {
    const parts = name.trim().split(' ');
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  };

  const formatDateTime = (isoString?: string) => {
    if (!isoString) return '-';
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

  const handleWhatsAppMessage = (phone: string, name: string) => {
    const cleanPhone = phone.replace(/[^0-9]/g, '');
    if (!cleanPhone) {
      alert(`Nomor telepon tidak valid untuk ${name}`);
      return;
    }
    const message = encodeURIComponent(`Halo Kak ${name}, terima kasih sudah menjadi pelanggan setia Puri Donuts!`);
    window.open(`https://wa.me/${cleanPhone}?text=${message}`, '_blank');
  };

  return (
    <div className="space-y-4">
      {/* Toast Alert Feedback */}
      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs sm:text-sm font-medium flex items-center justify-between gap-3 shadow-md animate-in fade-in duration-200 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 text-emerald-900 border-emerald-300'
              : 'bg-error-container text-on-error-container border-error/30'
          }`}
        >
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px]">
              {feedback.type === 'success' ? 'check_circle' : 'error'}
            </span>
            <span>{feedback.message}</span>
          </div>
          <button
            onClick={() => setFeedback(null)}
            className="p-1 rounded hover:bg-black/10 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[16px]">close</span>
          </button>
        </div>
      )}

      <div className="flex flex-col xl:flex-row gap-6 items-start">
        {/* LEFT COLUMN: Customer Directory Table */}
        <div className="flex-1 w-full min-w-0 bg-surface rounded-2xl border border-outline-variant overflow-hidden shadow-2xs">
          {/* Table Header & Toolbar */}
          <div className="p-4 border-b border-outline-variant flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-surface-container-low/50">
            <div className="flex items-center gap-3">
              <h1 className="text-xl font-bold text-on-surface">Pelanggan</h1>
              <span className="text-xs px-2.5 py-0.5 bg-primary-container text-on-primary font-bold rounded-full">
                {filteredCustomers.length} Total
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Search Input */}
              <div className="relative w-full sm:w-56 md:w-64">
                <span className="material-symbols-outlined absolute left-2.5 top-1/2 -translate-y-1/2 text-outline text-[18px]">
                  search
                </span>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nama, nomor telepon, ID..."
                  className="w-full pl-8 pr-3 py-1.5 bg-surface text-xs md:text-sm border border-outline-variant rounded-xl focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors placeholder:text-outline"
                />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface p-0.5 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[16px]">close</span>
                  </button>
                )}
              </div>

              {/* Filter Dropdown */}
              <div className="relative">
                <button
                  onClick={() => setFilterMenuOpen(!filterMenuOpen)}
                  className={`text-xs md:text-sm font-semibold px-3 py-1.5 rounded-xl border flex items-center gap-1 transition-colors cursor-pointer ${
                    selectedTier !== 'ALL'
                      ? 'bg-primary-container text-on-primary border-primary-container'
                      : 'bg-surface text-on-surface border-outline-variant hover:bg-surface-container-low'
                  }`}
                >
                  <span className="material-symbols-outlined text-[18px]">filter_list</span>
                  <span>{selectedTier === 'ALL' ? 'Semua Level' : selectedTier}</span>
                </button>

                {filterMenuOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-20"
                      onClick={() => setFilterMenuOpen(false)}
                    />
                    <div className="absolute right-0 mt-1 w-36 bg-surface rounded-xl border border-outline-variant shadow-lg z-30 py-1 text-xs">
                      {['ALL', 'GOLD', 'SILVER', 'BRONZE'].map((tier) => (
                        <button
                          key={tier}
                          onClick={() => {
                            setSelectedTier(tier);
                            setFilterMenuOpen(false);
                          }}
                          className={`w-full text-left px-3 py-1.5 hover:bg-surface-container-low transition-colors flex items-center justify-between cursor-pointer ${
                            selectedTier === tier
                              ? 'font-bold text-primary bg-surface-container-low'
                              : 'text-on-surface'
                          }`}
                        >
                          <span>{tier === 'ALL' ? 'Semua Level' : tier}</span>
                          {selectedTier === tier && (
                            <span className="material-symbols-outlined text-[16px] text-primary">
                              check
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>

              {/* Add Customer Button */}
              <button
                onClick={handleOpenAdd}
                className="bg-primary-container text-on-primary hover:bg-surface-tint px-3.5 py-1.5 rounded-xl text-xs md:text-sm font-bold flex items-center gap-1.5 transition-all shadow-xs active:scale-[0.98] cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">person_add</span>
                <span>Tambah Pelanggan</span>
              </button>
            </div>
          </div>

          {/* LOADING STATE */}
          {isLoading && (
            <div className="p-6 space-y-3 animate-pulse">
              {[1, 2, 3, 4, 5].map((n) => (
                <div key={n} className="h-14 bg-surface-container-low rounded-xl" />
              ))}
            </div>
          )}

          {/* ERROR STATE */}
          {!isLoading && error && (
            <div className="p-8 text-center flex flex-col items-center justify-center gap-2">
              <span className="material-symbols-outlined text-3xl text-error">error_outline</span>
              <p className="font-bold text-sm text-on-surface">Gagal Memuat Pelanggan</p>
              <p className="text-xs text-on-surface-variant max-w-sm">{error}</p>
              <button
                onClick={loadCustomers}
                className="mt-2 px-3.5 py-1.5 bg-primary-container text-on-primary font-bold text-xs rounded-xl shadow-xs hover:bg-surface-tint transition-all cursor-pointer flex items-center gap-1.5"
              >
                <span className="material-symbols-outlined text-[16px]">refresh</span>
                <span>Coba Lagi</span>
              </button>
            </div>
          )}

          {/* Directory Table */}
          {!isLoading && !error && (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-surface-container-low/60 border-b border-outline-variant text-xs font-semibold text-on-surface-variant tracking-wider uppercase">
                    <th className="p-4 font-bold">Pelanggan</th>
                    <th className="p-4 font-bold">Kontak</th>
                    <th className="p-4 font-bold text-right">Total Belanja (Rp)</th>
                    <th className="p-4 font-bold">Pesanan Terakhir</th>
                    <th className="p-4 font-bold text-center">Level</th>
                  </tr>
                </thead>
                <tbody className="text-sm divide-y divide-outline-variant/30">
                  {filteredCustomers.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="p-8 text-center text-on-surface-variant">
                        <span className="material-symbols-outlined text-4xl text-outline mb-2 block">
                          person_search
                        </span>
                        {searchQuery
                          ? `Tidak ada pelanggan yang cocok dengan "${searchQuery}"`
                          : 'Belum ada data pelanggan di database Supabase.'}
                        {!searchQuery && (
                          <div className="mt-3">
                            <button
                              onClick={handleOpenAdd}
                              className="px-3.5 py-1.5 bg-primary-container text-on-primary font-bold text-xs rounded-xl shadow-xs hover:bg-surface-tint transition-all cursor-pointer inline-flex items-center gap-1.5"
                            >
                              <span className="material-symbols-outlined text-[16px]">person_add</span>
                              <span>Daftarkan Pelanggan Pertama</span>
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ) : (
                    filteredCustomers.map((cust) => {
                      const isSelected = selectedCustomer?.id === cust.id;
                      return (
                        <tr
                          key={cust.id}
                          onClick={() => setSelectedCustomerId(cust.id)}
                          className={`hover:bg-surface-container-low transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-surface-container-high border-l-4 border-l-primary font-medium'
                              : 'border-l-4 border-l-transparent'
                          }`}
                        >
                          {/* Customer Info */}
                          <td className="p-4">
                            <div className="flex items-center gap-3">
                              <div className="w-10 h-10 rounded-full overflow-hidden bg-surface-container-high shrink-0 flex items-center justify-center text-primary font-bold text-sm border border-outline-variant/50">
                                {cust.avatarUrl ? (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img
                                    src={cust.avatarUrl}
                                    alt={cust.name}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <span>{getInitials(cust.name)}</span>
                                )}
                              </div>
                              <div>
                                <div className="font-semibold text-xs md:text-sm text-on-surface">{cust.name}</div>
                                <div className="text-on-surface-variant text-[11px]">
                                  ID: {cust.customerIdCode || '-'}
                                </div>
                              </div>
                            </div>
                          </td>

                          {/* Contact */}
                          <td className="p-4 text-on-surface-variant">
                            <div className="text-xs">{cust.email}</div>
                            <div className="text-xs text-on-surface-variant/70 font-medium">{cust.phoneWhatsApp}</div>
                          </td>

                          {/* Total Spend */}
                          <td className="p-4 text-right font-bold text-xs md:text-sm text-on-surface">
                            {cust.totalSpendFormatted}
                          </td>

                          {/* Last Order */}
                          <td className="p-4 text-on-surface-variant text-xs">
                            {cust.lastOrderDate}
                          </td>

                          {/* Status / Tier */}
                          <td className="p-4 text-center">
                            {renderTierBadge(cust.loyaltyTier)}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* RIGHT COLUMN: Customer Detail Bento Grid */}
        {selectedCustomer && (
          <div className="w-full xl:w-[400px] flex flex-col gap-4 shrink-0">
            {/* 1. Profile Card */}
            <div className="bg-surface rounded-2xl border border-outline-variant p-5 flex flex-col items-center text-center shadow-2xs">
              <div className="w-20 h-20 rounded-full overflow-hidden mb-3 border-2 border-surface-container-low shadow-sm bg-surface-container-high flex items-center justify-center text-primary font-bold text-xl">
                {selectedCustomer.avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={selectedCustomer.avatarUrl}
                    alt={selectedCustomer.name}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span>{getInitials(selectedCustomer.name)}</span>
                )}
              </div>

              <div className="flex items-center gap-2 mb-1">
                <h2 className="text-xl font-bold text-on-surface">{selectedCustomer.name}</h2>
                {renderTierBadge(selectedCustomer.loyaltyTier)}
              </div>

              <p className="text-xs text-on-surface-variant mb-4">
                {selectedCustomer.email} • {selectedCustomer.phoneWhatsApp}
              </p>

              <div className="flex gap-2 w-full">
                <button
                  type="button"
                  onClick={() => handleOpenEdit(selectedCustomer)}
                  className="flex-1 bg-surface py-2 border border-outline-variant rounded-xl text-xs font-semibold text-on-surface hover:bg-surface-container-low transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px]">edit</span>
                  Ubah
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleWhatsAppMessage(selectedCustomer.phoneWhatsApp, selectedCustomer.name)
                  }
                  className="flex-1 bg-primary-container text-on-primary py-2 rounded-xl text-xs font-bold hover:bg-surface-tint transition-all flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px]">chat</span>
                  WhatsApp
                </button>
              </div>
            </div>

            {/* 2. Stats Grid */}
            <div className="grid grid-cols-2 gap-4">
              <div className="bg-surface rounded-2xl border border-outline-variant p-4 shadow-2xs">
                <div className="text-on-surface-variant text-xs font-medium mb-1 flex items-center gap-1">
                  <span className="material-symbols-outlined text-[16px] text-primary">
                    receipt_long
                  </span>
                  Total Pesanan
                </div>
                <div className="text-2xl font-bold text-on-surface">
                  {selectedCustomer.orderCount}
                </div>
                <div className="text-[11px] text-on-surface-variant mt-0.5">Transaksi lunas</div>
              </div>

              <div className="bg-surface rounded-2xl border border-outline-variant p-4 shadow-2xs">
                <div className="text-on-surface-variant text-xs font-medium mb-1 flex items-center gap-1">
                  <span className="material-symbols-outlined text-[16px] text-primary">
                    payments
                  </span>
                  Rata-rata Belanja
                </div>
                <div className="text-2xl font-bold text-on-surface">
                  {selectedCustomer.avgOrderValueFormatted || 'Rp 0'}
                </div>
                <div className="text-[11px] text-on-surface-variant mt-0.5">Per transaksi</div>
              </div>
            </div>

            {/* 3. Favorite Products */}
            <div className="bg-surface rounded-2xl border border-outline-variant p-4 shadow-2xs">
              <h3 className="text-xs font-bold text-on-surface-variant uppercase tracking-wider mb-3 flex items-center justify-between">
                <span>Produk Favorit</span>
                <span className="material-symbols-outlined text-[16px] text-primary">favorite</span>
              </h3>

              {isLoadingFavorites ? (
                <div className="space-y-2 animate-pulse py-1">
                  <div className="h-10 bg-surface-container-low rounded-xl"></div>
                  <div className="h-10 bg-surface-container-low rounded-xl"></div>
                </div>
              ) : favoriteProducts.length > 0 ? (
                <ul className="flex flex-col gap-2.5">
                  {favoriteProducts.map((fav) => (
                    <li
                      key={fav.id}
                      className="flex items-center justify-between p-2 rounded-xl bg-surface-container-low/50 hover:bg-surface-container-low transition-colors"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-lg bg-surface-container-low overflow-hidden shrink-0 flex items-center justify-center text-primary border border-outline-variant/40">
                          {fav.imageUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={fav.imageUrl}
                              alt={fav.name}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <span className="material-symbols-outlined text-[20px]">
                              bakery_dining
                            </span>
                          )}
                        </div>
                        <div>
                          <div className="text-xs md:text-sm font-semibold text-on-surface">{fav.name}</div>
                          <div className="text-[11px] text-on-surface-variant">
                            Dipesan {fav.orderCount} pcs
                          </div>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="text-xs text-on-surface-variant text-center py-3">
                  Belum ada data produk favorit tercatat.
                </div>
              )}
            </div>

            {/* 4. Purchase History */}
            <div className="bg-surface rounded-2xl border border-outline-variant p-4 shadow-2xs">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-xs font-bold text-on-surface-variant uppercase tracking-wider flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[16px] text-outline">history</span>
                  <span>Riwayat Pembelian ({totalCustomerOrders})</span>
                </h3>
              </div>

              {isLoadingOrders ? (
                <div className="space-y-2.5 animate-pulse py-1">
                  <div className="h-16 bg-surface-container-low rounded-xl"></div>
                  <div className="h-16 bg-surface-container-low rounded-xl"></div>
                </div>
              ) : ordersError ? (
                <div className="p-3 text-center text-xs text-error">
                  <p>{ordersError}</p>
                  <button
                    type="button"
                    onClick={() => loadCustomerOrdersData(selectedCustomer.id, ordersPage)}
                    className="mt-1.5 text-primary font-bold hover:underline cursor-pointer"
                  >
                    Coba Lagi
                  </button>
                </div>
              ) : customerOrders.length > 0 ? (
                <div className="flex flex-col gap-2.5">
                  {customerOrders.map((ord) => (
                    <div
                      key={ord.id}
                      onClick={() => {
                        setSelectedOrderDetail(ord);
                        setIsOrderDetailOpen(true);
                      }}
                      className="p-3 rounded-xl border border-outline-variant/60 bg-surface-container-low/30 hover:bg-surface-container-low/80 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-semibold text-xs text-primary font-mono">
                          {ord.orderNumber}
                        </span>
                        <span className="text-[11px] text-on-surface-variant">
                          {formatDateTime(ord.createdAt)}
                        </span>
                      </div>
                      <div className="text-xs text-on-surface font-medium truncate mb-1">
                        {ord.itemsSummary}
                      </div>
                      <div className="flex items-center justify-between text-xs pt-1.5 border-t border-outline-variant/30">
                        <div>
                          <span className="font-bold text-on-surface">
                            {ord.totalAmountFormatted}
                          </span>
                          {ord.paymentMethod && (
                            <span className="text-[10px] text-on-surface-variant ml-1.5 font-normal">
                              • {ord.paymentMethod}
                            </span>
                          )}
                        </div>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            ord.paymentStatus === 'PAID'
                              ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                              : 'bg-amber-100 text-amber-800 border border-amber-300'
                          }`}
                        >
                          {ord.paymentStatus === 'PAID' ? 'LUNAS' : 'BELUM DIBAYAR'}
                        </span>
                      </div>
                    </div>
                  ))}

                  {/* Pagination Controls */}
                  {totalOrdersPages > 1 && (
                    <div className="flex items-center justify-between pt-2 border-t border-outline-variant/30 text-xs text-on-surface-variant">
                      <span>
                        Hal {ordersPage} dari {totalOrdersPages}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handlePageChange(Math.max(1, ordersPage - 1))}
                          disabled={ordersPage <= 1 || isLoadingOrders}
                          className="p-1 rounded border border-outline-variant bg-surface hover:bg-surface-container-low disabled:opacity-40 cursor-pointer"
                          title="Halaman sebelumnya"
                        >
                          <span className="material-symbols-outlined text-[16px]">chevron_left</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePageChange(Math.min(totalOrdersPages, ordersPage + 1))}
                          disabled={ordersPage >= totalOrdersPages || isLoadingOrders}
                          className="p-1 rounded border border-outline-variant bg-surface hover:bg-surface-container-low disabled:opacity-40 cursor-pointer"
                          title="Halaman berikutnya"
                        >
                          <span className="material-symbols-outlined text-[16px]">chevron_right</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="text-xs text-on-surface-variant text-center py-4">
                  Belum ada riwayat transaksi untuk pelanggan ini.
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Add / Edit Customer Modal */}
      <AddCustomerModal
        isOpen={isCustomerModalOpen}
        onClose={() => {
          setIsCustomerModalOpen(false);
          setEditingCustomer(null);
        }}
        initialCustomer={editingCustomer}
        onSuccess={handleCustomerSuccess}
      />

      {/* Transaction Detail Drawer */}
      <OrderDetailDrawer
        order={selectedOrderDetail}
        isOpen={isOrderDetailOpen}
        onClose={() => {
          setIsOrderDetailOpen(false);
          setSelectedOrderDetail(null);
        }}
      />
    </div>
  );
}
