'use client';

import * as React from 'react';
import { Printer } from 'lucide-react';
import type { Order } from '@/types';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { useStoreSettings } from '@/context/store-settings-context';
import { Receipt } from '@/components/receipt/receipt';
import { usePrintReceipt } from '@/components/receipt/print-receipt';

export interface ReceiptPreviewModalProps {
  order: Order | null;
  isOpen: boolean;
  onClose: () => void;
  onNewTransaction?: () => void;
}

export function ReceiptPreviewModal({
  order,
  isOpen,
  onClose,
  onNewTransaction,
}: ReceiptPreviewModalProps) {
  const store = useStoreSettings();
  const { printReceipt } = usePrintReceipt();

  if (!order) return null;

  return (
    <Dialog
      open={isOpen}
      onClose={onClose}
      title="Struk Transaksi"
      size="sm"
      footer={
        <div className="flex w-full gap-2">
          <Button
            variant="secondary"
            size="lg"
            icon={<Printer className="size-4" />}
            onClick={() => printReceipt(order)}
            className="h-12 flex-1 touch-manipulation"
          >
            Cetak Struk
          </Button>
          <Button
            variant="primary"
            size="lg"
            onClick={onNewTransaction ?? onClose}
            className="h-12 flex-1 touch-manipulation"
          >
            {onNewTransaction ? 'Transaksi Baru' : 'Tutup'}
          </Button>
        </div>
      }
    >
      <div className="flex justify-center rounded-lg border border-line bg-subtle p-3">
        <Receipt order={order} store={store} />
      </div>
    </Dialog>
  );
}
