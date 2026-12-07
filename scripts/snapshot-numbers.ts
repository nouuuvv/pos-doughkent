import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { createAdminClient } from '../e2e/helpers/db-guard.ts';

interface SnapshotData {
  generated_at: string;
  per_day: Record<string, { order_count: number; revenue: number }>;
  per_payment_method: Record<string, { order_count: number; revenue: number }>;
  customers: Array<{
    id: string;
    total_orders: number;
    total_spend: number;
    last_order_at: string | null;
    tier: string | null;
  }>;
  reports_7d: { order_count: number; revenue: number };
  reports_30d: { order_count: number; revenue: number };
  finance_revenue_batch_sha256: string;
}

function stableJson(val: unknown): string {
  return JSON.stringify(val, null, 2);
}

async function captureSnapshot(): Promise<SnapshotData> {
  const admin = createAdminClient();

  const { data: orders, error: ordErr } = await admin
    .from('orders')
    .select('id, created_at, total_amount, payment_status, payments(payment_method, amount)')
    .eq('payment_status', 'PAID')
    .order('created_at', { ascending: true });
  if (ordErr) throw ordErr;

  const perDay: Record<string, { order_count: number; revenue: number }> = {};
  const perMethod: Record<string, { order_count: number; revenue: number }> = {};
  const now = Date.now();
  const ms7 = 7 * 86_400_000;
  const ms30 = 30 * 86_400_000;
  const reports7d = { order_count: 0, revenue: 0 };
  const reports30d = { order_count: 0, revenue: 0 };

  for (const row of orders ?? []) {
    const amt = Number(row.total_amount ?? 0);
    const day = new Date(row.created_at as string).toLocaleDateString('en-CA', {
      timeZone: 'Asia/Jakarta',
    });
    perDay[day] = {
      order_count: (perDay[day]?.order_count ?? 0) + 1,
      revenue: Math.round(((perDay[day]?.revenue ?? 0) + amt) * 100) / 100,
    };

    const payments = (row.payments as Array<{ payment_method?: string }> | null) ?? [];
    const method = payments[0]?.payment_method || 'UNKNOWN';
    perMethod[method] = {
      order_count: (perMethod[method]?.order_count ?? 0) + 1,
      revenue: Math.round(((perMethod[method]?.revenue ?? 0) + amt) * 100) / 100,
    };

    const age = now - new Date(row.created_at as string).getTime();
    if (age <= ms7) {
      reports7d.order_count += 1;
      reports7d.revenue = Math.round((reports7d.revenue + amt) * 100) / 100;
    }
    if (age <= ms30) {
      reports30d.order_count += 1;
      reports30d.revenue = Math.round((reports30d.revenue + amt) * 100) / 100;
    }
  }

  const { data: customers, error: custErr } = await admin
    .from('customers')
    .select('id, total_orders, total_spend, last_order_at, loyalty_tier')
    .order('id', { ascending: true });
  if (custErr) throw custErr;

  const { data: financeBatch, error: finErr } = await admin.rpc('get_finance_revenue_batch');
  if (finErr) throw finErr;
  const financeHash = crypto
    .createHash('sha256')
    .update(JSON.stringify(financeBatch ?? {}))
    .digest('hex');

  return {
    generated_at: new Date().toISOString(),
    per_day: perDay,
    per_payment_method: perMethod,
    customers: (customers ?? []).map((c) => ({
      id: c.id as string,
      total_orders: Number(c.total_orders ?? 0),
      total_spend: Number(c.total_spend ?? 0),
      last_order_at: (c.last_order_at as string | null) ?? null,
      tier: (c.loyalty_tier as string | null) ?? null,
    })),
    reports_7d: reports7d,
    reports_30d: reports30d,
    finance_revenue_batch_sha256: financeHash,
  };
}

function stripGeneratedAt(s: SnapshotData): Omit<SnapshotData, 'generated_at'> {
  const { generated_at: _unused, ...rest } = s;
  void _unused;
  return rest;
}

async function main() {
  const args = process.argv.slice(2);
  const isCompare = args.includes('--compare');
  const name = args.find((a) => !a.startsWith('--')) || 'before-preorder';
  const baselineDir = path.join(process.cwd(), 'e2e', 'baseline');
  const targetPath = path.join(baselineDir, `${name}.json`);

  const current = await captureSnapshot();

  if (isCompare) {
    if (!fs.existsSync(targetPath)) {
      console.error(`[SNAPSHOT] Baseline not found: ${targetPath}`);
      process.exit(1);
    }
    const baseline = JSON.parse(fs.readFileSync(targetPath, 'utf8')) as SnapshotData;
    const expectedStr = stableJson(stripGeneratedAt(baseline));
    const actualStr = stableJson(stripGeneratedAt(current));
    if (expectedStr !== actualStr) {
      console.error(`[SNAPSHOT] MISMATCH against ${targetPath}`);
      console.error('--- EXPECTED ---\n' + expectedStr);
      console.error('--- ACTUAL ---\n' + actualStr);
      process.exit(1);
    }
    console.log(`[SNAPSHOT] OK: matches ${targetPath}`);
    return;
  }

  fs.mkdirSync(baselineDir, { recursive: true });
  fs.writeFileSync(targetPath, stableJson(current) + '\n', 'utf8');
  console.log(`[SNAPSHOT] Saved baseline to ${targetPath}`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
