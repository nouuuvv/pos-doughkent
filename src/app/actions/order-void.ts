'use server';

import { headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { getCurrentUser } from '@/lib/auth/server-user';
import { createClient } from '@/lib/supabase/server';
import { getAdminClient } from '@/lib/supabase/admin';
import { mapDbError } from '@/lib/db-errors';
import {
  VOID_REASON_LABELS,
  voidOrderSchema,
  type VoidReason,
} from '@/lib/validation/void-order';
import { notifyRecipients, resolveNotifications } from '@/lib/notifications/notify-server';
import { formatPersonName } from '@/lib/format/person-name';

async function verifyCallerPinIfSet(userId: string, username: string | null, pin?: string): Promise<string | null> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const adminAny = getAdminClient() as any;
  const { data: cred } = await adminAny
    .from('pin_credentials')
    .select('user_id')
    .eq('user_id', userId)
    .maybeSingle();

  if (!cred || !username) return null; // User has no PIN configured
  if (!pin || !/^\d{6}$/.test(pin)) {
    return 'Masukkan PIN 6 angka Anda untuk konfirmasi.';
  }

  const h = await headers();
  const ip = h.get('x-forwarded-for')?.split(',')[0].trim() || h.get('x-real-ip') || 'unknown';
  const { data: res } = await adminAny.rpc('verify_pin', {
    p_username: username,
    p_pin: pin,
    p_ip: ip,
  });

  if (!res || res.status !== 'ok') {
    if (res?.status === 'locked') return 'PIN terkunci karena terlalu banyak percobaan salah.';
    return `PIN salah.${typeof res?.attempts_left === 'number' ? ` Sisa percobaan: ${res.attempts_left}` : ''}`;
  }
  return null;
}

export async function voidOrderAction(input: {
  orderId: string;
  reason: VoidReason;
  note?: string;
  pin?: string;
}): Promise<{ success: boolean; error?: string }> {
  const session = await getCurrentUser();
  if (!session) return { success: false, error: 'Sesi tidak valid.' };

  const parsed = voidOrderSchema.safeParse({ reason: input.reason, note: input.note ?? '' });
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message || 'Alasan tidak valid.' };
  }

  const pinErr = await verifyCallerPinIfSet(
    session.user.id,
    session.profile?.username ?? null,
    input.pin
  );
  if (pinErr) return { success: false, error: pinErr };

  const supabase = await createClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: order, error } = await (supabase as any).rpc('void_order', {
    p_order_id: input.orderId,
    p_reason: parsed.data.reason,
    p_note: parsed.data.note || null,
  });

  if (error) return { success: false, error: mapDbError(error) };

  await notifyRecipients({
    type: 'order_voided',
    audience: { kind: 'pin_approvers' },
    data: {
      actorName: formatPersonName(session.profile?.full_name, session.role),
      orderId: input.orderId,
      orderNumber: order?.order_number ?? '',
      reasonLabel: VOID_REASON_LABELS[parsed.data.reason],
    },
    actorId: session.user.id,
  });

  revalidatePath('/orders');
  revalidatePath('/dashboard');
  revalidatePath('/reports');
  revalidatePath('/customers');
  return { success: true };
}

export async function requestVoidAction(input: {
  orderId: string;
  reason: VoidReason;
  note?: string;
}): Promise<{ success: boolean; alreadyPending?: boolean; requestId?: string; error?: string }> {
  const session = await getCurrentUser();
  if (!session) return { success: false, error: 'Sesi tidak valid.' };

  const parsed = voidOrderSchema.safeParse({ reason: input.reason, note: input.note ?? '' });
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message || 'Alasan tidak valid.' };
  }

  const supabase = await createClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: req, error } = await (supabase as any).rpc('request_void', {
    p_order_id: input.orderId,
    p_reason: parsed.data.reason,
    p_note: parsed.data.note || null,
  });

  if (error) return { success: false, error: mapDbError(error) };

  const alreadyPending = Boolean(req?.already_pending);
  const requestId = typeof req?.id === 'string' ? req.id : undefined;

  if (!alreadyPending && requestId) {
    const { data: order } = await supabase
      .from('orders')
      .select('order_number, total_amount')
      .eq('id', input.orderId)
      .maybeSingle();

    await notifyRecipients({
      type: 'order_void_requested',
      audience: { kind: 'pin_approvers' },
      data: {
        requestId,
        orderId: input.orderId,
        orderNumber: order?.order_number ?? '',
        totalAmount: Number(order?.total_amount ?? 0),
        requesterName: formatPersonName(session.profile?.full_name, session.role),
        reasonLabel: VOID_REASON_LABELS[parsed.data.reason],
      },
      dedupeKey: `order_void:${requestId}`,
      actorId: session.user.id,
    });
  }

  revalidatePath('/orders');
  return { success: true, alreadyPending, requestId };
}

