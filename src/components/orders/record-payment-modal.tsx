'use client';

import * as React from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Money } from '@/components/ui/money';
import { Select } from '@/components/ui/select';
import { formatRupiah, parseRupiahInput } from '@/lib/transaction-calculations';

export interface RecordPaymentModalProps {
  isOpen: boolean;
  orderId: string;
  orderNumber: string;
  totalAmount: number;
  onClose: () => void;
  onSuccess: (paymentData: {
    paymentMethod: string;
    paymentAmount: number;
    paymentAmountFormatted: string;
    paidAt: string;
    notes?: string;
  }) => void;
}

export function RecordPaymentModal({
  isOpen,
  orderNumber,
  totalAmount,
  onClose,
  onSuccess,
}: RecordPaymentModalProps) {
  const [method, setMethod] = React.useState('Tunai');
  const [rawAmount, setRawAmount] = React.useState(String(totalAmount));
  const [notes, setNotes] = React.useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseRupiahInput(rawAmount) || totalAmount;
    onSuccess({
      paymentMethod: method,
      paymentAmount: amount,
      paymentAmountFormatted: formatRupiah(amount),
      paidAt: new Date().toISOString(),
      notes: notes.trim() || undefined,
    });
    onClose();
  };

  return (
    <Dialog
      open={isOpen}
      onClose={onClose}
      title={`Catat Pembayaran ${orderNumber}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Batal
          </Button>
          <Button type="submit" form="record-payment-form" variant="primary">
            Simpan Pembayaran
          </Button>
        </>
      }
    >
      <form id="record-payment-form" onSubmit={handleSubmit} className="space-y-4">
        <div className="flex items-baseline justify-between rounded-lg border border-line bg-subtle p-3">
          <span className="text-xs text-ink-muted">Total tagihan</span>
          <Money value={totalAmount} className="text-base font-semibold text-ink" />
        </div>

        <Select label="Metode Pembayaran" value={method} onChange={(e) => setMethod(e.target.value)}>
          <option value="Tunai">Tunai</option>
          <option value="QRIS">QRIS</option>
          <option value="Transfer Bank">Transfer Bank</option>
          <option value="Lainnya">Lainnya</option>
        </Select>

        <Input
          label="Jumlah Dibayar (Rp)"
          type="text"
          inputMode="numeric"
          value={rawAmount}
          onChange={(e) => setRawAmount(e.target.value)}
        />

        <Input
          label="Catatan (Opsional)"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </form>
    </Dialog>
  );
}
