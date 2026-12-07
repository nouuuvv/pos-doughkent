'use client';

import * as React from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { Product } from '@/types';
import type { ProductCategory } from '@/types/database.types';
import { useCan } from '@/context/user-context';
import { createProduct, updateProduct } from '@/lib/services/products-service';
import { notify } from '@/lib/notify';
import { IMAGE_UPLOAD_PRESETS } from '@/lib/utils/image-upload';
import { parseRupiahInput } from '@/lib/transaction-calculations';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { ImageUpload, deleteStorageObjectByUrl } from '@/components/ui/image-upload';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';

interface AddProductModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (product: Product, mode: 'create' | 'edit') => void;
  initialProduct?: Product | null;
}

const DEFAULT_CATEGORIES: ProductCategory[] = [
  'Signature',
  'Classic',
  'Box Sets',
  'Seasonal',
  'Beverage',
];
const NEW_CATEGORY_VALUE = '__NEW__';

export function AddProductModal({
  isOpen,
  onClose,
  onSuccess,
  initialProduct,
}: AddProductModalProps) {
  const canManage = useCan('products.manage');
  const isEdit = Boolean(initialProduct);
  const nameRef = React.useRef<HTMLInputElement>(null);

  const [name, setName] = React.useState('');
  const [category, setCategory] = React.useState<string>('Signature');
  const [customCategory, setCustomCategory] = React.useState('');
  const [rawPrice, setRawPrice] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [imageUrl, setImageUrl] = React.useState('');
  const [isAvailable, setIsAvailable] = React.useState(true);
  const [detailsOpen, setDetailsOpen] = React.useState(false);
  const [errors, setErrors] = React.useState<{ name?: string; price?: string; category?: string }>({});
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [submitError, setSubmitError] = React.useState<string | null>(null);

  const [syncKey, setSyncKey] = React.useState<{ isOpen: boolean; id: string | null }>({
    isOpen: false,
    id: null,
  });
  const currentId = initialProduct?.id ?? null;
  if (syncKey.isOpen !== isOpen || syncKey.id !== currentId) {
    setSyncKey({ isOpen, id: currentId });
    if (isOpen) {
      setName(initialProduct?.name ?? '');
      const initCat = initialProduct?.category ?? 'Signature';
      if ((DEFAULT_CATEGORIES as string[]).includes(initCat)) {
        setCategory(initCat);
        setCustomCategory('');
      } else {
        setCategory(NEW_CATEGORY_VALUE);
        setCustomCategory(initCat);
      }
      setRawPrice(initialProduct ? initialProduct.price.toLocaleString('id-ID') : '');
      setDescription(initialProduct?.description ?? '');
      setImageUrl(initialProduct?.imageUrl ?? '');
      setIsAvailable(initialProduct?.isAvailable ?? true);
      setDetailsOpen(Boolean(initialProduct?.description));
      setErrors({});
      setSubmitError(null);
    }
  }

  React.useEffect(() => {
    if (isOpen) {
      requestAnimationFrame(() => nameRef.current?.focus());
    }
  }, [isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    const nextErrors: { name?: string; price?: string; category?: string } = {};

    const resolvedCategory = (
      category === NEW_CATEGORY_VALUE ? customCategory : category
    ).trim();
    const numPrice = parseRupiahInput(rawPrice);

    if (!name.trim()) nextErrors.name = 'Nama produk wajib diisi.';
    if (!resolvedCategory) nextErrors.category = 'Kategori wajib diisi.';
    if (!rawPrice.trim() || numPrice < 0) nextErrors.price = 'Masukkan harga yang valid.';

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setIsSubmitting(true);
    try {
      if (isEdit && initialProduct) {
        const previousImageUrl = initialProduct.imageUrl;
        const nextImageUrl = imageUrl.trim() || null;
        const saved = await updateProduct(initialProduct.id, {
          name: name.trim(),
          category: resolvedCategory as ProductCategory,
          price: numPrice,
          description: description.trim() || null,
          image_url: nextImageUrl,
          is_available: isAvailable,
        });
        if (previousImageUrl && previousImageUrl !== nextImageUrl) {
          void deleteStorageObjectByUrl(previousImageUrl, IMAGE_UPLOAD_PRESETS.product.bucket);
        }
        onSuccess?.(saved, 'edit');
        notify.success('Produk diperbarui.');
      } else {
        const generatedSku = `PURI-${resolvedCategory.substring(0, 3).toUpperCase()}-${Math.floor(100 + Math.random() * 900)}`;
        const saved = await createProduct({
          name: name.trim(),
          category: resolvedCategory as ProductCategory,
          price: numPrice,
          description: description.trim() || null,
          sku: generatedSku,
          image_url: imageUrl.trim() || null,
          is_available: isAvailable,
        });
        onSuccess?.(saved, 'create');
        notify.success('Produk ditambahkan.');
      }
      onClose();
    } catch (err: unknown) {
      setSubmitError(err instanceof Error ? err.message : 'Gagal menyimpan produk.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog
      open={isOpen}
      onClose={() => {
        if (!isSubmitting) onClose();
      }}
      title={isEdit ? 'Edit Produk' : 'Tambah Produk'}
      size="md"
      footer={
        <>
          <Button variant="secondary" disabled={isSubmitting} onClick={onClose}>
            Batal
          </Button>
          <Button type="submit" form="product-form" variant="primary" isLoading={isSubmitting}>
            {isEdit ? 'Simpan' : 'Tambah Produk'}
          </Button>
        </>
      }
    >
      <form id="product-form" onSubmit={handleSubmit} className="space-y-4">
        {submitError && (
          <p className="rounded-lg border border-danger/30 bg-danger-soft p-3 text-xs font-medium text-danger">
            {submitError}
          </p>
        )}

        <Input
          ref={nameRef}
          label="Nama Produk"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.preventDefault();
          }}
          error={errors.name}
          required
        />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="relative">
            <label htmlFor="product-price" className="mb-1.5 block text-xs font-medium text-ink">
              Harga
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-ink-muted">
                Rp
              </span>
              <input
                id="product-price"
                type="text"
                inputMode="numeric"
                value={rawPrice}
                onChange={(e) => {
                  const num = parseRupiahInput(e.target.value);
                  setRawPrice(num > 0 ? num.toLocaleString('id-ID') : '');
                }}
                placeholder="0"
                className="h-10 w-full rounded-lg border border-line bg-surface pl-9 pr-3 text-base text-ink tabular-nums outline-none focus:border-accent focus:ring-2 focus:ring-accent/15 md:text-sm"
                required
              />
            </div>
            {errors.price && (
              <p className="mt-1.5 text-xs font-medium text-danger">{errors.price}</p>
            )}
          </div>

          <Select
            label="Kategori"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            error={errors.category}
          >
            {DEFAULT_CATEGORIES.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
            <option value={NEW_CATEGORY_VALUE}>+ Kategori baru...</option>
          </Select>
        </div>

        {category === NEW_CATEGORY_VALUE && (
          <Input
            label="Nama Kategori Baru"
            value={customCategory}
            onChange={(e) => setCustomCategory(e.target.value)}
            placeholder="Masukkan nama kategori"
            error={errors.category}
            required
          />
        )}

        {isEdit && initialProduct?.sku && (
          <Input label="SKU" value={initialProduct.sku} readOnly disabled />
        )}

        <ImageUpload
          value={imageUrl.trim() || null}
          onChange={(url) => setImageUrl(url ?? '')}
          bucket={IMAGE_UPLOAD_PRESETS.product.bucket}
          pathPrefix={IMAGE_UPLOAD_PRESETS.product.pathPrefix}
          maxSidePx={IMAGE_UPLOAD_PRESETS.product.maxSidePx}
          quality={IMAGE_UPLOAD_PRESETS.product.quality}
          shape="square"
          label="Gambar Produk"
          disabled={!canManage || isSubmitting}
        />

        <div className="border-t border-line pt-3">
          <button
            type="button"
            onClick={() => setDetailsOpen((o) => !o)}
            className="flex items-center gap-1.5 text-xs font-medium text-ink-muted hover:text-ink cursor-pointer"
          >
            {detailsOpen ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
            <span>Detail tambahan</span>
          </button>

          {detailsOpen && (
            <div className="mt-3 space-y-1.5">
              <label htmlFor="product-desc" className="block text-xs font-medium text-ink">
                Deskripsi
              </label>
              <textarea
                id="product-desc"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-lg border border-line bg-surface p-3 text-base text-ink outline-none focus:border-accent focus:ring-2 focus:ring-accent/15 md:text-sm"
              />
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-line pt-3">
          <span className="text-sm text-ink">Tersedia di kasir</span>
          <button
            type="button"
            role="switch"
            aria-checked={isAvailable}
            aria-label="Tersedia di kasir"
            onClick={() => setIsAvailable((v) => !v)}
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
              isAvailable ? 'bg-accent' : 'bg-line'
            }`}
          >
            <span
              className={`inline-block size-5 rounded-full bg-white transition-transform ${
                isAvailable ? 'translate-x-5' : 'translate-x-0.5'
              }`}
            />
          </button>
        </div>
      </form>
    </Dialog>
  );
}