export async function approveVoidAction(
  requestId: string,
  pin?: string
): Promise<{ success: boolean; error?: string }> {
  const session = await getCurrentUser();
  if (!session) return { success: false, error: 'Sesi tidak valid.' };

  const pinErr = await verifyCallerPinIfSet(
    session.user.id,
    session.profile?.username ?? null,
    pin
  );
  if (pinErr) return { success: false, error: pinErr };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const adminAny = getAdminClient() as any;
  const { data: reqRow } = await adminAny
    .from('order_void_requests')
    .select('requested_by')
    .eq('id', requestId)
    .maybeSingle();

  const supabase = await createClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: order, error } = await (supabase as any).rpc('approve_void', {
    p_request_id: requestId,
  });

  if (error) return { success: false, error: mapDbError(error) };

  const actorName = formatPersonName(session.profile?.full_name, session.role);
  await Promise.all([
    resolveNotifications(`order_void:${requestId}`, `Disetujui oleh ${actorName}`),
    reqRow?.requested_by
      ? notifyRecipients({
          type: 'order_void_approved',
          audience: { kind: 'user', userId: reqRow.requested_by },
          data: { orderId: order?.id ?? '', orderNumber: order?.order_number ?? '' },
          actorId: session.user.id,
        })
      : Promise.resolve(),
  ]);

  revalidatePath('/orders');
  revalidatePath('/dashboard');
  revalidatePath('/reports');
  revalidatePath('/customers');
  return { success: true };
}

export async function rejectVoidAction(
  requestId: string,
  note?: string
): Promise<{ success: boolean; error?: string }> {
  const session = await getCurrentUser();
  if (!session) return { success: false, error: 'Sesi tidak valid.' };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const adminAny = getAdminClient() as any;
  const { data: reqRow } = await adminAny
    .from('order_void_requests')
    .select('requested_by, order_id')
    .eq('id', requestId)
    .maybeSingle();

  const supabase = await createClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await (supabase as any).rpc('reject_void', {
    p_request_id: requestId,
    p_note: note ?? null,
  });

  if (error) return { success: false, error: mapDbError(error) };

  const actorName = formatPersonName(session.profile?.full_name, session.role);
  await Promise.all([
    resolveNotifications(`order_void:${requestId}`, `Ditolak oleh ${actorName}`),
    reqRow?.requested_by
      ? notifyRecipients({
          type: 'order_void_rejected',
          audience: { kind: 'user', userId: reqRow.requested_by },
          data: { orderId: reqRow.order_id ?? '' },
          actorId: session.user.id,
        })
      : Promise.resolve(),
  ]);

  revalidatePath('/orders');
  return { success: true };
}

export interface VoidRequestDetail {
  id: string;
  orderId: string;
  orderNumber: string;
  orderCreatedAt: string;
  customerName: string;
  cashierName: string;
  paymentMethod: string;
  paymentStatus: string;
  totalAmount: number;
  items: Array<{ name: string; quantity: number; subtotal: number }>;
  requestedBy: string;
  requesterName: string;
  reason: VoidReason;
  note: string | null;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  resolvedByName: string | null;
  resolvedAt: string | null;
  createdAt: string;
}

