'use client';

import * as React from 'react';
import { Ban, BellRing, Clock, Printer } from 'lucide-react';
import { Order } from '@/types';
import { useCan, useUser } from '@/context/user-context';
import { useVoidReview } from '@/context/void-review-context';
import { Badge, PaymentStatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Money } from '@/components/ui/money';
import { formatRupiah } from '@/lib/transaction-calculations';
import {
  getVoidRequestDetailsAction,
  remindVoidRequestAction,
  withdrawVoidRequestAction,
  type VoidRequestDetail,
} from '@/app/actions/order-void';
import { VOID_REASON_LABELS } from '@/lib/validation/void-order';
import { notify } from '@/lib/notify';
import { RecordPaymentModal } from './record-payment-modal';
import { ReceiptPreviewModal } from './receipt-preview-modal';
import { VoidOrderDialog } from './void-order-dialog';
import { ShareReceipt } from '@/components/receipt/share-receipt';

export interface OrderDetailDrawerProps {
  order: Order | null;
  isOpen: boolean;
  onClose: () => void;
  onRecordPayment?: (
    orderId: string,
    paymentData: {
      paymentMethod: string;
      paymentAmount: number;
      paymentAmountFormatted: string;
      paidAt: string;
      notes?: string;
    }
  ) => void;
}

