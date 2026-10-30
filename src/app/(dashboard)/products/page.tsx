import * as React from 'react';
import { ProductsCatalog } from '@/components/products/products-catalog';

export const metadata = {
  title: 'Katalog Produk | Puri Donuts Operasional',
  description: 'Kelola master katalog produk, harga jual, ketersediaan menu, dan varian donat artisan.',
};

export default function ProductsPage() {
  return <ProductsCatalog />;
}