export async function getVoidRequestDetailsAction(
  input: string | { requestId?: string | null; orderId?: string | null }
): Promise<{
  success: boolean;
  data?: VoidRequestDetail | null;
  errorCode?: 'no_access' | 'error';
  error?: string;
}> {
  const session = await getCurrentUser();
  if (!session) return { success: false, errorCode: 'no_access', error: 'Sesi tidak valid.' };

  const requestId = typeof input === 'string' ? input : input.requestId ?? null;
  const orderId = typeof input === 'string' ? null : input.orderId ?? null;

  const supabase = await createClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabase as any).rpc('get_void_request_detail', {
    p_request_id: requestId,
    p_order_id: orderId,
  });

  if (error) {
    const msg = String(error.message || '');
    if (msg.includes('NO_ACCESS')) {
      return {
        success: false,
        errorCode: 'no_access',
        error: 'Anda tidak punya akses ke permintaan ini.',
      };
    }
    return { success: false, errorCode: 'error', error: mapDbError(error) };
  }

  if (!data) return { success: true, data: null };

  const r = data.request;
  const o = data.order;
  const res = data.resolution;
  return {
    success: true,
    data: {
      id: r.id,
      orderId: o.id,
      orderNumber: o.order_number,
      orderCreatedAt: o.created_at,
      customerName: o.customer_name || 'Tamu',
      cashierName: o.cashier_name || 'Kasir',
      paymentMethod: o.payment_method || 'Tunai',
      paymentStatus: o.payment_status,
      totalAmount: Number(o.total_amount ?? 0),
      items: Array.isArray(data.items)
        ? data.items.map((i: { name: string; quantity: number; subtotal: number }) => ({
            name: i.name,
            quantity: Number(i.quantity),
            subtotal: Number(i.subtotal),
          }))
        : [],
      requestedBy: r.requested_by,
      requesterName: r.requester_name || 'Kasir',
      reason: r.reason as VoidReason,
      note: r.note ?? null,
      status: r.status,
      resolvedByName: res?.resolved_by_name ?? null,
      resolvedAt: res?.resolved_at ?? null,
      createdAt: r.created_at,
    },
  };
}

export interface VoidRequestSummary {
  id: string;
  orderId: string;
  orderNumber: string;
  totalAmount: number;
  requestedBy: string;
  requesterName: string;
  reason: VoidReason;
  note: string | null;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  createdAt: string;
}

export async function listVoidRequestsAction(
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | null = 'PENDING'
): Promise<VoidRequestSummary[]> {
  const session = await getCurrentUser();
  if (!session) return [];
  const supabase = await createClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data } = await (supabase as any).rpc('list_void_requests', { p_status: status });
  return ((data ?? []) as Array<Record<string, unknown>>).map((row) => ({
    id: String(row.id),
    orderId: String(row.order_id),
    orderNumber: String(row.order_number),
    totalAmount: Number(row.total_amount ?? 0),
    requestedBy: String(row.requested_by),
    requesterName: String(row.requester_name || 'Kasir'),
    reason: row.reason as VoidReason,
    note: typeof row.note === 'string' ? row.note : null,
    status: row.status as 'PENDING' | 'APPROVED' | 'REJECTED',
    createdAt: String(row.created_at),
  }));
}

export async function withdrawVoidRequestAction(
  requestId: string
): Promise<{ success: boolean; error?: string }> {
  const session = await getCurrentUser();
  if (!session) return { success: false, error: 'Sesi tidak valid.' };
  const supabase = await createClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await (supabase as any).rpc('withdraw_void_request', {
    p_request_id: requestId,
  });
  if (error) return { success: false, error: mapDbError(error) };
  await resolveNotifications(`order_void:${requestId}`, 'Pengajuan ditarik');
  revalidatePath('/orders');
  return { success: true };
}

export async function remindVoidRequestAction(
  requestId: string
): Promise<{ success: boolean; retryAfterSeconds?: number; error?: string }> {
  const session = await getCurrentUser();
  if (!session) return { success: false, error: 'Sesi tidak valid.' };
  const supabase = await createClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabase as any).rpc('remind_void_request', {
    p_request_id: requestId,
  });
  if (error) return { success: false, error: mapDbError(error) };
  if (data && !data.allowed) {
    return {
      success: false,
      retryAfterSeconds: Number(data.retry_after_seconds ?? 600),
      error: `Pengingat sudah dikirim. Coba lagi dalam ${Math.ceil(Number(data.retry_after_seconds ?? 600) / 60)} menit.`,
    };
  }
  await notifyRecipients({
    type: 'order_void_requested',
    audience: { kind: 'pin_approvers' },
    data: {
      requestId,
      orderId: data?.order_id ?? '',
      orderNumber: data?.order_number ?? '',
      totalAmount: Number(data?.total_amount ?? 0),
      requesterName: `Pengingat: ${formatPersonName(session.profile?.full_name, session.role)}`,
      reasonLabel: VOID_REASON_LABELS[(data?.reason as VoidReason) || 'LAINNYA'],
    },
    dedupeKey: `order_void_remind:${requestId}:${Date.now()}`,
    actorId: session.user.id,
  });
  return { success: true };
}
