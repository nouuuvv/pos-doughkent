'use client';

import * as React from 'react';
import type { Customer, Product } from '@/types';
import { useStoreSettings } from '@/context/store-settings-context';
import type { DiscountType, CalculationResult } from '@/lib/transaction-calculations';
import { calculateOrderTotals } from '@/lib/transaction-calculations';
import { cartReducer, initialCartState, type CartAction, type CartState } from '@/lib/pos/cart-reducer';

const DRAFT_KEY = 'pos-cart-draft';

function loadDraft(): CartState {
  if (typeof window === 'undefined') return initialCartState;
  try {
    const raw = window.sessionStorage.getItem(DRAFT_KEY);
    if (!raw) return initialCartState;
    const parsed = JSON.parse(raw) as Partial<CartState>;
    if (!parsed || !Array.isArray(parsed.items)) return initialCartState;
    const validItems = parsed.items.filter(
      (it) =>
        it &&
        it.product &&
        typeof it.product.id === 'string' &&
        typeof it.product.price === 'number' &&
        typeof it.quantity === 'number' &&
        it.quantity > 0
    );
    return {
      items: validItems,
      customer: {
        selectedCustomerId:
          typeof parsed.customer?.selectedCustomerId === 'string'
            ? parsed.customer.selectedCustomerId
            : '',
        isCustom: Boolean(parsed.customer?.isCustom),
        customName: typeof parsed.customer?.customName === 'string' ? parsed.customer.customName : '',
        customPhone:
          typeof parsed.customer?.customPhone === 'string' ? parsed.customer.customPhone : '',
      },
      discountType: parsed.discountType === 'FIXED' ? 'FIXED' : 'PERCENT',
      discountValue: typeof parsed.discountValue === 'number' ? parsed.discountValue : 0,
      taxRate: 0,
      notes: typeof parsed.notes === 'string' ? parsed.notes : '',
      pickupSchedule:
        typeof parsed.pickupSchedule === 'string'
          ? parsed.pickupSchedule
          : initialCartState.pickupSchedule,
    };
  } catch {
    return initialCartState;
  }
}

function clearDraftStorage() {
  try {
    window.sessionStorage.removeItem(DRAFT_KEY);
  } catch {
    // Ignore storage errors (private browsing / quota).
  }
}

interface PosCartContextValue {
  state: CartState;
  customers: Customer[];
  totals: CalculationResult;
  itemCount: number;
  customerDisplayName: string;
  add: (product: Product) => void;
  increment: (productId: string) => void;
  decrement: (productId: string) => void;
  setQuantity: (productId: string, quantity: number) => void;
  remove: (productId: string) => void;
  clear: () => void;
  selectCustomer: (id: string) => void;
  toggleCustomCustomer: (isCustom: boolean) => void;
  setCustomName: (name: string) => void;
  setCustomPhone: (phone: string) => void;
  setDiscountType: (type: DiscountType) => void;
  setDiscountValue: (value: number) => void;
  setTaxRate: (rate: number) => void;
  setNotes: (notes: string) => void;
  setPickupSchedule: (schedule: string) => void;
  resetAfterCheckout: (wasCustomCustomer: boolean) => void;
  editListenerRef: React.MutableRefObject<(() => void) | null>;
}

const PosCartContext = React.createContext<PosCartContextValue | null>(null);

