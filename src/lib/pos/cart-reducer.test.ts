import test from 'node:test';
import assert from 'node:assert/strict';
import type { Product } from '@/types';
import { cartReducer, initialCartState, type CartState } from './cart-reducer.ts';

function product(id: string, isAvailable = true): Product {
  return { id, name: id, price: 10000, isAvailable } as unknown as Product;
}

const withItem = (qty = 1): CartState => ({
  ...initialCartState,
  items: [{ product: product('a'), quantity: qty }],
});

test('ADD appends a new line with quantity 1', () => {
  const s = cartReducer(initialCartState, { type: 'ADD', product: product('a') });
  assert.equal(s.items.length, 1);
  assert.equal(s.items[0].quantity, 1);
});

test('ADD on an existing product increments it', () => {
  const s = cartReducer(withItem(2), { type: 'ADD', product: product('a') });
  assert.equal(s.items.length, 1);
  assert.equal(s.items[0].quantity, 3);
});

test('ADD ignores unavailable products', () => {
  const s = cartReducer(initialCartState, { type: 'ADD', product: product('x', false) });
  assert.equal(s, initialCartState);
});

test('INCREMENT raises quantity', () => {
  assert.equal(cartReducer(withItem(1), { type: 'INCREMENT', productId: 'a' }).items[0].quantity, 2);
});

test('DECREMENT lowers quantity', () => {
  assert.equal(cartReducer(withItem(3), { type: 'DECREMENT', productId: 'a' }).items[0].quantity, 2);
});

test('DECREMENT to 0 removes the line', () => {
  assert.deepEqual(cartReducer(withItem(1), { type: 'DECREMENT', productId: 'a' }).items, []);
});

test('REMOVE drops the line', () => {
  assert.deepEqual(cartReducer(withItem(5), { type: 'REMOVE', productId: 'a' }).items, []);
});

test('CLEAR resets items, discount value, tax and notes but keeps type, pickup and customer', () => {
  const dirty: CartState = {
    ...withItem(2),
    discountType: 'FIXED',
    discountValue: 5000,
    taxRate: 11,
    notes: 'lilin',
    pickupSchedule: '15:30',
    customer: { ...initialCartState.customer, selectedCustomerId: 'c1' },
  };
  const s = cartReducer(dirty, { type: 'CLEAR' });
  assert.deepEqual(s.items, []);
  assert.equal(s.discountValue, 0);
  assert.equal(s.taxRate, 0);
  assert.equal(s.notes, '');
  assert.equal(s.discountType, 'FIXED');
  assert.equal(s.pickupSchedule, '15:30');
  assert.equal(s.customer.selectedCustomerId, 'c1');
});

test('SET_CUSTOMER selecting a registered customer turns off custom entry', () => {
  const custom = cartReducer(initialCartState, { type: 'SET_CUSTOMER', patch: { isCustom: true } });
  const s = cartReducer(custom, { type: 'SET_CUSTOMER', patch: { selectedCustomerId: 'c1' } });
  assert.equal(s.customer.selectedCustomerId, 'c1');
  assert.equal(s.customer.isCustom, false);
});

test('SET_CUSTOMER enabling custom entry clears the registered customer', () => {
  const selected = cartReducer(initialCartState, { type: 'SET_CUSTOMER', patch: { selectedCustomerId: 'c1' } });
  const s = cartReducer(selected, { type: 'SET_CUSTOMER', patch: { isCustom: true } });
  assert.equal(s.customer.selectedCustomerId, '');
  assert.equal(s.customer.isCustom, true);
});

test('SET_CUSTOMER updates custom name and phone', () => {
  const s = cartReducer(initialCartState, {
    type: 'SET_CUSTOMER',
    patch: { customName: 'Budi', customPhone: '0812' },
  });
  assert.equal(s.customer.customName, 'Budi');
  assert.equal(s.customer.customPhone, '0812');
});

test('SET_DISCOUNT sets type and value independently', () => {
  const typed = cartReducer(initialCartState, { type: 'SET_DISCOUNT', discountType: 'FIXED' });
  assert.equal(typed.discountType, 'FIXED');
  assert.equal(typed.discountValue, 0);
  const valued = cartReducer(typed, { type: 'SET_DISCOUNT', value: 10 });
  assert.equal(valued.discountType, 'FIXED');
  assert.equal(valued.discountValue, 10);
});

test('SET_TAX sets the rate', () => {
  assert.equal(cartReducer(initialCartState, { type: 'SET_TAX', rate: 11 }).taxRate, 11);
});

test('SET_NOTE sets notes', () => {
  assert.equal(cartReducer(initialCartState, { type: 'SET_NOTE', notes: 'pita' }).notes, 'pita');
});

test('SET_PICKUP sets the pickup schedule', () => {
  assert.equal(cartReducer(initialCartState, { type: 'SET_PICKUP', schedule: '16:00' }).pickupSchedule, '16:00');
});
