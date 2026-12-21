import { createClient } from '@/lib/supabase/client';
import {
  DUPLICATE_PRODUCT_NAME_MESSAGE,
  compareProductsNatural,
  findDuplicateProduct,
  isProductNameUniqueViolation,
  normalizeProductName,
} from '@/lib/products/product-name';
import type { Database, ProductCategory } from '@/types/database.types';
import type { Product } from '@/types';
import { formatRupiah } from '@/lib/transaction-calculations';

type ProductRow = Database['public']['Tables']['products']['Row'];
type ProductInsert = Database['public']['Tables']['products']['Insert'];
type ProductUpdate = Database['public']['Tables']['products']['Update'];

export function mapDatabaseProductToProduct(row: ProductRow): Product {
  const priceNum = Number(row.price) || 0;
  return {
    id: row.id,
    sku: row.sku ?? undefined,
    name: row.name,
    category: row.category,
    description: row.description ?? undefined,
    price: priceNum,
    priceFormatted: formatRupiah(priceNum),
    imageUrl: row.image_url ?? undefined,
    isAvailable: row.is_available,
    stockLimit: 100,
    currentStock: row.stock ?? 0,
    totalSold: 0,
    revenueGenerated: 0,
  };
}

export async function fetchProducts(): Promise<Product[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from('products')
    .select('*')
    .order('name', { ascending: true });

  if (error) {
    console.error('Error fetching products from Supabase:', error);
    throw new Error(error.message || 'Gagal memuat katalog produk dari database');
  }

  return (data || []).map(mapDatabaseProductToProduct).sort(compareProductsNatural);
}

export async function createProduct(payload: {
  name: string;
  category: ProductCategory;
  price: number;
  description?: string | null;
  sku?: string | null;
  image_url?: string | null;
  is_available?: boolean;
}): Promise<Product> {
  const supabase = createClient();
  const normalizedName = normalizeProductName(payload.name);

  const { data: existing } = await supabase.from('products').select('id, name');
  if (findDuplicateProduct(existing ?? [], normalizedName)) {
    throw new Error(DUPLICATE_PRODUCT_NAME_MESSAGE);
  }

  const insertData: ProductInsert = {
    name: normalizedName,
    category: payload.category,
    price: payload.price,
    description: payload.description?.trim() || null,
    sku: payload.sku?.trim() || null,
    image_url: payload.image_url?.trim() || null,
    is_available: payload.is_available ?? true,
    stock: 0,
  };

  const { data, error } = await supabase
    .from('products')
    .insert(insertData)
    .select()
    .single();

  if (error) {
    if (isProductNameUniqueViolation(error)) {
      throw new Error(DUPLICATE_PRODUCT_NAME_MESSAGE);
    }
    console.error('Error creating product in Supabase:', error);
    throw new Error(error.message || 'Gagal menambahkan produk ke database');
  }

  return mapDatabaseProductToProduct(data);
}

export async function updateProduct(
  id: string,
  payload: {
    name?: string;
    category?: ProductCategory;
    price?: number;
    description?: string | null;
    sku?: string | null;
    image_url?: string | null;
    is_available?: boolean;
  }
): Promise<Product> {
  const supabase = createClient();
  const updateData: ProductUpdate = {};

  if (payload.name !== undefined) {
    const normalizedName = normalizeProductName(payload.name);
    const { data: existing } = await supabase.from('products').select('id, name');
    if (findDuplicateProduct(existing ?? [], normalizedName, id)) {
      throw new Error(DUPLICATE_PRODUCT_NAME_MESSAGE);
    }
    updateData.name = normalizedName;
  }
  if (payload.category !== undefined) updateData.category = payload.category;
  if (payload.price !== undefined) updateData.price = payload.price;
  if (payload.description !== undefined) updateData.description = payload.description?.trim() || null;
  if (payload.sku !== undefined) updateData.sku = payload.sku?.trim() || null;
  if (payload.image_url !== undefined) updateData.image_url = payload.image_url?.trim() || null;
  if (payload.is_available !== undefined) updateData.is_available = payload.is_available;

  const { data, error } = await supabase
    .from('products')
    .update(updateData)
    .eq('id', id)
    .select()
    .single();

  if (error) {
    if (isProductNameUniqueViolation(error)) {
      throw new Error(DUPLICATE_PRODUCT_NAME_MESSAGE);
    }
    console.error('Error updating product in Supabase:', error);
    throw new Error(error.message || 'Gagal memperbarui data produk');
  }

  return mapDatabaseProductToProduct(data);
}

export async function toggleProductAvailability(
  id: string,
  isAvailable: boolean
): Promise<Product> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from('products')
    .update({ is_available: isAvailable })
    .eq('id', id)
    .select()
    .single();

  if (error) {
    console.error('Error updating product availability:', error);
    throw new Error(error.message || 'Gagal mengubah ketersediaan produk');
  }

  return mapDatabaseProductToProduct(data);
}

export async function deleteProduct(id: string): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase.from('products').delete().eq('id', id);

  if (error) {
    console.error('Error deleting product:', error);
    throw new Error(error.message || 'Gagal menghapus produk. Pastikan Anda memiliki hak akses owner.');
  }
}
