import type { Product } from '@/types';
import type { DiscountType } from '@/lib/transaction-calculations';

export interface CartItem {
  product: Product;
  quantity: number;
}

/** Empty `selectedCustomerId` means walk-in ("Pelanggan Umum"). */
export interface CustomerSelection {
  selectedCustomerId: string;
  isCustom: boolean;
  customName: string;
  customPhone: string;
}

export interface CartState {
  items: CartItem[];
  customer: CustomerSelection;
  discountType: DiscountType;
  discountValue: number;
  taxRate: number;
  notes: string;
  pickupSchedule: string;
}

export type CartAction =
  | { type: 'ADD'; product: Product }
  | { type: 'INCREMENT'; productId: string }
  | { type: 'DECREMENT'; productId: string }
  | { type: 'REMOVE'; productId: string }
  | { type: 'CLEAR' }
  | { type: 'SET_CUSTOMER'; patch: Partial<CustomerSelection> }
  | { type: 'SET_DISCOUNT'; discountType?: DiscountType; value?: number }
  | { type: 'SET_TAX'; rate: number }
  | { type: 'SET_NOTE'; notes: string }
  | { type: 'SET_PICKUP'; schedule: string };

export const initialCartState: CartState = {
  items: [],
  customer: { selectedCustomerId: '', isCustom: false, customName: '', customPhone: '' },
  discountType: 'PERCENT',
  discountValue: 0,
  taxRate: 0,
  notes: '',
  pickupSchedule: 'Langsung di Tempat',
};

function changeQuantity(items: CartItem[], productId: string, delta: number): CartItem[] {
  return items
    .map((item) => {
      if (item.product.id !== productId) return item;
      const quantity = item.quantity + delta;
      return quantity > 0 ? { ...item, quantity } : null;
    })
    .filter((item): item is CartItem => item !== null);
}

export function cartReducer(state: CartState, action: CartAction): CartState {
  switch (action.type) {
    case 'ADD': {
      if (!action.product.isAvailable) return state;
      const exists = state.items.some((item) => item.product.id === action.product.id);
      const items = exists
        ? changeQuantity(state.items, action.product.id, 1)
        : [...state.items, { product: action.product, quantity: 1 }];
      return { ...state, items };
    }
    case 'INCREMENT':
      return { ...state, items: changeQuantity(state.items, action.productId, 1) };
    case 'DECREMENT':
      return { ...state, items: changeQuantity(state.items, action.productId, -1) };
    case 'REMOVE':
      return { ...state, items: state.items.filter((item) => item.product.id !== action.productId) };
    case 'CLEAR':
      // Discount type, pickup schedule and customer survive a clear (matches the original POS).
      return { ...state, items: [], discountValue: 0, taxRate: 0, notes: '' };
    case 'SET_CUSTOMER': {
      const customer = { ...state.customer, ...action.patch };
      // A registered customer and a custom walk-in name are mutually exclusive.
      if (action.patch.selectedCustomerId) customer.isCustom = false;
      if (action.patch.isCustom) customer.selectedCustomerId = '';
      return { ...state, customer };
    }
    case 'SET_DISCOUNT':
      return {
        ...state,
        discountType: action.discountType ?? state.discountType,
        discountValue: action.value ?? state.discountValue,
      };
    case 'SET_TAX':
      return { ...state, taxRate: action.rate };
    case 'SET_NOTE':
      return { ...state, notes: action.notes };
    case 'SET_PICKUP':
      return { ...state, pickupSchedule: action.schedule };
  }
}
