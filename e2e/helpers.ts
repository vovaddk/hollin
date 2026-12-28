import { expect, type Page } from '@playwright/test';

export const stage = (page: Page) => page.locator('.stage-view');

/** Opens the page and waits until the 3D scene has drawn itself. */
export async function open(page: Page, query = '') {
  await page.goto(`./${query}`);
  await expect(stage(page)).toHaveAttribute('data-shown', 'true');
}

/** Must be called before `page.goto`. */
export const withoutWebGL = (page: Page) =>
  page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      return type.startsWith('webgl') ? null : (original as (...args: unknown[]) => unknown).call(this, type, ...rest);
    } as typeof original;
  });

/** The same page with the flat drawing. Fast, for tests that are not about 3D. */
export async function openFlat(page: Page, query = '') {
  await withoutWebGL(page);
  await page.goto(`./${query}`);
  await expect(stage(page)).toHaveAttribute('data-mode', 'flat');
}

export const value = (page: Page, name: string) =>
  page.getByRole('table', { name: 'Geometry of your frame' }).getByRole('row', { name: new RegExp(`^${name}`) }).locator('.value');

export const total = (page: Page) => page.locator('.receipt tfoot td');
