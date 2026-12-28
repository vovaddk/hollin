import { expect, test } from '@playwright/test';
import { open, stage } from './helpers';

test('the first screen of a phone holds the title, the bike and the first controls', async ({ page }) => {
  await open(page);
  for (const item of [page.getByRole('heading', { level: 1 }), stage(page), page.getByLabel('Height')])
    await expect(item).toBeInViewport({ ratio: 1 });
});

test('a finger on the bike turns it sideways and scrolls the page up and down', async ({ page }) => {
  await open(page);
  const touch = await page.context().newCDPSession(page);
  const swipe = async (dx: number, dy: number) => {
    const from = { x: 200, y: 280 };
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] });
    for (let i = 1; i <= 10; i++) {
      await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: from.x + (dx * i) / 10, y: from.y + (dy * i) / 10 }] });
      await page.waitForTimeout(16);
    }
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  const line = page.locator('[data-line=reach] line');
  const before = await line.getAttribute('x1');
  await swipe(-140, 0);
  await expect(line).not.toHaveAttribute('x1', before!);
  expect(await page.evaluate(() => scrollY)).toBe(0);
  await swipe(0, -180);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(80);
});
