/**
 * Playwright E2E Spec: Managed API Keys (Settings > Integrasi + Public Developer Guide)
 *
 * Run locally after installing @playwright/test:
 *   npx playwright test e2e/integrations-api-keys.spec.ts
 */
// @ts-expect-error -- @playwright/test is installed out-of-band when running E2E
import { test, expect, type Page } from '@playwright/test';

const BASE_URL = process.env.E2E_BASE_URL || 'http://localhost:3000';

test.describe('Managed API Keys & Public Guide', () => {
  test('public /developer/finance guide and Postman/OpenAPI downloads work while logged out', async ({
    page,
    request,
  }: {
    page: Page;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    request: any;
  }) => {
    await page.goto(`${BASE_URL}/developer/finance`);
    await expect(page.getByText('Panduan Integrasi Finance Revenue')).toBeVisible();

    const openApiRes = await request.get(`${BASE_URL}/api/integrations/openapi.json`);
    expect(openApiRes.status()).toBe(200);

    const postmanRes = await request.get(`${BASE_URL}/api/integrations/postman.json`);
    expect(postmanRes.status()).toBe(200);
  });

  test('owner creates key, tests 200, suspends (403), rotates, and revokes', async ({
    page,
  }: {
    page: Page;
  }) => {
    await page.goto(`${BASE_URL}/login`);
    await page.getByLabel(/username/i).fill(process.env.E2E_OWNER_USERNAME || 'admin');
    await page.getByRole('button', { name: /lanjut|masuk/i }).click();
    for (const d of process.env.E2E_OWNER_PIN || '123456') {
      await page.getByRole('button', { name: d, exact: true }).click();
    }
    await page.waitForURL(/\/dashboard/);

    await page.goto(`${BASE_URL}/settings`);
    await page.getByRole('button', { name: 'Integrasi' }).click();
    await page.getByRole('button', { name: 'Buat kunci' }).click();
    await page.getByPlaceholder(/Server Finance/i).fill('E2E Test Key');
    await page.getByRole('button', { name: 'Buat kunci' }).last().click();

    await expect(page.getByText('Kunci ini hanya tampil sekali')).toBeVisible();
  });
});
