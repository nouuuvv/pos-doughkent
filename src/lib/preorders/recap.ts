import type { Order } from '../../types/index.ts';

export interface ProductionRecapOrderRef {
  orderId: string;
  orderNumber: string;
  customerName: string;
  quantity: number;
  scheduledAt: string;
}

export interface ProductionRecapItem {
  productId: string;
  productName: string;
  totalQuantity: number;
  orders: ProductionRecapOrderRef[];
}

export interface ProductionRecapResult {
  totalPcs: number;
  items: ProductionRecapItem[];
  baruOrderIds: string[];
}

export function toJakartaDateKey(iso?: string | null): string {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
}

/**
 * Pure aggregation for Rekap Produksi:
 * Counts PRODUCT line items for PREORDER orders on `targetDate` (YYYY-MM-DD, Asia/Jakarta)
 * with fulfillmentStatus BARU or DIPRODUKSI, excluding VOID orders and DELIVERY_FEE lines.
 */
export function aggregateProductionRecap(
  orders: readonly Order[],
  targetDate: string
): ProductionRecapResult {
  const byProduct = new Map<string, ProductionRecapItem>();
  const baruOrderIds: string[] = [];
  let totalPcs = 0;

  for (const order of orders) {
    if (order.fulfillmentType !== 'PREORDER') continue;
    if (order.paymentStatus === 'VOID') continue;
    if (order.fulfillmentStatus !== 'BARU' && order.fulfillmentStatus !== 'DIPRODUKSI') continue;
    if (toJakartaDateKey(order.scheduledAt) !== targetDate) continue;

    if (order.fulfillmentStatus === 'BARU') {
      baruOrderIds.push(order.id);
    }

    for (const item of order.items) {
      if (item.itemType === 'DELIVERY_FEE') continue;
      if (item.quantity <= 0) continue;

      const key = item.productId || item.productName;
      const existing = byProduct.get(key) ?? {
        productId: item.productId,
        productName: item.productName,
        totalQuantity: 0,
        orders: [],
      };
      existing.totalQuantity += item.quantity;
      existing.orders.push({
        orderId: order.id,
        orderNumber: order.orderNumber,
        customerName: order.customerName,
        quantity: item.quantity,
        scheduledAt: order.scheduledAt ?? order.createdAt,
      });
      byProduct.set(key, existing);
      totalPcs += item.quantity;
    }
  }

  const items = Array.from(byProduct.values()).sort(
    (a, b) => b.totalQuantity - a.totalQuantity || a.productName.localeCompare(b.productName)
  );

  return { totalPcs, items, baruOrderIds };
}

export type CapacityTone = 'normal' | 'warning' | 'danger';

export function getCapacityTone(totalPcs: number, dailyCapacity: number): CapacityTone {
  if (dailyCapacity <= 0) return 'normal';
  const ratio = totalPcs / dailyCapacity;
  if (ratio > 1) return 'danger';
  if (ratio > 0.9) return 'warning';
  return 'normal';
}

export function buildMapsUrl(
  deliveryMapUrl?: string | null,
  deliveryAddress?: string | null
): string | null {
  const cleanUrl = deliveryMapUrl?.trim();
  if (cleanUrl) return cleanUrl;
  const cleanAddr = deliveryAddress?.trim();
  if (!cleanAddr) return null;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(cleanAddr)}`;
}

export function buildProductionRecapText(
  dateLabel: string,
  items: readonly ProductionRecapItem[],
  totalPcs: number
): string {
  if (items.length === 0) {
    return `Rekap produksi ${dateLabel}: belum ada pesanan.`;
  }
  const lines = items.map((it) => `- ${it.totalQuantity}x ${it.productName}`);
  return `Rekap produksi ${dateLabel} (Total ${totalPcs} pcs):\n${lines.join('\n')}`;
}
