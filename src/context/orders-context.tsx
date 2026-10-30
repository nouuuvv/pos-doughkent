'use client';

import * as React from 'react';
import { Order, ProductionStatus } from '@/types';
import { mockAllOrders } from '@/lib/mock-data';
import { isValidStatusTransition } from '@/lib/order-status';

export interface RecordPaymentPayload {
  paymentMethod: string;
  paymentMethodDescription?: string;
  paymentAmount: number;
  paymentAmountFormatted: string;
  cashReceived?: number;
  cashReceivedFormatted?: string;
  changeAmount?: number;
  changeAmountFormatted?: string;
  paidAt: string;
  notes?: string;
}

export interface OrdersContextType {
  orders: Order[];
  activeOrders: Order[];
  completedOrders: Order[];
  statusCounts: {
    ALL: number;
    PENDING: number;
    IN_PRODUCTION: number;
    READY: number;
    COMPLETED: number;
  };
  todayTransactionsCount: number;
  todayRevenue: number;
  todayRevenueFormatted: string;
  unpaidTransactionsCount: number;
  paidTransactionsCount: number;
  paymentCounts: {
    ALL: number;
    PAID: number;
    UNPAID: number;
  };
  createOrder: (newOrder: Order) => void;
  updateOrderStatus: (orderId: string, newStatus: ProductionStatus) => boolean;
  recordPayment: (orderId: string, payload: RecordPaymentPayload) => void;
  getOrderById: (orderId: string) => Order | undefined;
  resetToMockData: () => void;
}

const OrdersContext = React.createContext<OrdersContextType | undefined>(undefined);

const STORAGE_KEY = 'puri_donuts_orders_data_v1';

function ensureUniqueOrderIds(items: Order[]): Order[] {
  const seen = new Set<string>();
  const result: Order[] = [];
  for (const item of items) {
    if (!item || !item.id) continue;
    if (!seen.has(item.id)) {
      seen.add(item.id);
      result.push(item);
    } else {
      // Collision detected (e.g. ord-2101 was saved multiple times previously)
      const uniqueId = `${item.id}-${Math.floor(1000 + Math.random() * 9000)}`;
      seen.add(uniqueId);
      result.push({ ...item, id: uniqueId });
    }
  }
  return result;
}

