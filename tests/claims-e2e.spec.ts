import { test, expect } from '@playwright/test';

test.describe('AXA UK Claims FMS/WFS End-to-End Flow', () => {
  test('health endpoint and seeded claim are available', async ({ request }) => {
    const health = await request.get('/health');
    expect(health.ok()).toBeTruthy();
    const body = await health.json();
    expect(body.status).toBe('ok');

    const claimsRes = await request.get('/api/claims');
    expect(claimsRes.ok()).toBeTruthy();
    const claimsData = await claimsRes.json();
    expect(claimsData.claims.some((c: { id: string }) => c.id === 'CLM-1000')).toBeTruthy();
  });

  test('submit FNOL, route in WFS, and approve FMS reserve via UI', async ({ page }) => {
    await page.goto('/');

    await page.getByTestId('fnol-policy').fill('AXA-UK-991001');
    await page.getByTestId('fnol-claimant').fill('Jane Doe');
    await page.getByTestId('fnol-summary').fill('Windscreen damage on M25');
    await page.getByTestId('fnol-submit').click();

    await expect(page.getByTestId('claims-output')).toContainText('CLM-1001');
    await expect(page.getByTestId('claims-output')).toContainText('FNOL_INTAKE');

    await page.getByTestId('wfs-claim-id').fill('CLM-1001');
    await page.getByTestId('wfs-queue').fill('UK-MOTOR-WFS-02');
    await page.getByTestId('wfs-submit').click();

    await expect(page.getByTestId('claims-output')).toContainText('UK-MOTOR-WFS-02');
    await expect(page.getByTestId('claims-output')).toContainText('WFS_ASSESSMENT');

    await page.getByTestId('fms-claim-id').fill('CLM-1001');
    await page.getByTestId('fms-amount').fill('2500');
    await page.getByTestId('fms-settle').check();
    await page.getByTestId('fms-submit').click();

    await expect(page.getByTestId('claims-output')).toContainText('2500');
    await expect(page.getByTestId('claims-output')).toContainText('SETTLED');
  });
});
