import { renderTemplate } from '../whatsapp/template.ts';

export const RECEIPT_SHARE_TOKEN_REGEX = /^[A-Za-z0-9_-]{22}$/;

export function isValidReceiptShareToken(token: string): boolean {
  return RECEIPT_SHARE_TOKEN_REGEX.test(token);
}

export function normalizeWaPhone(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, '');
  if (!digits) return null;
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('62')) return digits;
  if (digits.startsWith('8')) return `62${digits}`;
  return digits;
}

export interface ReceiptTextOrderItem {
  name: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
}

export interface ReceiptTextOrder {
  orderNumber: string;
  createdAt: string;
  items: ReceiptTextOrderItem[];
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  taxRate?: number;
  total: number;
  paymentMethodLabel: string;
  isCash?: boolean;
  isVoid?: boolean;
  isUnpaidPreorder?: boolean;
  scheduledAt?: string | null;
  handoverType?: 'ANTAR' | 'AMBIL' | null;
  cashReceived?: number | null;
  changeAmount?: number | null;
}

export interface ReceiptTextStore {
  storeName: string;
  address?: string | null;
  phone?: string | null;
  timezone?: string | null;
  footerMessage?: string | null;
  showAddress?: boolean;
  showPhone?: boolean;
  showCustomerName?: boolean;
}

export interface BuildReceiptTextInput {
  order: ReceiptTextOrder;
  store: ReceiptTextStore;
  receiptUrl?: string | null;
  customerFirstName?: string | null;
  greetingTemplate?: string | null;
}

const COLS = 32;
const DIVIDER = '-'.repeat(COLS);

function fmtRp(amount: number): string {
  const rounded = Math.round(amount);
  const formatted = Math.abs(rounded)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return rounded < 0 ? `-Rp ${formatted}` : `Rp ${formatted}`;
}

function fmtNum(amount: number): string {
  return Math.round(amount)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function truncate(text: string, maxLen: number): string {
  const clean = text.trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 3)}...`;
}

function padRow(left: string, right: string): string {
  const space = COLS - left.length - right.length;
  if (space >= 1) return `${left}${' '.repeat(space)}${right}`;
  const maxLeft = Math.max(1, COLS - right.length - 1);
  return `${truncate(left, maxLeft)} ${right}`;
}

const ID_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

export function formatReceiptDateTime(iso: string, timezone = 'Asia/Jakarta'): string {
  try {
    const d = new Date(iso);
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: timezone || 'Asia/Jakarta',
      day: 'numeric',
      month: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(d);
    const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
    const day = Number(get('day'));
    const monthIdx = Math.max(0, Math.min(11, Number(get('month')) - 1));
    const year = get('year');
    const hour = get('hour');
    const minute = get('minute');
    const tzLabel = timezone === 'Asia/Makassar' ? 'WITA' : timezone === 'Asia/Jayapura' ? 'WIT' : 'WIB';
    return `${day} ${ID_MONTHS[monthIdx]} ${year}, ${hour}.${minute} ${tzLabel}`;
  } catch {
    return iso;
  }
}

export function buildReceiptText({
  order,
  store,
  receiptUrl,
  customerFirstName,
  greetingTemplate,
}: BuildReceiptTextInput): string {
  const lines: string[] = [];

  if (order.isVoid) {
    lines.push('*DIBATALKAN*');
  } else if (order.isUnpaidPreorder) {
    lines.push('*NOTA PESANAN*');
  }
  lines.push(`*${store.storeName.trim()}*`);

  const firstName = customerFirstName?.trim();
  if (firstName && store.showCustomerName !== false) {
    const tpl = greetingTemplate?.trim() || 'Terima kasih, Kak {nama}!';
    lines.push(
      renderTemplate(tpl, { nama: firstName, toko: store.storeName }, 'receipt_greeting')
    );
  }

  lines.push('');
  lines.push(`No. Transaksi: ${order.orderNumber}`);
  lines.push(formatReceiptDateTime(order.createdAt, store.timezone || 'Asia/Jakarta'));
  if (order.isUnpaidPreorder && order.scheduledAt) {
    const handoverLabel = order.handoverType === 'ANTAR' ? 'Diantar' : 'Diambil';
    lines.push(
      `Jadwal: ${formatReceiptDateTime(order.scheduledAt, store.timezone || 'Asia/Jakarta')} (${handoverLabel})`
    );
  }
  lines.push('');

  // Monospace block (<= 32 columns per line)
  const mono: string[] = [];
  for (const item of order.items) {
    mono.push(truncate(item.name, COLS));
    const left = `${item.quantity} x ${fmtNum(item.unitPrice)}`;
    const right = fmtNum(item.subtotal);
    mono.push(padRow(left, right));
  }
  mono.push(DIVIDER);
  mono.push(padRow('Subtotal', fmtNum(order.subtotal)));
  if (order.discountAmount > 0) {
    mono.push(padRow('Diskon', `-${fmtNum(order.discountAmount)}`));
  }
  if (order.taxAmount > 0) {
    const rateLabel = order.taxRate ? `PPN (${order.taxRate}%)` : 'PPN';
    mono.push(padRow(rateLabel, fmtNum(order.taxAmount)));
  }

  lines.push('```');
  lines.push(...mono);
  lines.push('```');
  lines.push('');

  lines.push(`*Total: ${fmtRp(order.total)}*`);
  if (order.isUnpaidPreorder) {
    const payWhen = order.handoverType === 'ANTAR' ? 'diantar' : 'diambil';
    lines.push(`Belum dibayar - bayar saat ${payWhen}`);
  } else {
    lines.push(`Dibayar: ${order.paymentMethodLabel}`);
    if (order.isCash && typeof order.cashReceived === 'number') {
      lines.push(`Tunai: ${fmtRp(order.cashReceived)}`);
      lines.push(`Kembalian: ${fmtRp(order.changeAmount ?? 0)}`);
    }
  }

  if (receiptUrl) {
    lines.push('');
    lines.push('Struk lengkap:');
    lines.push(receiptUrl);
  }

  const footerLines: string[] = [];
  if (store.footerMessage?.trim()) {
    const rawFooter = store.footerMessage
      .trim()
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .slice(0, 2);
    footerLines.push(...rawFooter);
  }
  if (store.showAddress !== false && store.address?.trim()) {
    footerLines.push(store.address.trim());
  }
  if (store.showPhone !== false && store.phone?.trim()) {
    footerLines.push(store.phone.trim());
  }

  if (footerLines.length > 0) {
    lines.push('');
    lines.push(...footerLines);
  }

  return lines.join('\n');
}