export function OrdersProvider({ children }: { children: React.ReactNode }) {
  const [orders, setOrders] = React.useState<Order[]>(() => ensureUniqueOrderIds(mockAllOrders));
  const [isHydrated, setIsHydrated] = React.useState(false);

  // Hydrate from localStorage on client mount if available
  React.useEffect(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setOrders(ensureUniqueOrderIds(parsed));
        }
      }
    } catch (e) {
      console.warn('Could not load orders from localStorage, using in-memory mock data:', e);
    } finally {
      setIsHydrated(true);
    }
  }, []);

  // Sync to localStorage whenever orders change
  React.useEffect(() => {
    if (!isHydrated) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(orders));
    } catch (e) {
      console.warn('Could not save orders to localStorage:', e);
    }
  }, [orders, isHydrated]);

  const activeOrders = React.useMemo(() => {
    return orders.filter((o) => o.productionStatus !== 'COMPLETED');
  }, [orders]);

  const completedOrders = React.useMemo(() => {
    return orders.filter((o) => o.productionStatus === 'COMPLETED');
  }, [orders]);

  const statusCounts = React.useMemo(() => {
    return {
      ALL: orders.length,
      PENDING: orders.filter((o) => o.productionStatus === 'PENDING').length,
      IN_PRODUCTION: orders.filter((o) => o.productionStatus === 'IN_PRODUCTION').length,
      READY: orders.filter((o) => o.productionStatus === 'READY').length,
      COMPLETED: orders.filter((o) => o.productionStatus === 'COMPLETED').length,
    };
  }, [orders]);

  // Transaction-centric metrics
  const todayTransactionsCount = orders.length;

  const todayRevenue = React.useMemo(() => {
    return orders
      .filter((o) => o.paymentStatus === 'PAID')
      .reduce((sum, o) => sum + (o.paymentAmount || o.totalAmount), 0);
  }, [orders]);

  const todayRevenueFormatted = React.useMemo(() => {
    return `Rp ${todayRevenue.toLocaleString('id-ID')}`;
  }, [todayRevenue]);

  const unpaidTransactionsCount = React.useMemo(() => {
    return orders.filter((o) => o.paymentStatus !== 'PAID').length;
  }, [orders]);

  const paidTransactionsCount = React.useMemo(() => {
    return orders.filter((o) => o.paymentStatus === 'PAID').length;
  }, [orders]);

  const paymentCounts = React.useMemo(() => {
    return {
      ALL: orders.length,
      PAID: paidTransactionsCount,
      UNPAID: unpaidTransactionsCount,
    };
  }, [orders.length, paidTransactionsCount, unpaidTransactionsCount]);

  const createOrder = React.useCallback((newOrder: Order) => {
    setOrders((prev) => {
      const safeId = prev.some((o) => o.id === newOrder.id)
        ? `${newOrder.id}-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`
        : newOrder.id;
      const finalizedOrder = safeId === newOrder.id ? newOrder : { ...newOrder, id: safeId };
      return [finalizedOrder, ...prev];
    });
  }, []);

  const updateOrderStatus = React.useCallback(
    (orderId: string, newStatus: ProductionStatus): boolean => {
      let success = false;
      setOrders((prev) => {
        const target = prev.find((o) => o.id === orderId);
        if (!target) return prev;
        if (target.productionStatus && !isValidStatusTransition(target.productionStatus, newStatus)) {
          console.warn(
            `[Invalid Transition Blocked] Cannot transition ${target.productionStatus} -> ${newStatus}`
          );
          return prev;
        }
        success = true;
        return prev.map((ord) =>
          ord.id === orderId ? { ...ord, productionStatus: newStatus } : ord
        );
      });
      return success;
    },
    []
  );

  const recordPayment = React.useCallback(
    (orderId: string, payload: RecordPaymentPayload) => {
      setOrders((prev) =>
        prev.map((ord) =>
          ord.id === orderId
            ? {
                ...ord,
                paymentStatus: 'PAID',
                paymentMethod: payload.paymentMethod,
                paymentMethodDescription: payload.paymentMethodDescription,
                paymentAmount: payload.paymentAmount,
                paymentAmountFormatted: payload.paymentAmountFormatted,
                cashReceived: payload.cashReceived,
                cashReceivedFormatted: payload.cashReceivedFormatted,
                changeAmount: payload.changeAmount,
                changeAmountFormatted: payload.changeAmountFormatted,
                paidAt: payload.paidAt,
                notes: payload.notes
                  ? ord.notes
                    ? `${ord.notes} | ${payload.notes}`
                    : payload.notes
                  : ord.notes,
              }
            : ord
        )
      );
    },
    []
  );

  const getOrderById = React.useCallback(
    (orderId: string) => {
      return orders.find((o) => o.id === orderId);
    },
    [orders]
  );

  const resetToMockData = React.useCallback(() => {
    setOrders(mockAllOrders);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore
    }
  }, []);

  return (
    <OrdersContext.Provider
      value={{
        orders,
        activeOrders,
        completedOrders,
        statusCounts,
        todayTransactionsCount,
        todayRevenue,
        todayRevenueFormatted,
        unpaidTransactionsCount,
        paidTransactionsCount,
        paymentCounts,
        createOrder,
        updateOrderStatus,
        recordPayment,
        getOrderById,
        resetToMockData,
      }}
    >
      {children}
    </OrdersContext.Provider>
  );
}


export function useOrders() {
  const context = React.useContext(OrdersContext);
  if (!context) {
    throw new Error('useOrders must be used within an OrdersProvider');
  }
  return context;
}
