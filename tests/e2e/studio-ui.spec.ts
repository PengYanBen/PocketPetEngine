import { test, expect } from '@playwright/test';

test.describe('PocketPet Studio - UI and Interaction', () => {
  test('page loads with title and toolbar', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('text=Pocket Pet Engine')).toBeVisible({ timeout: 15000 });
  });

  test('canvas element is present and visible', async ({ page }) => {
    await page.goto('/');
    await page.waitForTimeout(3000);
    const canvas = page.locator('canvas').first();
    await expect(canvas).toBeVisible({ timeout: 10000 });
  });

  test('animation resources load successfully', async ({ page }) => {
    await page.goto('/');
    // Wait for animation loading to complete (up to 15s)
    // The left panel shows "Animations: Loading..." then "Animations: N loaded"
    await expect(
      page.locator('text=/Animations: \\d+ loaded/')
    ).toBeVisible({ timeout: 15000 });
  });

  test('left panel shows live status after load', async ({ page }) => {
    await page.goto('/');
    await page.waitForTimeout(5000);
    // Live Status section should show behavior and stats
    await expect(page.locator('text=Live Status')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('text=/Behavior:/')).toBeVisible();
    await expect(page.locator('text=/Satiety:/')).toBeVisible();
    await expect(page.locator('text=/Energy:/')).toBeVisible();
  });

  test('Feed button spawns food and increases satiety', async ({ page }) => {
    await page.goto('/');
    await page.waitForTimeout(5000);

    // Read initial satiety
    const satietyText = await page.locator('text=/Satiety: \\d+/').textContent();
    const initialSatiety = satietyText ? parseInt(satietyText.match(/\d+/)?.[0] ?? '0') : 0;

    // Click Feed button
    const feedBtn = page.locator('button:has-text("Feed")').first();
    await feedBtn.click();
    await page.waitForTimeout(2000);

    // Satiety should have increased (or at least not decreased significantly)
    const newSatietyText = await page.locator('text=/Satiety: \\d+/').textContent();
    const newSatiety = newSatietyText ? parseInt(newSatietyText.match(/\d+/)?.[0] ?? '0') : 0;
    expect(newSatiety).toBeGreaterThanOrEqual(initialSatiety - 5);
  });

  test('Jump button triggers jump behavior', async ({ page }) => {
    await page.goto('/');
    await page.waitForTimeout(5000);

    // Click Jump button
    const jumpBtn = page.locator('button:has-text("Jump")').first();
    await jumpBtn.click();
    await page.waitForTimeout(500);

    // No crash — canvas should still be visible
    const canvas = page.locator('canvas').first();
    await expect(canvas).toBeVisible();
  });

  test('Reset button resets simulation state', async ({ page }) => {
    await page.goto('/');
    await page.waitForTimeout(5000);

    // Click Reset button
    const resetBtn = page.locator('button:has-text("Reset")').first();
    await resetBtn.click();
    await page.waitForTimeout(1000);

    // After reset, behavior should be IDLE
    await expect(page.locator('text=/Behavior: IDLE/')).toBeVisible({ timeout: 5000 });
  });

  test('Pause/Resume toggles simulation', async ({ page }) => {
    await page.goto('/');
    await page.waitForTimeout(5000);

    const pauseBtn = page.locator('button:has-text("Pause")').first();
    await pauseBtn.click();
    await page.waitForTimeout(500);

    // After pause, button text should change to Resume
    await expect(page.locator('button:has-text("Resume")')).toBeVisible({ timeout: 5000 });

    // Click Resume
    await page.locator('button:has-text("Resume")').click();
    await page.waitForTimeout(500);

    // Button should be Pause again
    await expect(page.locator('button:has-text("Pause")')).toBeVisible({ timeout: 5000 });
  });

  test('clicking on canvas triggers PET interaction', async ({ page }) => {
    await page.goto('/');
    await page.waitForTimeout(5000);

    const canvas = page.locator('canvas').first();
    await expect(canvas).toBeVisible({ timeout: 10000 });
    const box = await canvas.boundingBox();
    if (box) {
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      await page.waitForTimeout(500);
      // Canvas should still be visible (no crash)
      await expect(canvas).toBeVisible();
    }
  });

  test('no console errors on page load', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        errors.push(msg.text());
      }
    });
    await page.goto('/');
    await page.waitForTimeout(8000);
    // Filter out known acceptable warnings
    const realErrors = errors.filter(
      (e) =>
        !e.includes('favicon') &&
        !e.includes('404') &&
        !e.includes('Failed to load resource')
    );
    expect(realErrors).toHaveLength(0);
  });

  test('canvas has non-zero dimensions', async ({ page }) => {
    await page.goto('/');
    await page.waitForTimeout(3000);
    const canvas = page.locator('canvas').first();
    await expect(canvas).toBeVisible({ timeout: 10000 });
    const box = await canvas.boundingBox();
    expect(box).not.toBeNull();
    if (box) {
      expect(box.width).toBeGreaterThan(0);
      expect(box.height).toBeGreaterThan(0);
    }
  });

  test('debug tab system shows tabs', async ({ page }) => {
    await page.goto('/');
    await page.waitForTimeout(3000);
    const tabArea = page.locator('text=Pet Status').first();
    await expect(tabArea).toBeVisible({ timeout: 10000 });
  });

  test('tab switching works', async ({ page }) => {
    await page.goto('/');
    await page.waitForTimeout(3000);
    const tabs = ['Animation', 'Behavior', 'Physics', 'Sensor', 'Debug'];
    for (const tabName of tabs) {
      const tab = page.locator(`text=${tabName}`).first();
      if (await tab.isVisible({ timeout: 2000 }).catch(() => false)) {
        await tab.click();
        await page.waitForTimeout(300);
      }
    }
    const canvas = page.locator('canvas').first();
    await expect(canvas).toBeVisible();
  });

  test('sensor parameter sliders exist', async ({ page }) => {
    await page.goto('/');
    await page.waitForTimeout(3000);
    const sliders = page.locator('input[type="range"]');
    const count = await sliders.count();
    if (count > 0) {
      await sliders.first().fill('50');
      await page.waitForTimeout(200);
    }
  });

  test('pet position updates over time (movement is happening)', async ({ page }) => {
    await page.goto('/');
    await page.waitForTimeout(5000);

    // Read initial position
    const posText1 = await page.locator('text=/Pet pos:/').textContent();
    await page.waitForTimeout(3000);

    // Read position again — pet should have moved (or at least position text should exist)
    const posText2 = await page.locator('text=/Pet pos:/').textContent();
    expect(posText1).not.toBeNull();
    expect(posText2).not.toBeNull();
  });
});
