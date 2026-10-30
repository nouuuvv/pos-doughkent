'use client';

import * as React from 'react';
import { Product, ProductCategory } from '@/types';
import { useUser } from '@/context/user-context';
import {
  fetchProducts,
  toggleProductAvailability,
  deleteProduct,
} from '@/lib/services/products-service';
import { AddProductModal } from './add-product-modal';

interface ProductsCatalogProps {
  initialProducts?: Product[];
}

export function ProductsCatalog({ initialProducts }: ProductsCatalogProps) {
  const { isOwner, isManager, isCashier } = useUser();
  const canManage = isOwner || isManager;
  const canDelete = isOwner;

  const [products, setProducts] = React.useState<Product[]>(initialProducts || []);
  const [isLoading, setIsLoading] = React.useState(!initialProducts || initialProducts.length === 0);
  const [error, setError] = React.useState<string | null>(null);

  const [searchQuery, setSearchQuery] = React.useState('');
  const [selectedCategory, setSelectedCategory] = React.useState<string>('ALL');
  const [viewMode, setViewMode] = React.useState<'grid' | 'list'>('grid');
  const [isModalOpen, setIsModalOpen] = React.useState(false);
  const [editingProduct, setEditingProduct] = React.useState<Product | null>(null);
  const [filterMenuOpen, setFilterMenuOpen] = React.useState(false);
  const [actionFeedback, setActionFeedback] = React.useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Load products from Supabase
  const loadProducts = React.useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await fetchProducts();
      setProducts(data);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal memuat katalog produk dari database';
      setError(msg);
    } finally {
      setIsLoading(false);
    }
  }, []);

  React.useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  // Clear feedback after 4 seconds
  React.useEffect(() => {
    if (actionFeedback) {
      const timer = setTimeout(() => setActionFeedback(null), 4000);
      return () => clearTimeout(timer);
    }
  }, [actionFeedback]);

  // Toggle availability of a product
  const handleToggleAvailability = async (productId: string) => {
    if (!canManage) {
      setActionFeedback({
        type: 'error',
        message: 'Akses Ditolak: Hanya owner dan manager yang dapat mengubah ketersediaan produk.',
      });
      return;
    }

    const currentProd = products.find((p) => p.id === productId);
    if (!currentProd) return;
    const nextState = !currentProd.isAvailable;

    // Optimistic update
    setProducts((prev) =>
      prev.map((prod) => (prod.id === productId ? { ...prod, isAvailable: nextState } : prod))
    );

    try {
      await toggleProductAvailability(productId, nextState);
      setActionFeedback({
        type: 'success',
        message: `Status ${currentProd.name} diubah menjadi ${nextState ? 'Tersedia' : 'Tidak Tersedia'}.`,
      });
    } catch (err: unknown) {
      // Revert optimistic update
      setProducts((prev) =>
        prev.map((prod) => (prod.id === productId ? { ...prod, isAvailable: !nextState } : prod))
      );
      const msg = err instanceof Error ? err.message : 'Gagal mengubah ketersediaan produk';
      setActionFeedback({ type: 'error', message: msg });
    }
  };

  const handleOpenAdd = () => {
    setEditingProduct(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (prod: Product) => {
    setEditingProduct(prod);
    setIsModalOpen(true);
  };

  const handleDeleteProduct = async (prod: Product) => {
    if (!canDelete) {
      setActionFeedback({
        type: 'error',
        message: 'Akses Ditolak: Hanya owner yang berhak menghapus produk.',
      });
      return;
    }

    const confirmed = window.confirm(`Apakah Anda yakin ingin menghapus produk "${prod.name}"?`);
    if (!confirmed) return;

    try {
      await deleteProduct(prod.id);
      setProducts((prev) => prev.filter((p) => p.id !== prod.id));
      setActionFeedback({
        type: 'success',
        message: `Produk "${prod.name}" berhasil dihapus dari database.`,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal menghapus produk';
      setActionFeedback({ type: 'error', message: msg });
    }
  };

  const handleModalSuccess = (savedProduct: Product, mode: 'create' | 'edit') => {
    if (mode === 'create') {
      setProducts((prev) => [savedProduct, ...prev]);
      setActionFeedback({
        type: 'success',
        message: `Produk "${savedProduct.name}" berhasil ditambahkan.`,
      });
    } else {
      setProducts((prev) =>
        prev.map((p) => (p.id === savedProduct.id ? savedProduct : p))
      );
      setActionFeedback({
        type: 'success',
        message: `Perubahan produk "${savedProduct.name}" berhasil disimpan.`,
      });
    }
  };

  // Filter products by search and category
  const filteredProducts = React.useMemo(() => {
    return products.filter((prod) => {
      const matchesSearch =
        prod.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        prod.category.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (prod.sku && prod.sku.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (prod.description && prod.description.toLowerCase().includes(searchQuery.toLowerCase()));

      const matchesCategory =
        selectedCategory === 'ALL' ||
        prod.category.toLowerCase() === selectedCategory.toLowerCase();

      return matchesSearch && matchesCategory;
    });
  }, [products, searchQuery, selectedCategory]);

  // Counts for quick stats
  const signatureCount = products.filter((p) => p.category.toLowerCase().includes('signature')).length;
  const boxSetsCount = products.filter((p) => p.category.toLowerCase().includes('box')).length;

  const getStockStatus = (prod: Product) => {
    if (!prod.isAvailable) return 'unavailable';
    return 'in_stock';
  };

  return (
    <div className="space-y-6">
      {/* Toast Alert Feedback */}
      {actionFeedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs sm:text-sm font-medium flex items-center justify-between gap-3 shadow-md animate-in fade-in duration-200 ${
            actionFeedback.type === 'success'
              ? 'bg-emerald-50 text-emerald-900 border-emerald-300'
              : 'bg-error-container text-on-error-container border-error/30'
          }`}
        >
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px]">
              {actionFeedback.type === 'success' ? 'check_circle' : 'error'}
            </span>
            <span>{actionFeedback.message}</span>
          </div>
          <button
            onClick={() => setActionFeedback(null)}
            className="p-1 rounded hover:bg-black/10 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[16px]">close</span>
          </button>
        </div>
      )}

      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-on-background">
            Katalog Produk
          </h1>
          <p className="text-sm text-on-surface-variant mt-1">
            Kelola menu donat artisan, harga jual Supabase, dan ketersediaan POS counter.
          </p>
        </div>
        <div className="flex items-center gap-3">
          {/* Quick Filter Button */}
          <div className="relative">
            <button
              onClick={() => setFilterMenuOpen(!filterMenuOpen)}
              className="bg-surface-container-lowest text-on-surface border border-outline-variant hover:bg-surface-container-low transition-colors text-xs md:text-sm font-semibold py-2 px-3.5 rounded-xl flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">tune</span>
              <span>Filter Kategori</span>
            </button>

            {filterMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-20"
                  onClick={() => setFilterMenuOpen(false)}
                />
                <div className="absolute right-0 mt-1.5 w-48 bg-surface rounded-xl border border-outline-variant shadow-lg z-30 py-1.5 text-xs">
                  <div className="px-3 py-1 text-[10px] font-bold text-on-surface-variant uppercase tracking-wider">
                    Pilih Kategori
                  </div>
                  {['ALL', 'Signature', 'Classic', 'Box Sets', 'Seasonal', 'Beverage'].map((cat) => (
                    <button
                      key={cat}
                      onClick={() => {
                        setSelectedCategory(cat);
                        setFilterMenuOpen(false);
                      }}
                      className="w-full text-left px-3 py-1.5 hover:bg-surface-container-low text-on-surface flex items-center justify-between cursor-pointer font-medium"
                    >
                      <span>{cat === 'ALL' ? 'Semua Kategori' : cat}</span>
                      {selectedCategory.toLowerCase() === cat.toLowerCase() && (
                        <span className="material-symbols-outlined text-[16px] text-primary">check</span>
                      )}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>

          {/* Add Product Button (Owner & Manager only) */}
          {canManage && (
            <button
              onClick={handleOpenAdd}
              className="bg-primary-container text-on-primary hover:bg-surface-tint transition-all text-xs md:text-sm font-bold py-2 px-4 rounded-xl flex items-center justify-center gap-1.5 shadow-xs active:scale-[0.98] cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">add</span>
              <span>Tambah Produk</span>
            </button>
          )}
        </div>
      </div>

      {/* Bento-style Category Quick Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {/* Stat Card 1: Signature Glazed */}
        <div
          onClick={() => setSelectedCategory(selectedCategory === 'Signature' ? 'ALL' : 'Signature')}
          className={`bg-surface-container-lowest border rounded-2xl p-5 shadow-xs flex flex-col cursor-pointer transition-all hover:border-primary/50 ${
            selectedCategory === 'Signature'
              ? 'border-primary ring-2 ring-primary/20 bg-surface-container-low/40'
              : 'border-outline-variant'
          }`}
        >
          <div className="flex justify-between items-start mb-3">
            <div className="w-10 h-10 rounded-xl bg-surface-container flex items-center justify-center text-primary">
              <span className="material-symbols-outlined">donut_large</span>
            </div>
            <span className="bg-emerald-100 text-emerald-800 text-[11px] font-semibold px-2.5 py-0.5 rounded-full border border-emerald-200">
              Menu Utama
            </span>
          </div>
          <h3 className="text-lg font-bold text-on-background mb-0.5">Signature Glazed</h3>
          <p className="text-xs text-on-surface-variant">{signatureCount} Produk • Permintaan Tinggi</p>
        </div>

        {/* Stat Card 2: Box Sets */}
        <div
          onClick={() => setSelectedCategory(selectedCategory === 'Box Sets' ? 'ALL' : 'Box Sets')}
          className={`bg-surface-container-lowest border rounded-2xl p-5 shadow-xs flex flex-col cursor-pointer transition-all hover:border-primary/50 ${
            selectedCategory === 'Box Sets'
              ? 'border-primary ring-2 ring-primary/20 bg-surface-container-low/40'
              : 'border-outline-variant'
          }`}
        >
          <div className="flex justify-between items-start mb-3">
            <div className="w-10 h-10 rounded-xl bg-surface-container flex items-center justify-center text-primary">
              <span className="material-symbols-outlined">inventory_2</span>
            </div>
            <span className="bg-amber-100 text-amber-800 text-[11px] font-semibold px-2.5 py-0.5 rounded-full border border-amber-200">
              Hampers &amp; Box
            </span>
          </div>
          <h3 className="text-lg font-bold text-on-background mb-0.5">Paket Donat Box</h3>
          <p className="text-xs text-on-surface-variant">{boxSetsCount} Paket • Kotak 6 &amp; 12 Pcs</p>
        </div>

        {/* Action Card: Reload or Add */}
        <div
          onClick={canManage ? handleOpenAdd : loadProducts}
          className="bg-surface-container-lowest border border-dashed border-outline-variant rounded-2xl p-5 shadow-xs flex flex-col justify-center items-center text-center cursor-pointer hover:bg-surface-container-low hover:border-primary transition-all group"
        >
          <div className="w-10 h-10 rounded-full border-2 border-dashed border-outline-variant flex items-center justify-center text-outline group-hover:border-primary group-hover:text-primary transition-colors mb-2">
            <span className="material-symbols-outlined text-[20px]">
              {canManage ? 'add' : 'refresh'}
            </span>
          </div>
          <h3 className="text-sm font-semibold text-on-surface-variant group-hover:text-primary transition-colors">
            {canManage ? 'Tambah Produk Baru' : 'Muat Ulang Katalog'}
          </h3>
        </div>
      </div>

      {/* Main Catalog Container */}
      <div className="bg-surface-container-lowest border border-outline-variant rounded-2xl shadow-xs overflow-hidden flex flex-col">
        {/* Toolbar */}
        <div className="p-4 border-b border-outline-variant bg-surface-container-low/40 flex flex-col md:flex-row md:items-center justify-between gap-4">
          {/* Category Tabs & Total Count */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setSelectedCategory('ALL')}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer ${
                selectedCategory === 'ALL'
                  ? 'bg-primary-container text-on-primary shadow-xs'
                  : 'bg-surface text-on-surface-variant hover:bg-surface-container border border-outline-variant/60'
              }`}
            >
              <span>Semua Produk</span>
              <span
                className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                  selectedCategory === 'ALL' ? 'bg-black/20 text-white' : 'bg-surface-variant'
                }`}
              >
                {products.length}
              </span>
            </button>

            {(['Signature', 'Classic', 'Box Sets', 'Seasonal', 'Beverage'] as ProductCategory[]).map((cat) => (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                  selectedCategory.toLowerCase() === cat.toLowerCase()
                    ? 'bg-primary-container text-on-primary shadow-xs'
                    : 'bg-surface text-on-surface-variant hover:bg-surface-container border border-outline-variant/60'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* Search & View Switcher */}
          <div className="flex items-center gap-3">
            {/* Search Input */}
            <div className="relative w-full sm:w-60">
              <span className="material-symbols-outlined absolute left-2.5 top-1/2 -translate-y-1/2 text-outline text-[18px]">
                search
              </span>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari produk, SKU..."
                className="w-full pl-8 pr-3 py-1.5 bg-surface text-xs sm:text-sm border border-outline-variant rounded-xl focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors placeholder:text-outline"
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

            {/* Grid / List Switch */}
            <div className="flex items-center gap-1 border border-outline-variant rounded-xl p-0.5 bg-surface shrink-0">
              <button
                onClick={() => setViewMode('grid')}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors flex items-center gap-1 cursor-pointer ${
                  viewMode === 'grid'
                    ? 'bg-surface-variant text-on-background shadow-xs font-semibold'
                    : 'text-on-surface-variant hover:text-on-background'
                }`}
              >
                <span className="material-symbols-outlined text-[16px]">grid_view</span>
                <span className="hidden sm:inline">Kisi</span>
              </button>
              <button
                onClick={() => setViewMode('list')}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors flex items-center gap-1 cursor-pointer ${
                  viewMode === 'list'
                    ? 'bg-surface-variant text-on-background shadow-xs font-semibold'
                    : 'text-on-surface-variant hover:text-on-background'
                }`}
              >
                <span className="material-symbols-outlined text-[16px]">view_list</span>
                <span className="hidden sm:inline">Daftar</span>
              </button>
            </div>
          </div>
        </div>

        {/* LOADING STATE */}
        {isLoading && (
          <div className="p-8">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6 animate-pulse">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <div key={n} className="bg-surface-container-low rounded-2xl h-72 border border-outline-variant/40 flex flex-col p-4">
                  <div className="h-36 bg-surface-container-high rounded-xl mb-3" />
                  <div className="h-4 bg-surface-container-high rounded w-3/4 mb-2" />
                  <div className="h-3 bg-surface-container-high rounded w-1/2 mb-4" />
                  <div className="mt-auto h-8 bg-surface-container-high rounded" />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ERROR STATE */}
        {!isLoading && error && (
          <div className="p-10 text-center flex flex-col items-center justify-center gap-3">
            <div className="w-12 h-12 rounded-full bg-error-container/60 text-error flex items-center justify-center">
              <span className="material-symbols-outlined text-2xl">error_outline</span>
            </div>
            <h3 className="font-bold text-base text-on-surface">Gagal Memuat Produk</h3>
            <p className="text-xs text-on-surface-variant max-w-md">{error}</p>
            <button
              onClick={loadProducts}
              className="mt-2 px-4 py-2 bg-primary-container text-on-primary font-bold text-xs rounded-xl shadow-xs hover:bg-surface-tint transition-all cursor-pointer flex items-center gap-1.5"
            >
              <span className="material-symbols-outlined text-[16px]">refresh</span>
              <span>Coba Lagi</span>
            </button>
          </div>
        )}

        {/* EMPTY STATE */}
        {!isLoading && !error && filteredProducts.length === 0 && (
          <div className="p-12 text-center flex flex-col items-center justify-center gap-2">
            <div className="w-14 h-14 rounded-full bg-surface-container flex items-center justify-center text-outline mb-1">
              <span className="material-symbols-outlined text-3xl">bakery_dining</span>
            </div>
            <h3 className="font-bold text-sm text-on-surface">
              {searchQuery || selectedCategory !== 'ALL'
                ? 'Tidak ada produk yang cocok'
                : 'Belum Ada Produk di Katalog'}
            </h3>
            <p className="text-xs text-on-surface-variant max-w-sm">
              {searchQuery || selectedCategory !== 'ALL'
                ? 'Coba sesuaikan kata kunci atau pilih kategori lain.'
                : 'Data produk belum tersedia di tabel database Supabase.'}
            </p>
            {canManage && !searchQuery && selectedCategory === 'ALL' && (
              <button
                onClick={handleOpenAdd}
                className="mt-3 px-4 py-2 bg-primary-container text-on-primary font-bold text-xs rounded-xl shadow-xs hover:bg-surface-tint transition-all cursor-pointer flex items-center gap-1.5"
              >
                <span className="material-symbols-outlined text-[16px]">add</span>
                <span>Tambah Produk Pertama</span>
              </button>
            )}
            {(searchQuery || selectedCategory !== 'ALL') && (
              <button
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategory('ALL');
                }}
                className="mt-3 px-3.5 py-1.5 bg-surface-container-high hover:bg-surface-container-highest text-primary font-semibold text-xs rounded-lg transition-colors cursor-pointer"
              >
                Atur Ulang Filter
              </button>
            )}
          </div>
        )}

        {/* Products Content: Grid or List */}
        {!isLoading && !error && filteredProducts.length > 0 && (
          <>
            {viewMode === 'grid' ? (
              <div className="p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                {filteredProducts.map((prod) => {
                  const stockStatus = getStockStatus(prod);
                  return (
                    <div
                      key={prod.id}
                      className={`group relative flex flex-col bg-surface-container-lowest border rounded-2xl overflow-hidden hover:shadow-md transition-all ${
                        !prod.isAvailable
                          ? 'border-outline-variant/60 opacity-75 grayscale-[25%]'
                          : 'border-outline-variant'
                      }`}
                    >
                      {/* Image Container */}
                      <div className="h-44 w-full bg-surface-container relative overflow-hidden shrink-0">
                        {prod.imageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={prod.imageUrl}
                            alt={prod.name}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-outline bg-surface-container-low">
                            <span className="material-symbols-outlined text-4xl">bakery_dining</span>
                          </div>
                        )}

                        {/* Availability Status Badge */}
                        <div className="absolute top-3 right-3 bg-surface-container-lowest/90 backdrop-blur-xs px-2 py-0.5 rounded-full text-[11px] font-semibold text-on-background flex items-center gap-1.5 border border-outline-variant/50 shadow-2xs">
                          {stockStatus === 'in_stock' ? (
                            <>
                              <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                              Tersedia
                            </>
                          ) : (
                            <>
                              <span className="w-2 h-2 rounded-full bg-outline"></span>
                              <span className="text-on-surface-variant">Tidak Tersedia</span>
                            </>
                          )}
                        </div>

                        {/* Owner/Manager Quick Actions Overlay */}
                        {canManage && (
                          <div className="absolute top-3 left-3 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleOpenEdit(prod);
                              }}
                              title="Ubah Produk"
                              className="p-1.5 rounded-lg bg-surface-container-lowest/90 text-on-surface hover:text-primary hover:bg-surface border border-outline-variant/60 shadow-xs cursor-pointer"
                            >
                              <span className="material-symbols-outlined text-[16px]">edit</span>
                            </button>
                            {canDelete && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDeleteProduct(prod);
                                }}
                                title="Hapus Produk (Owner)"
                                className="p-1.5 rounded-lg bg-surface-container-lowest/90 text-error hover:bg-error-container border border-outline-variant/60 shadow-xs cursor-pointer"
                              >
                                <span className="material-symbols-outlined text-[16px]">delete</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Content */}
                      <div className="p-4 flex flex-col flex-1">
                        <div className="flex justify-between items-start mb-1">
                          <span className="text-[11px] font-semibold text-primary uppercase tracking-wider">
                            {prod.category}
                          </span>
                          <span className="text-sm font-bold text-on-background">
                            {prod.priceFormatted}
                          </span>
                        </div>

                        <h4 className="text-base font-bold text-on-background mb-1">
                          {prod.name}
                        </h4>

                        <p className="text-xs text-on-surface-variant mb-4 line-clamp-2">
                          {prod.description || 'Donat artisan lembut buatan tangan dengan bahan premium.'}
                        </p>

                        {/* Bottom Bar: Status & Actions */}
                        <div className="mt-auto pt-3 border-t border-outline-variant flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] text-outline uppercase tracking-wider font-semibold">
                              SKU: {prod.sku || '-'}
                            </span>
                          </div>

                          <div className="flex items-center gap-2">
                            {/* Edit Button for Owner / Manager */}
                            {canManage && (
                              <button
                                type="button"
                                onClick={() => handleOpenEdit(prod)}
                                className="text-xs font-semibold text-primary hover:text-primary-container px-2 py-1 rounded-md hover:bg-surface-container transition-colors cursor-pointer"
                              >
                                Ubah
                              </button>
                            )}

                            {/* Availability Toggle Switch */}
                            <label
                              title={
                                canManage
                                  ? 'Ubah ketersediaan produk'
                                  : 'Hanya owner/manager yang dapat mengubah status'
                              }
                              className={`relative inline-flex items-center ${
                                canManage ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={prod.isAvailable}
                                disabled={!canManage}
                                onChange={() => handleToggleAvailability(prod.id)}
                                className="sr-only peer"
                              />
                              <div className="w-9 h-5 bg-surface-variant peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-primary-container"></div>
                            </label>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              /* LIST VIEW */
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-surface-container-low/60 border-b border-outline-variant text-xs font-semibold text-on-surface-variant tracking-wider uppercase">
                      <th className="p-4 font-bold">Produk</th>
                      <th className="p-4 font-bold">Kategori</th>
                      <th className="p-4 font-bold">Harga</th>
                      <th className="p-4 font-bold text-center">Status</th>
                      <th className="p-4 font-bold text-center">Tersedia</th>
                      {canManage && <th className="p-4 font-bold text-center">Aksi</th>}
                    </tr>
                  </thead>
                  <tbody className="text-sm divide-y divide-outline-variant">
                    {filteredProducts.map((prod) => {
                      const stockStatus = getStockStatus(prod);
                      return (
                        <tr
                          key={prod.id}
                          className="hover:bg-surface-container-low/50 transition-colors"
                        >
                          {/* Product & SKU */}
                          <td className="p-4">
                            <div className="flex items-center gap-3">
                              <div className="w-12 h-12 rounded-xl bg-surface-container overflow-hidden shrink-0 border border-outline-variant/60">
                                {prod.imageUrl ? (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img
                                    src={prod.imageUrl}
                                    alt={prod.name}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <div className="w-full h-full flex items-center justify-center text-outline">
                                    <span className="material-symbols-outlined text-[20px]">
                                      bakery_dining
                                    </span>
                                  </div>
                                )}
                              </div>
                              <div>
                                <div className="font-semibold text-xs md:text-sm text-on-surface">{prod.name}</div>
                                <div className="text-[11px] text-on-surface-variant">
                                  SKU: {prod.sku || '-'}
                                </div>
                              </div>
                            </div>
                          </td>

                          {/* Category */}
                          <td className="p-4">
                            <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-surface-container text-on-surface-variant border border-outline-variant/50">
                              {prod.category}
                            </span>
                          </td>

                          {/* Price */}
                          <td className="p-4 font-bold text-xs md:text-sm text-on-surface">
                            {prod.priceFormatted}
                          </td>

                          {/* Status */}
                          <td className="p-4 text-center">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border ${
                                stockStatus === 'in_stock'
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                  : 'bg-surface-variant text-on-surface-variant border-outline-variant'
                              }`}
                            >
                              {stockStatus === 'in_stock' ? 'Tersedia' : 'Tidak Tersedia'}
                            </span>
                          </td>

                          {/* Availability Toggle */}
                          <td className="p-4 text-center">
                            <label
                              title={
                                canManage
                                  ? 'Ubah ketersediaan produk'
                                  : 'Hanya owner/manager yang dapat mengubah status'
                              }
                              className={`relative inline-flex items-center ${
                                canManage ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={prod.isAvailable}
                                disabled={!canManage}
                                onChange={() => handleToggleAvailability(prod.id)}
                                className="sr-only peer"
                              />
                              <div className="w-9 h-5 bg-surface-variant peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-primary-container"></div>
                            </label>
                          </td>

                          {/* Actions */}
                          {canManage && (
                            <td className="p-4 text-center">
                              <div className="flex items-center justify-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleOpenEdit(prod)}
                                  title="Ubah Produk"
                                  className="p-1.5 rounded-lg text-on-surface-variant hover:text-primary hover:bg-surface-container transition-colors cursor-pointer"
                                >
                                  <span className="material-symbols-outlined text-[18px]">edit</span>
                                </button>
                                {canDelete && (
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteProduct(prod)}
                                    title="Hapus Produk (Owner)"
                                    className="p-1.5 rounded-lg text-on-surface-variant hover:text-error hover:bg-error-container/40 transition-colors cursor-pointer"
                                  >
                                    <span className="material-symbols-outlined text-[18px]">delete</span>
                                  </button>
                                )}
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </div>

      {/* Add / Edit Product Modal */}
      <AddProductModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setEditingProduct(null);
        }}
        initialProduct={editingProduct}
        onSuccess={handleModalSuccess}
      />
    </div>
  );
}
