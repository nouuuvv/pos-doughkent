'use client';

import * as React from 'react';
import { LayoutGrid, LayoutList, Plus, Search } from 'lucide-react';
import { Product } from '@/types';
import { useCan } from '@/context/user-context';
import { fetchProducts, toggleProductAvailability } from '@/lib/services/products-service';
import { notify } from '@/lib/notify';
import { Button } from '@/components/ui/button';
import { EmptyState, Skeleton } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Money } from '@/components/ui/money';
import { Segmented } from '@/components/ui/segmented';
import { AddProductModal } from './add-product-modal';

type ViewMode = 'list' | 'grid';

export function ProductsCatalog() {
  const canManage = useCan('products.manage');

  const [products, setProducts] = React.useState<Product[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [searchQuery, setSearchQuery] = React.useState('');
  const [activeCategory, setActiveCategory] = React.useState('ALL');
  const [viewMode, setViewMode] = React.useState<ViewMode>('list');
  const [togglingId, setTogglingId] = React.useState<string | null>(null);

  const [modalOpen, setModalOpen] = React.useState(false);
  const [editingProduct, setEditingProduct] = React.useState<Product | null>(null);
  const [reloadTick, setReloadTick] = React.useState(0);

  React.useEffect(() => {
    let cancelled = false;
    fetchProducts()
      .then((data) => {
        if (cancelled) return;
        setProducts(data);
        setError(null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Gagal memuat produk.');
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadTick]);

  const categoryOptions = React.useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => {
      if (p.category) set.add(p.category);
    });
    return [
      { value: 'ALL', label: 'Semua' },
      ...Array.from(set).map((cat) => ({ value: cat, label: cat })),
    ];
  }, [products]);

  const filtered = React.useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return products.filter((p) => {
      if (activeCategory !== 'ALL' && p.category !== activeCategory) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        (p.sku?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [products, activeCategory, searchQuery]);

  const handleToggle = async (product: Product, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!canManage || togglingId) return;
    const next = !product.isAvailable;
    setTogglingId(product.id);
    setProducts((prev) =>
      prev.map((p) => (p.id === product.id ? { ...p, isAvailable: next } : p))
    );
    try {
      await toggleProductAvailability(product.id, next);
      notify.success(next ? 'Produk tersedia di kasir.' : 'Produk ditandai habis.');
    } catch {
      setProducts((prev) =>
        prev.map((p) => (p.id === product.id ? { ...p, isAvailable: !next } : p))
      );
      notify.error('Gagal mengubah ketersediaan.');
    } finally {
      setTogglingId(null);
    }
  };

  const openCreate = () => {
    setEditingProduct(null);
    setModalOpen(true);
  };

  const openEdit = (product: Product) => {
    if (!canManage) return;
    setEditingProduct(product);
    setModalOpen(true);
  };

  const handleSaved = (saved: Product, mode: 'create' | 'edit') => {
    setProducts((prev) =>
      mode === 'edit' ? prev.map((p) => (p.id === saved.id ? saved : p)) : [saved, ...prev]
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold text-ink">Produk</h1>
        {canManage && (
          <Button variant="primary" icon={<Plus className="size-4" />} onClick={openCreate}>
            Tambah Produk
          </Button>
        )}
      </div>

      <Segmented
        variant="tabs"
        aria-label="Kategori produk"
        options={categoryOptions}
        value={activeCategory}
        onChange={setActiveCategory}
      />

      <div className="flex items-center gap-3">
        <div className="flex-1">
          <Input
            icon={<Search />}
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari nama produk atau SKU"
            aria-label="Cari produk"
          />
        </div>
        <div className="inline-flex rounded-lg border border-line bg-surface p-0.5">
          <button
            type="button"
            onClick={() => setViewMode('list')}
            aria-label="Tampilan daftar"
            aria-pressed={viewMode === 'list'}
            className={`flex size-9 items-center justify-center rounded-md cursor-pointer ${
              viewMode === 'list' ? 'bg-subtle text-ink' : 'text-ink-muted hover:text-ink'
            }`}
          >
            <LayoutList className="size-4" />
          </button>
          <button
            type="button"
            onClick={() => setViewMode('grid')}
            aria-label="Tampilan grid"
            aria-pressed={viewMode === 'grid'}
            className={`flex size-9 items-center justify-center rounded-md cursor-pointer ${
              viewMode === 'grid' ? 'bg-subtle text-ink' : 'text-ink-muted hover:text-ink'
            }`}
          >
            <LayoutGrid className="size-4" />
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-danger/30 bg-danger-soft p-4 text-sm text-danger">
          <span>{error}</span>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setIsLoading(true);
              setReloadTick((t) => t + 1);
            }}
          >
            Coba lagi
          </Button>
        </div>
      )}

      {isLoading ? (
        <div className="space-y-2 rounded-lg border border-line bg-surface p-4">
          {[1, 2, 3, 4, 5].map((n) => (
            <Skeleton key={n} className="h-12 w-full" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-lg border border-line bg-surface">
          <EmptyState message="Tidak ada produk yang cocok." />
        </div>
      ) : viewMode === 'list' ? (
        <ul className="divide-y divide-line rounded-lg border border-line bg-surface">
          {filtered.map((product) => (
            <li
              key={product.id}
              onClick={() => openEdit(product)}
              className={`flex items-center justify-between gap-3 px-4 py-3 ${
                canManage ? 'cursor-pointer hover:bg-subtle' : ''
              }`}
            >
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-subtle text-sm font-semibold text-ink-muted">
                  {product.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={product.imageUrl}
                      alt={product.name}
                      className="size-full object-cover"
                    />
                  ) : (
                    product.name.charAt(0).toUpperCase()
                  )}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-ink">{product.name}</p>
                  <p className="text-xs text-ink-muted">{product.category}</p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-4">
                <Money value={product.price} className="text-sm font-medium text-ink" />
                <button
                  type="button"
                  role="switch"
                  aria-checked={product.isAvailable}
                  aria-label={`Tersedia ${product.name}`}
                  disabled={!canManage || togglingId === product.id}
                  onClick={(e) => handleToggle(product, e)}
                  className="inline-flex items-center gap-2 text-xs text-ink-muted disabled:opacity-50 cursor-pointer"
                >
                  <span className="hidden sm:inline">Tersedia</span>
                  <span
                    className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                      product.isAvailable ? 'bg-accent' : 'bg-line'
                    }`}
                  >
                    <span
                      className={`inline-block size-4 rounded-full bg-white transition-transform ${
                        product.isAvailable ? 'translate-x-4' : 'translate-x-0.5'
                      }`}
                    />
                  </span>
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {filtered.map((product) => (
            <div
              key={product.id}
              onClick={() => openEdit(product)}
              className={`rounded-lg border border-line bg-surface p-3 ${
                canManage ? 'cursor-pointer hover:bg-subtle' : ''
              }`}
            >
              <div className="aspect-[4/3] overflow-hidden rounded-lg bg-subtle">
                {product.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={product.imageUrl}
                    alt={product.name}
                    className="size-full object-cover"
                  />
                ) : (
                  <div className="flex size-full items-center justify-center text-2xl font-semibold text-ink-muted">
                    {product.name.charAt(0).toUpperCase()}
                  </div>
                )}
              </div>
              <p className="mt-2 truncate text-sm font-medium text-ink">{product.name}</p>
              <p className="text-xs text-ink-muted">{product.category}</p>
              <div className="mt-2 flex items-center justify-between">
                <Money value={product.price} className="text-sm font-medium text-ink" />
                <button
                  type="button"
                  role="switch"
                  aria-checked={product.isAvailable}
                  aria-label={`Tersedia ${product.name}`}
                  disabled={!canManage || togglingId === product.id}
                  onClick={(e) => handleToggle(product, e)}
                  className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors disabled:opacity-50 cursor-pointer ${
                    product.isAvailable ? 'bg-accent' : 'bg-line'
                  }`}
                >
                  <span
                    className={`inline-block size-4 rounded-full bg-white transition-transform ${
                      product.isAvailable ? 'translate-x-4' : 'translate-x-0.5'
                    }`}
                  />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <AddProductModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onSuccess={handleSaved}
        initialProduct={editingProduct}
      />
    </div>
  );
}
