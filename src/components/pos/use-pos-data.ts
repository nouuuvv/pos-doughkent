'use client';

import * as React from 'react';
import type { Customer, Product } from '@/types';
import { fetchProducts } from '@/lib/services/products-service';
import { fetchCustomers } from '@/lib/services/customers-service';

const LOAD_ERROR = 'Gagal memuat data kasir dari database';

type LoadResult =
  | { ok: true; products: Product[]; customers: Customer[] }
  | { ok: false; error: string };

async function loadPosData(): Promise<LoadResult> {
  try {
    const [products, customers] = await Promise.all([fetchProducts(), fetchCustomers()]);
    return { ok: true, products, customers };
  } catch (err: unknown) {
    return { ok: false, error: err instanceof Error ? err.message : LOAD_ERROR };
  }
}

export function usePosData() {
  const [products, setProducts] = React.useState<Product[]>([]);
  const [customers, setCustomers] = React.useState<Customer[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);

  const apply = React.useCallback((result: LoadResult) => {
    if (result.ok) {
      setProducts(result.products);
      setCustomers(result.customers);
    } else {
      setLoadError(result.error);
    }
    setIsLoading(false);
  }, []);

  // State is only set in the .then callback, never synchronously inside the effect.
  React.useEffect(() => {
    loadPosData().then(apply);
  }, [apply]);

  const retry = React.useCallback(() => {
    setIsLoading(true);
    setLoadError(null);
    loadPosData().then(apply);
  }, [apply]);

  return { products, customers, isLoading, loadError, retry };
}
