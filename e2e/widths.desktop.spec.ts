import { expect, test } from '@playwright/test';
import { open } from './helpers';

test('nothing scrolls sideways', async ({ page }) => {
  await open(page);
  for (const width of [320, 360, 390, 600, 768, 896, 897, 1024, 1280, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth), `at ${width}px`).toBeLessThanOrEqual(width);
  }
});
