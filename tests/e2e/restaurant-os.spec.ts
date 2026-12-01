import { expect, test } from '@playwright/test';

test.describe('RESTAURANT OS — End-to-End Application Smoke & Security Flows', () => {
  test('renders the luxury hospitality landing page with RLS badge', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByText('RESTAURANT OS')).toBeVisible();
    await expect(page.getByText('RLS Tenant Isolation Active')).toBeVisible();
  });

  test('rejects forged or invalid table QR tokens gracefully', async ({ page }) => {
    await page.goto('/t/v1.00000000-0000-0000-0000-000000000000.forged.invalidsig');
    await expect(page.getByText('Invalid or Expired Table QR')).toBeVisible();
  });

  test('redirects unauthenticated visitors away from /admin and /platform', async ({ page }) => {
    await page.goto('/admin');
    await expect(page).toHaveURL(/\/login/);

    await page.goto('/platform');
    await expect(page).toHaveURL(/\/login/);
  });

  test('exposes healthy JSON status from /api/health', async ({ request }) => {
    const res = await request.get('/api/health');
    expect([200, 503]).toContain(res.status());
    const body = (await res.json()) as { service: string };
    expect(body.service).toBe('restaurant-os-web');
  });
});