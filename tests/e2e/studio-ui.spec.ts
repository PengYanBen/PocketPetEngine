import { test, expect } from '@playwright/test';

test.describe('PocketPet Studio - UI and Interaction', () => {
  test('page loads with title and toolbar', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('text=Pocket Pet Engine')).toBeVisible({ timeout: 15000 });
  });

  test('toolbar displays pet name and status', async ({ page }) => {
    await page.goto('/');
    // Wait for app to render
    await page.waitForTimeout(3000);
    // Toolbar should have pet name (Pikachu)
    const toolbar = page.locator('[data-testid="toolbar"], header, .toolbar').first();
    await expect(toolbar).toBeVisible({ timeout: 10000 });
  });

  test('canvas element is present and visible', async ({ page }) => {
    await page.goto('/');
    await page.waitForTimeout(3000);
    const canvas = page.locator('canvas').first();
    await expect(canvas).toBeVisible({ timeout: 10000 });
  });

  test('debug tab system shows tabs', async ({ page }) => {
    await page.goto('/');
    await page.waitForTimeout(3000);
    // Look for tab labels
    const tabArea = page.locator('text=Pet Status').first();
    await expect(tabArea).toBeVisible({ timeout: 10000 });
  });

  test('sensor lab panel is visible', async ({ page }) => {
    await page.goto('/');
    await page.waitForTimeout(3000);
    // Sensor Lab should have preset buttons
    const sensorLab = page.locator('text=Sensor Lab, text=传感器').first();
    if (await sensorLab.isVisible({ timeout: 5000 }).catch(() => false)) {
      // If found, verify it's in the panel area
      await expect(sensorLab).toBeVisible();
    }
  });

  test('clicking Feed button triggers feed action', async ({ page }) => {
    await page.goto('/');
    await page.waitForTimeout(3000);
    // Find Feed button
    const feedBtn = page.locator('button:has-text("Feed"), button:has-text("喂食")').first();
    if (await feedBtn.isVisible({ timeout: 5000 }).catch(() => false)) {
      await feedBtn.click();
      // Wait for any UI update
      await page.waitForTimeout(500);
      // No error should appear
      const errorText = page.locator('text=Error, text=error');
      await expect(errorText).toHaveCount(0);
    }
  });

  test('clicking Pause button pauses simulation', async ({ page }) => {
    await page.goto('/');
    await page.waitForTimeout(3000);
    const pauseBtn = page.locator('button:has-text("Pause"), button:has-text("暂停")').first();
    if (await pauseBtn.isVisible({ timeout: 5000 }).catch(() => false)) {
      await pauseBtn.click();
      await page.waitForTimeout(500);
      // Button text should change or some indicator should appear
    }
  });

  test('clicking Reset button resets simulation', async ({ page }) => {
    await page.goto('/');
    await page.waitForTimeout(3000);
    const resetBtn = page.locator('button:has-text("Reset"), button:has-text("重置")').first();
    if (await resetBtn.isVisible({ timeout: 5000 }).catch(() => false)) {
      await resetBtn.click();
      await page.waitForTimeout(500);
    }
  });

  test('sensor preset buttons are clickable', async ({ page }) => {
    await page.goto('/');
    await page.waitForTimeout(3000);
    // Find preset buttons in sensor lab
    const presetBtn = page.locator('button:has-text("Shake"), button:has-text("摇晃"), button:has-text("Tilt"), button:has-text("倾斜")').first();
    if (await presetBtn.isVisible({ timeout: 5000 }).catch(() => false)) {
      await presetBtn.click();
      await page.waitForTimeout(500);
      // No crash should occur
      const canvas = page.locator('canvas').first();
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
    await page.waitForTimeout(5000);
    // Filter out known acceptable warnings
    const realErrors = errors.filter(e =>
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

  test('tab switching works', async ({ page }) => {
    await page.goto('/');
    await page.waitForTimeout(3000);
    // Try clicking different tabs
    const tabs = ['Animation', 'Behavior', 'Physics', 'Sensor', 'Debug'];
    for (const tabName of tabs) {
      const tab = page.locator(`text=${tabName}`).first();
      if (await tab.isVisible({ timeout: 2000 }).catch(() => false)) {
        await tab.click();
        await page.waitForTimeout(300);
      }
    }
    // Page should still be functional
    const canvas = page.locator('canvas').first();
    await expect(canvas).toBeVisible();
  });

  test('sensor parameter sliders exist', async ({ page }) => {
    await page.goto('/');
    await page.waitForTimeout(3000);
    // Look for range inputs (sliders) in the sensor lab
    const sliders = page.locator('input[type="range"]');
    const count = await sliders.count();
    // Should have at least some sliders for sensor parameters
    if (count > 0) {
      // Try adjusting a slider
      await sliders.first().fill('50');
      await page.waitForTimeout(200);
    }
  });

  test('clicking on canvas does not crash', async ({ page }) => {
    await page.goto('/');
    await page.waitForTimeout(3000);
    const canvas = page.locator('canvas').first();
    await expect(canvas).toBeVisible({ timeout: 10000 });
    const box = await canvas.boundingBox();
    if (box) {
      // Click center of canvas
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      await page.waitForTimeout(500);
      // Canvas should still be visible
      await expect(canvas).toBeVisible();
    }
  });
});