function formatDateTime(iso?: string) {
  if (!iso) return '-';
  try {
    return new Date(iso).toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function OrderDetailDrawer({
  order,
  isOpen,
  onClose,
  onRecordPayment,
}: OrderDetailDrawerProps) {
  const { currentUser } = useUser();
  const canVoidDirect = useCan('orders.void');
  const { openReview } = useVoidReview();
  const [receiptOpen, setReceiptOpen] = React.useState(false);
  const [recordOpen, setRecordOpen] = React.useState(false);
  const [voidOpen, setVoidOpen] = React.useState(false);
  const [voidReq, setVoidReq] = React.useState<VoidRequestDetail | null>(null);
  const [voidBusy, setVoidBusy] = React.useState<'withdraw' | 'remind' | null>(null);
  const [voidReload, setVoidReload] = React.useState(0);

  React.useEffect(() => {
    if (!isOpen || !order) return;
    let active = true;
    void getVoidRequestDetailsAction({ orderId: order.id }).then((res) => {
      if (active && res.success) setVoidReq(res.data ?? null);
    });
    return () => {
      active = false;
    };
  }, [isOpen, order, voidReload]);

  if (!order) return null;
  const isVoid = order.paymentStatus === 'VOID';
  const isPendingVoid = voidReq?.status === 'PENDING';
  const isRequester = Boolean(voidReq && currentUser?.user.id === voidReq.requestedBy);

  const handleWithdraw = async () => {
    if (!voidReq) return;
    setVoidBusy('withdraw');
    try {
      const res = await withdrawVoidRequestAction(voidReq.id);
      if (res.success) {
        setVoidReq(null);
        notify.success('Pengajuan pembatalan ditarik.');
      } else {
        notify.error(res.error || 'Gagal menarik pengajuan.');
      }
    } finally {
      setVoidBusy(null);
    }
  };

  const handleRemind = async () => {
    if (!voidReq) return;
    setVoidBusy('remind');
    try {
      const res = await remindVoidRequestAction(voidReq.id);
      if (res.success) {
        notify.success('Pengingat dikirim ke Owner.');
      } else {
        notify.warning(res.error || 'Pengingat sudah dikirim baru-baru ini.');
      }
    } finally {
      setVoidBusy(null);
    }
  };

  return (
    <>
      <Dialog
        open={isOpen}
        onClose={onClose}
        title={`Transaksi ${order.orderNumber}`}
        footer={
          <div className="flex w-full gap-2">
            {order.paymentStatus !== 'PAID' && onRecordPayment && (
              <Button
                variant="secondary"
                className="flex-1"
                onClick={() => setRecordOpen(true)}
              >
                Catat Pembayaran
              </Button>
            )}
            <Button
              variant="primary"
              icon={<Printer className="size-4" />}
              className="flex-1"
              onClick={() => setReceiptOpen(true)}
            >
              Cetak Struk
            </Button>
          </div>
        }
      >
        <div className="space-y-5 text-sm">
          <div className="flex items-center justify-between border-b border-line pb-4">
            <div>
              <p className="font-medium text-ink">{order.customerName || 'Pelanggan Umum'}</p>
              <p className="text-xs text-ink-muted">{formatDateTime(order.createdAt)}</p>
            </div>
            <PaymentStatusBadge status={order.paymentStatus} />
          </div>

          <div className="space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span className="text-ink-muted">Metode</span>
              <span className="font-medium text-ink">{order.paymentMethod || '-'}</span>
            </div>
            {order.pickupTime && (
              <div className="flex justify-between">
                <span className="text-ink-muted">Pengambilan</span>
                <span className="text-ink">{order.pickupTime}</span>
              </div>
            )}
            {order.cashierName && (
              <div className="flex justify-between">
                <span className="text-ink-muted">Kasir</span>
                <span className="text-ink">{order.cashierName}</span>
              </div>
            )}
          </div>

          <ul className="divide-y divide-line border-y border-line">
            {order.items.map((item) => (
              <li key={item.id} className="flex items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <p className="truncate font-medium text-ink">{item.productName}</p>
                  <p className="text-xs text-ink-muted tabular-nums">
                    {item.quantity} &times; {formatRupiah(item.unitPrice)}
                  </p>
                </div>
                <Money value={item.totalPrice} className="shrink-0 font-medium text-ink" />
              </li>
            ))}
          </ul>

          <div className="space-y-1 text-sm">
            {(order.discountAmount ?? 0) > 0 && (
              <div className="flex justify-between text-success">
                <span>Diskon</span>
                <span className="tabular-nums">-{formatRupiah(order.discountAmount ?? 0)}</span>
              </div>
            )}
            {(order.taxAmount ?? 0) > 0 && (
              <div className="flex justify-between text-ink-muted">
                <span>PPN</span>
                <span className="tabular-nums">+{formatRupiah(order.taxAmount ?? 0)}</span>
              </div>
            )}
            <div className="flex justify-between pt-2 text-base font-semibold text-ink">
              <span>Total</span>
              <Money value={order.totalAmount} />
            </div>
          </div>

          {order.notes && (
            <div className="rounded-lg border border-line bg-subtle p-3 text-xs text-ink-muted">
              <span className="font-medium text-ink">Catatan: </span>
              {order.notes}
            </div>
          )}

          <div className="border-t border-line pt-3 space-y-3">
            {isVoid ? (
              <p className="rounded-lg border border-danger/30 bg-danger-soft p-3 text-xs text-danger">
                Transaksi ini dibatalkan. Struk tidak dapat dibagikan via WhatsApp.
              </p>
            ) : (
              <>
                <ShareReceipt
                  orderId={order.id}
                  customerId={order.customerId}
                  customerName={order.customerName}
                  customerPhone={order.customerPhone}
                  order={{
                    orderNumber: order.orderNumber,
                    createdAt: order.createdAt || new Date().toISOString(),
                    items: order.items.map((i) => ({
                      name: i.productName,
                      quantity: i.quantity,
                      unitPrice: i.unitPrice,
                      subtotal: i.totalPrice,
                    })),
                    subtotal: order.subtotal ?? order.totalAmount,
                    discountAmount: order.discountAmount ?? 0,
                    taxAmount: order.taxAmount ?? 0,
                    total: order.totalAmount,
                    paymentMethodLabel: order.paymentMethod || 'Tunai',
                    isCash:
                      order.paymentMethod?.toLowerCase().includes('tunai') ||
                      order.paymentMethod?.toLowerCase().includes('cash'),
                    cashReceived: order.cashReceived,
                    changeAmount: order.changeAmount,
                  }}
                />
                {isPendingVoid && voidReq ? (
                  <div className="space-y-3 rounded-xl border border-warning/25 bg-warning-soft p-4">
                    <div className="flex items-center gap-2.5">
                      <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-warning/15 text-warning">
                        <Clock className="size-4" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-ink">Menunggu persetujuan Owner</p>
                        <p className="text-xs text-ink-muted">
                          {VOID_REASON_LABELS[voidReq.reason]}
                        </p>
                      </div>
                    </div>
                    <ol className="space-y-2 pl-1 text-xs">
                      <li className="flex items-center gap-2.5 text-ink">
                        <span className="size-2.5 shrink-0 rounded-full bg-accent" />
                        <span>Diajukan oleh {voidReq.requesterName}</span>
                      </li>
                      <li className="flex items-center gap-2.5 font-medium text-ink">
                        <span className="size-2.5 shrink-0 rounded-full bg-warning ring-4 ring-warning/25 motion-safe:animate-pulse" />
                        <span>Menunggu persetujuan</span>
                      </li>
                      <li className="flex items-center gap-2.5 text-ink-muted">
                        <span className="size-2.5 shrink-0 rounded-full border border-ink-muted" />
                        <span>Hasil</span>
                      </li>
                    </ol>
                    <div className="flex flex-wrap gap-2">
                      {canVoidDirect && !isRequester ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="primary"
                          onClick={() => openReview(voidReq.id)}
                        >
                          Tinjau permintaan
                        </Button>
                      ) : isRequester ? (
                        <>
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            icon={<BellRing className="size-3.5" />}
                            isLoading={voidBusy === 'remind'}
                            disabled={voidBusy !== null}
                            onClick={() => void handleRemind()}
                          >
                            Ingatkan Owner
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            isLoading={voidBusy === 'withdraw'}
                            disabled={voidBusy !== null}
                            onClick={() => void handleWithdraw()}
                            className="text-danger hover:bg-danger-soft hover:text-danger"
                          >
                            Tarik pengajuan
                          </Button>
                        </>
                      ) : null}
                    </div>
                  </div>
                ) : (
                  <>
                    {voidReq?.status === 'REJECTED' && (
                      <div className="rounded-lg border border-line bg-subtle p-3 text-xs text-ink-muted">
                        <p className="font-medium text-ink">Pengajuan pembatalan sebelumnya ditolak.</p>
                        {voidReq.note && <p className="mt-0.5">Catatan: {voidReq.note}</p>}
                      </div>
                    )}
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      icon={<Ban className="size-4" />}
                      onClick={() => setVoidOpen(true)}
                      className="text-danger hover:bg-danger-soft hover:text-danger"
                    >
                      {canVoidDirect
                        ? 'Batalkan transaksi'
                        : voidReq?.status === 'REJECTED'
                          ? 'Ajukan lagi'
                          : 'Ajukan pembatalan'}
                    </Button>
                  </>
                )}
              </>
            )}
          </div>
        </div>
      </Dialog>

      <VoidOrderDialog
        open={voidOpen}
        onClose={() => setVoidOpen(false)}
        orderId={order.id}
        orderNumber={order.orderNumber}
        canVoidDirect={canVoidDirect}
        onCompleted={() => {
          if (canVoidDirect) {
            onClose();
          } else {
            setVoidReload((n) => n + 1);
          }
        }}
      />

      <ReceiptPreviewModal
        order={order}
        isOpen={receiptOpen}
        onClose={() => setReceiptOpen(false)}
      />

      {onRecordPayment && (
        <RecordPaymentModal
          isOpen={recordOpen}
          orderId={order.id}
          orderNumber={order.orderNumber}
          totalAmount={order.totalAmount}
          onClose={() => setRecordOpen(false)}
          onSuccess={(paymentData) => onRecordPayment(order.id, paymentData)}
        />
      )}
    </>
  );
}
