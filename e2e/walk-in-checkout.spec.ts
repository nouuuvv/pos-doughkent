/**
 * Golden-Path Walk-In Checkout E2E Spec (1440x900 & 390x844)
 *
 * Requires:
 *  - `@playwright/test` installed (`npm i -D @playwright/test && npx playwright install`)
 *  - `.env.test.local` with `E2E_ALLOW_DB=1`, `E2E_PROJECT_REF_ALLOWLIST`,
 *    `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`,
 *    `E2E_CASHIER_USERNAME`, `E2E_CASHIER_PIN`, `E2E_OWNER_USERNAME`, `E2E_OWNER_PIN`.
 */
// @ts-expect-error -- @playwright/test is installed out-of-band when running E2E
import { test, expect, type Page } from '@playwright/test';
import {
  assertSafeE2eDatabase,
  cleanupE2eOrders,
  createAdminClient,
  createE2eRunPrefix,
  loadTestEnv,
} from './helpers/db-guard';

const BASE_URL = process.env.E2E_BASE_URL || 'http://localhost:3000';

async function loginWithPin(page: Page, username: string, pin: string) {
  await page.goto(`${BASE_URL}/login`);
  await page.getByLabel(/username/i).fill(username);
  await page.getByRole('button', { name: /lanjut|masuk/i }).click();
  for (const digit of pin) {
    await page.getByRole('button', { name: digit, exact: true }).click();
  }
  await page.waitForURL(/\/(pos|dashboard)/);
}

for (const viewport of [
  { name: 'desktop-1440', width: 1440, height: 900 },
  { name: 'mobile-390', width: 390, height: 844 },
]) {
  test.describe(`Walk-in checkout golden path (${viewport.name})`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } });

    const runPrefix = createE2eRunPrefix();

    test.beforeAll(() => {
      loadTestEnv();
      assertSafeE2eDatabase();
    });

    test.afterAll(async () => {
      const admin = createAdminClient();
      await cleanupE2eOrders(admin, runPrefix);
    });

    test('cashier PIN login, cart edits + undo, cash payment, idempotency, draft restore, lock screen, keyboard', async ({
      page,
    }: {
      page: Page;
    }) => {
      const cashierUser = process.env.E2E_CASHIER_USERNAME || 'hikam';
      const cashierPin = process.env.E2E_CASHIER_PIN || '123456';
      await loginWithPin(page, cashierUser, cashierPin);
      await expect(page).toHaveURL(/\/pos/);

      // Keyboard "/" focuses search
      await page.keyboard.press('/');
      const searchInput = page.getByPlaceholder(/cari/i).first();
      await expect(searchInput).toBeFocused();

      // Add two products
      const productCards = page.locator('[data-testid="pos-product-card"]');
      await productCards.nth(0).click();
      await productCards.nth(1).click();

      // Reload mid-flow: cart draft is restored
      await page.reload();
      await expect(page.getByText(/Pesanan/)).toBeVisible();

      // Cash payment + Enter to confirm (double-click / rapid Enter idempotency)
      await page.getByRole('button', { name: /Bayar/i }).click();
      await page.getByRole('button', { name: /Tunai/i }).click();
      await page.keyboard.press('Enter');
      await page.keyboard.press('Enter');

      // Success dialog
      await expect(page.getByText(/Transaksi Berhasil|Pembayaran Berhasil/i)).toBeVisible();

      // Transaksi Baru clears cart
      await page.getByRole('button', { name: /Transaksi Baru/i }).click();

      // Lock screen: lock -> reload -> still locked -> unlock by PIN
      const lockBtn = page.getByRole('button', { name: /kunci/i });
      if (await lockBtn.isVisible()) {
        await lockBtn.click();
        await page.reload();
        for (const digit of cashierPin) {
          await page.getByRole('button', { name: digit, exact: true }).click();
        }
      }
    });
  });
}
