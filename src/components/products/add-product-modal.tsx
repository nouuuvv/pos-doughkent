'use client';

import * as React from 'react';
import { Product } from '@/types';
import type { ProductCategory } from '@/types/database.types';
import { createProduct, updateProduct } from '@/lib/services/products-service';

interface AddProductModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAddProduct?: (product: Product) => void;
  onSuccess?: (product: Product, mode: 'create' | 'edit') => void;
  initialProduct?: Product | null;
}

const CATEGORY_OPTIONS: ProductCategory[] = ['Signature', 'Classic', 'Box Sets', 'Seasonal', 'Beverage'];

export function AddProductModal({
  isOpen,
  onClose,
  onAddProduct,
  onSuccess,
  initialProduct,
}: AddProductModalProps) {
  const isEdit = Boolean(initialProduct);

  const [name, setName] = React.useState('');
  const [category, setCategory] = React.useState<ProductCategory>('Signature');
  const [price, setPrice] = React.useState('');
  const [stockLimit, setStockLimit] = React.useState('100');
  const [description, setDescription] = React.useState('');
  const [sku, setSku] = React.useState('');
  const [imageUrl, setImageUrl] = React.useState('');
  const [isAvailable, setIsAvailable] = React.useState(true);
  const [errors, setErrors] = React.useState<{ name?: string; price?: string }>({});
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [submitError, setSubmitError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (initialProduct) {
      setName(initialProduct.name);
      setCategory(initialProduct.category as ProductCategory);
      setPrice(String(initialProduct.price));
      setStockLimit(String(initialProduct.stockLimit || 100));
      setDescription(initialProduct.description || '');
      setSku(initialProduct.sku || '');
      setImageUrl(initialProduct.imageUrl || '');
      setIsAvailable(initialProduct.isAvailable);
    } else {
      setName('');
      setCategory('Signature');
      setPrice('');
      setStockLimit('100');
      setDescription('');
      setSku('');
      setImageUrl('');
      setIsAvailable(true);
    }
    setErrors({});
    setSubmitError(null);
  }, [initialProduct, isOpen]);

  const handleClose = () => {
    setErrors({});
    setSubmitError(null);
    onClose();
  };

  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        handleClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    const newErrors: { name?: string; price?: string } = {};

    if (!name.trim()) {
      newErrors.name = 'Nama produk wajib diisi';
    }

    const numPrice = parseInt(price.replace(/[^0-9]/g, ''), 10);
    if (isNaN(numPrice) || numPrice < 0) {
      newErrors.price = 'Masukkan harga yang valid dalam Rupiah';
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    setIsSubmitting(true);
    try {
      const defaultImage =
        category === 'Box Sets'
          ? 'https://lh3.googleusercontent.com/aida-public/AB6AXuDG2HMcvOSfUi__7IdkD9pgCvAot1jCNrm5pvSHVaVJAmvRY1KySQzBEPF6SMH_m_PwyTyQpPaWJoEyuYwM5JpzCpDh7uY67p9_3uFmqO8q7eAVRiHVndLB2wdb53-_9f07uee5bAdGWrcXmIB5MmPwUdZxWVzVNk1fNFPM8xGIQYCmT9t_jXjxe3cxQelHM-Bc9kbco-40vYpWfzv-PfI1WTSkiQhuFIcaQLQe9vz38nZ6hDXQUlas'
          : category === 'Beverage'
          ? 'https://images.unsplash.com/photo-1517256064527-09c73fc73e38?auto=format&fit=crop&w=600&q=80'
          : 'https://lh3.googleusercontent.com/aida-public/AB6AXuBVhumvtGlnY8su-Gsh4PyUZGCto_EV82qgS2BsMgI898UbSGR_GhviswA0UwQnJILZ9xHJaOgcrzi54cn-hEhHwctSf4r6bnSjLst7oXpC3BdbD2s0jrcQNoQf9rsBvbkGN7qMJhagisKgJgi9F67QayRnvVqqE_9UTj-4yWrSTC2W__v0cQrFTcYNzAf5bRj47c2JeuSmJ-a4DbEeHMwczsoVM8T3WzuFm9eV-BtUe9UobP-CJqE8';

      let savedProduct: Product;

      if (isEdit && initialProduct) {
        savedProduct = await updateProduct(initialProduct.id, {
          name: name.trim(),
          category,
          price: numPrice,
          description: description.trim() || null,
          sku: sku.trim() || null,
          image_url: imageUrl.trim() || defaultImage,
          is_available: isAvailable,
        });
        onSuccess?.(savedProduct, 'edit');
      } else {
        const generatedSku =
          sku.trim() ||
          `PURI-${category.substring(0, 3).toUpperCase()}-${Math.floor(100 + Math.random() * 900)}`;

        savedProduct = await createProduct({
          name: name.trim(),
          category,
          price: numPrice,
          description: description.trim() || null,
          sku: generatedSku,
          image_url: imageUrl.trim() || defaultImage,
          is_available: isAvailable,
        });
        onAddProduct?.(savedProduct);
        onSuccess?.(savedProduct, 'create');
      }

      handleClose();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Terjadi kesalahan saat menyimpan produk';
      setSubmitError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/40 backdrop-blur-xs transition-opacity"
        onClick={handleClose}
      />

      {/* Modal Card */}
      <div className="relative w-full max-w-lg bg-surface rounded-2xl border border-outline-variant shadow-xl overflow-hidden z-10 flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="p-5 border-b border-outline-variant bg-surface-container-low flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-primary-container/10 flex items-center justify-center text-primary-container">
              <span className="material-symbols-outlined text-[20px]">
                {isEdit ? 'edit_note' : 'add_circle'}
              </span>
            </div>
            <div>
              <h2 className="text-lg font-bold text-on-surface">
                {isEdit ? 'Ubah Data Produk' : 'Tambah Produk Baru'}
              </h2>
              <p className="text-xs text-on-surface-variant">
                {isEdit
                  ? 'Perbarui varian donat, harga jual, atau status ketersediaan'
                  : 'Tambahkan varian donat, box set, atau minuman ke katalog Supabase'}
              </p>
            </div>
          </div>
          <button
            onClick={handleClose}
            className="text-on-surface-variant hover:text-on-surface p-1.5 rounded-lg hover:bg-surface-container-high transition-colors"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
          {submitError && (
            <div className="p-3 rounded-xl bg-error-container/40 border border-error/30 text-on-error-container text-xs flex items-start gap-2">
              <span className="material-symbols-outlined text-[18px] text-error shrink-0">error</span>
              <div>
                <p className="font-semibold">Gagal Menyimpan</p>
                <p className="text-[11px] mt-0.5">{submitError}</p>
              </div>
            </div>
          )}

          {/* Product Name */}
          <div>
            <label className="block text-xs font-semibold text-on-surface uppercase tracking-wider mb-1.5">
              Nama Produk <span className="text-error">*</span>
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
              }}
              placeholder="Contoh: Pistachio Rose Glazed"
              className={`w-full px-3.5 py-2 text-sm bg-surface-container-lowest border rounded-lg focus:outline-none focus:ring-1 focus:ring-primary ${
                errors.name
                  ? 'border-error text-error focus:border-error'
                  : 'border-outline-variant text-on-surface focus:border-primary'
              }`}
            />
            {errors.name && (
              <p className="text-xs text-error mt-1 flex items-center gap-1">
                <span className="material-symbols-outlined text-[14px]">error</span>
                {errors.name}
              </p>
            )}
          </div>

          {/* Category & SKU */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-on-surface uppercase tracking-wider mb-1.5">
                Kategori
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ProductCategory)}
                className="w-full px-3.5 py-2 text-sm bg-surface-container-lowest border border-outline-variant rounded-lg text-on-surface focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
              >
                {CATEGORY_OPTIONS.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-on-surface uppercase tracking-wider mb-1.5">
                SKU (Opsional)
              </label>
              <input
                type="text"
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                placeholder="Contoh: PURI-SIG-04"
                className="w-full px-3.5 py-2 text-sm bg-surface-container-lowest border border-outline-variant rounded-lg text-on-surface focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
              />
            </div>
          </div>

          {/* Price & Image URL */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-on-surface uppercase tracking-wider mb-1.5">
                Harga Jual (Rp) <span className="text-error">*</span>
              </label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-outline">
                  Rp
                </span>
                <input
                  type="text"
                  value={price}
                  onChange={(e) => {
                    setPrice(e.target.value);
                    if (errors.price) setErrors((prev) => ({ ...prev, price: undefined }));
                  }}
                  placeholder="18.000"
                  className={`w-full pl-9 pr-3.5 py-2 text-sm bg-surface-container-lowest border rounded-lg focus:outline-none focus:ring-1 focus:ring-primary ${
                    errors.price
                      ? 'border-error text-error focus:border-error'
                      : 'border-outline-variant text-on-surface focus:border-primary'
                  }`}
                />
              </div>
              {errors.price && (
                <p className="text-xs text-error mt-1 flex items-center gap-1">
                  <span className="material-symbols-outlined text-[14px]">error</span>
                  {errors.price}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-on-surface uppercase tracking-wider mb-1.5">
                URL Gambar (Opsional)
              </label>
              <input
                type="text"
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="https://images.unsplash.com/..."
                className="w-full px-3.5 py-2 text-sm bg-surface-container-lowest border border-outline-variant rounded-lg text-on-surface focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
              />
            </div>
          </div>

          {/* Description */}
          <div>
            <label className="block text-xs font-semibold text-on-surface uppercase tracking-wider mb-1.5">
              Deskripsi (Opsional)
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Donat artisan lembut buatan tangan dengan glaze pistachio..."
              className="w-full px-3.5 py-2 text-sm bg-surface-container-lowest border border-outline-variant rounded-lg text-on-surface focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary resize-none"
            />
          </div>

          {/* Availability Toggle */}
          <div className="flex items-center justify-between p-3 rounded-lg border border-outline-variant/60 bg-surface-container-low/40">
            <div>
              <div className="text-xs font-semibold text-on-surface">Status Ketersediaan</div>
              <div className="text-[11px] text-on-surface-variant">
                Tampilkan menu aktif di kasir POS
              </div>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={isAvailable}
                onChange={(e) => setIsAvailable(e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-9 h-5 bg-surface-variant peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-primary-container"></div>
            </label>
          </div>

          {/* Modal Actions */}
          <div className="pt-4 border-t border-outline-variant flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={handleClose}
              disabled={isSubmitting}
              className="px-4 py-2 text-sm font-medium text-on-surface-variant hover:text-on-surface bg-surface border border-outline-variant rounded-lg hover:bg-surface-container-low transition-colors disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-4 py-2 text-sm font-medium text-on-primary bg-primary-container hover:bg-primary-container/90 rounded-lg transition-colors flex items-center gap-1.5 shadow-sm active:scale-[0.98] disabled:opacity-50"
            >
              {isSubmitting ? (
                <>
                  <span className="material-symbols-outlined text-[18px] animate-spin">progress_activity</span>
                  <span>Menyimpan...</span>
                </>
              ) : (
                <>
                  <span className="material-symbols-outlined text-[18px]">
                    {isEdit ? 'save' : 'add'}
                  </span>
                  <span>{isEdit ? 'Simpan Perubahan' : 'Tambah Produk'}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
