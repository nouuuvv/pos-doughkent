export type FulfillmentStatus = 'BARU' | 'DIPRODUKSI' | 'SIAP' | 'DIKIRIM' | 'SELESAI';
export type HandoverType = 'ANTAR' | 'AMBIL';

export const FULFILLMENT_STATUS_LABELS: Record<FulfillmentStatus, string> = {
  BARU: 'Baru',
  DIPRODUKSI: 'Diproduksi',
  SIAP: 'Siap',
  DIKIRIM: 'Dikirim',
  SELESAI: 'Selesai',
};

/**
 * Mirrors set_fulfillment_status() in Supabase Postgres.
 */
export function canTransitionFulfillmentStatus(
  from: FulfillmentStatus,
  to: FulfillmentStatus,
  handoverType: HandoverType | null | undefined
): boolean {
  if (from === to) return true;
  if (from === 'BARU') return to === 'DIPRODUKSI';
  if (from === 'DIPRODUKSI') return to === 'BARU' || to === 'SIAP';
  if (from === 'SIAP') {
    if (to === 'DIKIRIM') return handoverType === 'ANTAR';
    return to === 'DIPRODUKSI' || to === 'SELESAI';
  }
  if (from === 'DIKIRIM') return to === 'SIAP' || to === 'SELESAI';
  if (from === 'SELESAI') return to === 'SIAP' || to === 'DIKIRIM';
  return false;
}

export interface PrimaryPreorderAction {
  kind: 'transition' | 'settle';
  label: string;
  nextStatus?: FulfillmentStatus;
}

export function getPrimaryAction(
  status: FulfillmentStatus,
  handoverType: HandoverType,
  paymentStatus: string
): PrimaryPreorderAction | null {
  if (paymentStatus === 'VOID') return null;
  if (status === 'BARU') {
    return { kind: 'transition', label: 'Mulai produksi', nextStatus: 'DIPRODUKSI' };
  }
  if (status === 'DIPRODUKSI') {
    return { kind: 'transition', label: 'Tandai siap', nextStatus: 'SIAP' };
  }
  if (status === 'SIAP') {
    if (handoverType === 'ANTAR') {
      return { kind: 'transition', label: 'Berangkat antar', nextStatus: 'DIKIRIM' };
    }
    if (paymentStatus === 'UNPAID') {
      return { kind: 'settle', label: 'Terima pembayaran' };
    }
    return { kind: 'transition', label: 'Tandai selesai', nextStatus: 'SELESAI' };
  }
  if (status === 'DIKIRIM') {
    if (paymentStatus === 'UNPAID') {
      return { kind: 'settle', label: 'Terima pembayaran' };
    }
    return { kind: 'transition', label: 'Tandai selesai', nextStatus: 'SELESAI' };
  }
  if (status === 'SELESAI' && paymentStatus === 'UNPAID') {
    return { kind: 'settle', label: 'Terima pembayaran' };
  }
  return null;
}
