import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { open, stage, total, value, withoutWebGL } from './helpers';

async function noViolations(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze();
  expect(violations.map(({ id, nodes }) => `${id}: ${nodes.map((node) => node.target.join(' ')).join(', ')}`)).toEqual([]);
}

test('axe finds nothing, also in the error and the sent state', async ({ page }) => {
  await open(page);
  await noViolations(page);
  await page.getByRole('button', { name: 'Send the frame' }).click();
  await noViolations(page);
  await page.getByLabel('Name').fill('Ana Test');
  await page.getByLabel('Email').fill('ana@example.com');
  await page.getByRole('button', { name: 'Send the frame' }).click();
  await expect(page.locator('.sent')).toBeVisible();
  await noViolations(page);
});

test('an unknown address gets a page of its own', async ({ page }) => {
  const response = await page.goto('./no-such-page/');
  expect(response?.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('You rode off the track');
  await noViolations(page);
  await page.getByRole('link', { name: 'Back to the frame' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Your body draws the frame');
});

/** Waits until a smooth scroll has come to rest: how long that takes depends on the machine. */
async function scrolled(page: Page) {
  let last = -1;
  await expect
    .poll(
      async () => {
        const before = last;
        last = await page.evaluate(() => scrollY);
        return last === before;
      },
      { intervals: [300] },
    )
    .toBe(true);
}

test('works from the keyboard', async ({ page }) => {
  await open(page);
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to the measurements' })).toBeFocused();

  const height = page.getByLabel('Height');
  await height.focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('output[for=height]')).toHaveText('178.5 cm');

  // Walk through every control of the chapters: none may hide behind the header,
  // the sticky view or the end of the window.
  await page.getByRole('radio', { name: 'Road', exact: true }).focus();
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press('Tab');
    await scrolled(page);
    const hidden = await page.evaluate(() => {
      const element = document.activeElement!;
      if (!element.closest('.chapters')) return `left the chapters: ${element.outerHTML}`;
      const box = element.getBoundingClientRect();
      const view = document.querySelector('.stage-view')!.getBoundingClientRect();
      const covered = view.height < innerHeight * 0.8 ? view.bottom : 60;
      return box.top < covered - 1 || box.bottom > innerHeight + 1 ? element.outerHTML : null;
    });
    expect(hidden).toBeNull();
  }

  const left = page.getByRole('button', { name: 'Turn the bike left' });
  await left.focus();
  for (let i = 0; i < 3; i++) await page.keyboard.press('Enter');
  await expect(left).toHaveAttribute('aria-disabled', 'true');
  await expect(left).toBeFocused();
  await expect(page.getByRole('button', { name: 'Turn the bike right' })).not.toHaveAttribute('aria-disabled');
});

test('without WebGL the drawing takes over', async ({ page }) => {
  await withoutWebGL(page);
  await page.goto('./');
  await expect(stage(page)).toHaveAttribute('data-mode', 'flat');
  await expect(page.locator('canvas')).toHaveCount(0);
  const drawing = page.getByRole('img', { name: 'Side view of your bicycle' });
  await expect(drawing).toBeInViewport();
  const frame = drawing.locator('.drawing-frame');
  await expect(frame).toHaveCSS('stroke', 'rgb(209, 31, 45)');
  await page.getByRole('radio', { name: '4, Blue' }).check({ force: true });
  await expect(frame).toHaveCSS('stroke', 'rgb(10, 88, 184)');
  const before = await frame.locator('path').first().getAttribute('d');
  await page.getByLabel('Height').fill('1600');
  await expect(frame.locator('path').first()).not.toHaveAttribute('d', before!);
  await expect(value(page, 'Wheels')).toHaveText('650b');
  await expect(total(page)).toHaveText('€4,280');
});
