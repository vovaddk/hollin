import { expect, test, type Page } from '@playwright/test';
import { open, stage } from './helpers';

const countDrawing = (page: Page) =>
  page.addInitScript(() => {
    const counter = { calls: 0 };
    Object.assign(window, { drawn: counter });
    for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced'] as const) {
      const original = WebGL2RenderingContext.prototype[name] as (...args: unknown[]) => void;
      Object.assign(WebGL2RenderingContext.prototype, {
        [name](this: WebGL2RenderingContext, ...args: unknown[]) {
          counter.calls++;
          original.apply(this, args);
        },
      });
    }
  });
const drawn = (page: Page) => page.evaluate(() => (window as unknown as { drawn: { calls: number } }).drawn.calls);

/** A slow machine can go a second without a frame, and then nothing is drawn for the wrong reason. */
const frames = (page: Page) =>
  page.evaluate(async () => {
    for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame);
  });

/** Waits until two looks, half a second and a few frames apart, see the same number of draw calls. */
async function settled(page: Page) {
  let last = -1;
  await expect.poll(async () => {
    await frames(page);
    const now = await drawn(page);
    const same = now === last;
    last = now;
    return same;
  }, { intervals: [500], timeout: 30_000 }).toBe(true);
  return last;
}

test('draws only when something changes, and never out of sight', async ({ page }) => {
  await countDrawing(page);
  await open(page);
  const rest = await settled(page);
  expect(rest).toBeGreaterThan(0);
  await page.getByLabel('Height').fill('1900');
  await expect.poll(() => drawn(page)).toBeGreaterThan(rest);

  await page.evaluate(() => {
    document.documentElement.style.scrollBehavior = 'auto';
    document.querySelector('#enquiry')!.scrollIntoView();
  });
  const away = await settled(page);
  await page.evaluate(() => scrollBy(0, 200));
  await page.getByRole('radio', { name: '4, Blue' }).evaluate((input: HTMLInputElement) => input.click());
  await page.waitForTimeout(800);
  await frames(page);
  expect(await drawn(page)).toBe(away);

  await page.evaluate(() => scrollTo(0, 0));
  await expect.poll(() => drawn(page)).toBeGreaterThan(away);
});

test('survives a lost graphics context', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await open(page);
  await page.locator('.stage canvas').evaluate((canvas: HTMLCanvasElement) =>
    canvas.getContext('webgl2')!.getExtension('WEBGL_lose_context')!.loseContext(),
  );
  await expect(stage(page)).toHaveAttribute('data-mode', 'flat');
  await expect(page.locator('.stage-flat')).toHaveCSS('opacity', '1');
  // The page tries again on its own and the 3D view returns.
  await expect(stage(page)).toHaveAttribute('data-shown', 'true');
  await expect(stage(page)).toHaveAttribute('data-mode', '3d');
  expect(errors).toEqual([]);
});

test('works with reduced motion', async ({ page }) => {
  test.slow();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await countDrawing(page);
  await open(page);
  await settled(page);
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior)).toBe('auto');

  // One press turns the bike in a single step, so the labels move exactly once.
  const jumps = await page.evaluate(async () => {
    const line = document.querySelector('.stage-dims [data-line=saddle] line')!;
    const seen = new Set<string>();
    const watch = new MutationObserver(() => seen.add(line.getAttribute('x2')!));
    const before = line.getAttribute('x2')!;
    watch.observe(line, { attributes: true, attributeFilter: ['x2'] });
    document.querySelector<HTMLButtonElement>('[aria-label="Turn the bike right"]')!.click();
    await new Promise((done) => setTimeout(done, 3000));
    watch.disconnect();
    seen.delete(before);
    return seen.size;
  });
  expect(jumps).toBe(1);

  // Half way between two chapters nothing is half shown.
  const opacities = new Set<string>();
  for (let i = 0; i < 25 && !opacities.has('0'); i++) {
    await page.evaluate(() => scrollBy(0, 80));
    await settled(page);
    opacities.add(await page.locator('.stage-dims').evaluate((svg: SVGElement) => svg.style.opacity));
  }
  expect([...opacities].sort()).toEqual(['0', '1']);
});
