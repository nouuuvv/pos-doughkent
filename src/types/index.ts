export type ProductionStatus = 'PENDING' | 'IN_PRODUCTION' | 'READY' | 'COMPLETED';
export type PaymentStatus = 'PAID' | 'UNPAID' | 'PARTIAL' | 'VOID';
export type LoyaltyTier = 'BRONZE' | 'SILVER' | 'GOLD';
export type FulfillmentType = 'LANGSUNG' | 'PREORDER';
export type HandoverType = 'ANTAR' | 'AMBIL';
export type FulfillmentStatus = 'BARU' | 'DIPRODUKSI' | 'SIAP' | 'DIKIRIM' | 'SELESAI';
export type OrderItemType = 'PRODUCT' | 'DELIVERY_FEE';

export interface KPIStats {
  todayRevenue: {
    amount: number;
    formatted: string;
    percentageChange: number;
    trend: 'up' | 'down';
    label: string;
  };
  todayOrders: {
    total: number;
    pendingCount: number;
    label: string;
  };
  pendingProduction: {
    totalPieces: number;
    alertText: string;
    alertType: 'warning' | 'info' | 'normal';
    label: string;
  };
}

export interface OrderItem {
  id: string;
  productId: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  itemType?: OrderItemType;
}

export interface Order {
  id: string;
  orderNumber: string;
  customerName: string;
  customerId?: string;
  customerAvatar?: string;
  customerPhone?: string;
  customerEmail?: string;
  cashierName?: string;
  cashierId?: string;
  itemsSummary: string;
  items: OrderItem[];
  subtotal?: number;
  subtotalFormatted?: string;
  discountType?: 'PERCENT' | 'FIXED';
  discountValue?: number;
  discountAmount?: number;
  discountAmountFormatted?: string;
  taxRate?: number;
  taxAmount?: number;
  taxAmountFormatted?: string;
  totalAmount: number;
  totalAmountFormatted: string;
  pickupTime?: string;
  pickupDate?: string;
  productionStatus?: ProductionStatus;
  paymentStatus: PaymentStatus;
  paymentMethod?: string;
  paymentMethodDescription?: string;
  paymentAmount?: number;
  paymentAmountFormatted?: string;
  cashReceived?: number;
  cashReceivedFormatted?: string;
  changeAmount?: number;
  changeAmountFormatted?: string;
  paidAt?: string;
  notes?: string;
  createdAt: string;
  fulfillmentType?: FulfillmentType;
  handoverType?: HandoverType | null;
  scheduledAt?: string | null;
  deliveryAddress?: string | null;
  deliveryMapUrl?: string | null;
  deliveryNote?: string | null;
  fulfillmentStatus?: FulfillmentStatus;
}

export type ProductCategory = 'Signature' | 'Classic' | 'Box Sets' | 'Seasonal' | string;

export interface Product {
  id: string;
  sku?: string;
  name: string;
  category: ProductCategory;
  description?: string;
  price: number;
  priceFormatted: string;
  imageUrl?: string;
  isAvailable: boolean;
  stockLimit: number;
  currentStock: number;
  totalSold: number;
  revenueGenerated: number;
}

export interface CustomerFavoriteProduct {
  id: string;
  name: string;
  category?: string;
  orderCount: number;
  imageUrl?: string;
}

export interface Customer {
  id: string;
  customerIdCode?: string;
  name: string;
  avatarUrl?: string;
  email: string;
  phoneWhatsApp: string;
  address?: string | null;
  totalSpend: number;
  totalSpendFormatted: string;
  avgOrderValue?: number;
  avgOrderValueFormatted?: string;
  lastOrderDate: string;
  lastOrderAt?: string | null;
  createdAt?: string;
  notes?: string | null;
  loyaltyTier: LoyaltyTier;
  orderCount: number;
  favoriteProducts?: CustomerFavoriteProduct[];
  recentOrders?: Order[];
}


export interface CashflowPoint {
  day: string;
  date: string;
  revenue: number;
  expense: number;
  netProfit: number;
}

export interface OrderStatusDistribution {
  status: ProductionStatus;
  label: string;
  count: number;
  percentage: number;
  colorHex: string;
}

export interface TopProductSummary {
  id: string;
  name: string;
  category: string;
  soldCount: number;
  revenueFormatted: string;
  growthPercentage: number;
}

export * from './dashboard';