export function PosCartProvider({ customers, children }: { customers: Customer[]; children: React.ReactNode }) {
  const [state, dispatch] = React.useReducer(cartReducer, undefined, loadDraft);
  const editListenerRef = React.useRef<(() => void) | null>(null);
  const itemsRef = React.useRef(state.items);

  React.useEffect(() => {
    itemsRef.current = state.items;
    try {
      if (state.items.length === 0 && !state.notes && state.discountValue === 0 && state.taxRate === 0) {
        window.sessionStorage.removeItem(DRAFT_KEY);
      } else {
        window.sessionStorage.setItem(DRAFT_KEY, JSON.stringify(state));
      }
    } catch {
      // Ignore storage errors.
    }
  }, [state]);

  const edit = React.useCallback((action: CartAction) => {
    if (!(action.type === 'ADD' && !action.product.isAvailable)) editListenerRef.current?.();
    dispatch(action);
  }, []);

  const settings = useStoreSettings();
  const effectiveTaxRate = settings?.tax_enabled ? settings.default_tax_rate : 0;

  const totals = React.useMemo(
    () =>
      calculateOrderTotals({
        items: state.items.map((item) => ({ unitPrice: item.product.price, quantity: item.quantity })),
        discountType: state.discountType,
        discountValue: state.discountValue,
        taxRate: effectiveTaxRate,
      }),
    [state.items, state.discountType, state.discountValue, effectiveTaxRate]
  );

  const { selectedCustomerId, isCustom, customName } = state.customer;
  const customerDisplayName = React.useMemo(() => {
    if (selectedCustomerId) {
      const reg = customers.find((c) => c.id === selectedCustomerId);
      if (reg) return reg.name;
    }
    if (isCustom && customName.trim()) return customName.trim();
    return 'Pelanggan Umum';
  }, [selectedCustomerId, isCustom, customName, customers]);

  const actions = React.useMemo(
    () => ({
      add: (product: Product) => edit({ type: 'ADD', product }),
      increment: (productId: string) => edit({ type: 'INCREMENT', productId }),
      decrement: (productId: string) => edit({ type: 'DECREMENT', productId }),
      setQuantity: (productId: string, quantity: number) => {
        const current = itemsRef.current.find((it) => it.product.id === productId)?.quantity ?? 0;
        if (quantity <= 0) {
          edit({ type: 'REMOVE', productId });
          return;
        }
        const diff = quantity - current;
        if (diff === 0) return;
        editListenerRef.current?.();
        const type = diff > 0 ? 'INCREMENT' : 'DECREMENT';
        for (let i = 0; i < Math.abs(diff); i += 1) {
          dispatch({ type, productId });
        }
      },
      remove: (productId: string) => edit({ type: 'REMOVE', productId }),
      clear: () => {
        clearDraftStorage();
        edit({ type: 'CLEAR' });
      },
      selectCustomer: (id: string) => edit({ type: 'SET_CUSTOMER', patch: { selectedCustomerId: id } }),
      toggleCustomCustomer: (value: boolean) => edit({ type: 'SET_CUSTOMER', patch: { isCustom: value } }),
      setCustomName: (name: string) => edit({ type: 'SET_CUSTOMER', patch: { customName: name } }),
      setCustomPhone: (phone: string) => edit({ type: 'SET_CUSTOMER', patch: { customPhone: phone } }),
      setDiscountType: (type: DiscountType) => edit({ type: 'SET_DISCOUNT', discountType: type }),
      setDiscountValue: (value: number) => edit({ type: 'SET_DISCOUNT', value }),
      setTaxRate: (rate: number) => edit({ type: 'SET_TAX', rate }),
      setNotes: (notes: string) => edit({ type: 'SET_NOTE', notes }),
      setPickupSchedule: (schedule: string) => edit({ type: 'SET_PICKUP', schedule }),
      resetAfterCheckout: (wasCustomCustomer: boolean) => {
        clearDraftStorage();
        dispatch({ type: 'CLEAR' });
        dispatch({
          type: 'SET_CUSTOMER',
          patch: wasCustomCustomer
            ? { selectedCustomerId: '', isCustom: false, customName: '', customPhone: '' }
            : { selectedCustomerId: '' },
        });
      },
    }),
    [edit]
  );

  const itemCount = state.items.reduce((acc, it) => acc + it.quantity, 0);

  const value: PosCartContextValue = {
    state,
    customers,
    totals,
    itemCount,
    customerDisplayName,
    editListenerRef,
    ...actions,
  };

  return <PosCartContext.Provider value={value}>{children}</PosCartContext.Provider>;
}

export function usePosCart(): PosCartContextValue {
  const ctx = React.useContext(PosCartContext);
  if (!ctx) throw new Error('usePosCart must be used inside <PosCartProvider>');
  return ctx;
}
