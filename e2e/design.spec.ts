import { expect, test } from '@playwright/test';
import { open, openFlat, stage, total, value } from './helpers';

test('a measurement changes the numbers, the price and the address', async ({ page }) => {
  await open(page);
  await expect(value(page, 'Stack')).toHaveText('591 mm');
  await expect(total(page)).toHaveText('€4,280');

  await page.getByLabel('Height').fill('1900');
  await expect(value(page, 'Stack')).not.toHaveText('591 mm');
  // The leg follows the height until the rider measures it.
  await expect(page.locator('output[for=inseam]')).toHaveText('88.5 cm');

  await page.getByLabel('Weight').fill('110');
  await expect(total(page)).toHaveText('€4,370');
  await page.getByRole('radio', { name: 'All-road' }).check({ force: true });
  await expect(total(page)).toHaveText('€4,510');
  await page.getByRole('radio', { name: /^Frame and fork/ }).check({ force: true });
  await expect(total(page)).toHaveText('€2,640');
  await expect(page).toHaveURL(/\?h=1900&w=110&p=40&for=allroad&c=3&l=nickel&b=frame/);
});

test('a measured leg survives a trip of the height slider', async ({ page }) => {
  await openFlat(page);
  const [leg, height] = [page.locator('output[for=inseam]'), page.getByLabel('Height')];
  await page.getByLabel('Inside leg').fill('860');
  await height.fill('1500');
  await expect(leg).toHaveText('79.5 cm');
  await height.fill('1780');
  await expect(leg).toHaveText('86 cm');
  await expect(page.locator('output[for=arm]')).toHaveText('63 cm');
});

test('a shared link brings the design back', async ({ page }) => {
  await openFlat(page, '?h=1655&i=775&a=580&w=58&p=65&for=track&c=9&l=painted&b=rolling');
  await expect(page.locator('output[for=height]')).toHaveText('165.5 cm');
  await expect(page.locator('output[for=inseam]')).toHaveText('77.5 cm');
  await expect(page.getByRole('radio', { name: 'Track' })).toBeChecked();
  await expect(page.getByRole('radio', { name: '9, Purple' })).toBeChecked();
  await expect(page.getByRole('radio', { name: /^Painted/ })).toBeChecked();
  await expect(page.getByRole('radio', { name: /^With wheels/ })).toBeChecked();
  await expect(total(page)).toHaveText('€2,870');
});

test('a damaged link opens a sensible bike', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await open(page, '?h=99999&i=abc&w=&c=77&for=unicycle&l=%3Cscript%3E&b=%E0%A4%A');
  await expect(page.locator('output[for=height]')).toHaveText('205 cm');
  await expect(value(page, 'Stack')).toHaveText(/^\d{3} mm$/);
  await expect(total(page)).toHaveText('€4,280');
  expect(errors).toEqual([]);
});

test('the link is copied, or shown when the browser refuses', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await openFlat(page, '?h=1700&i=800&a=600&w=70&p=40&for=road&c=4&l=nickel&b=complete');
  const button = page.getByRole('button', { name: 'Copy link to this design' });
  const status = page.locator('.receipt [role=status]');
  await button.click();
  await expect(status).toContainText('Link copied');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('?h=1700&i=800');

  // The old message must not stay next to a new design.
  await page.getByRole('radio', { name: /^Frame and fork/ }).check({ force: true });
  await expect(status).toBeEmpty();

  await page.evaluate(() => {
    navigator.clipboard.writeText = () => Promise.reject(new DOMException('no', 'NotAllowedError'));
  });
  await button.click();
  await expect(status).toContainText('Your browser blocked copying');
  await expect(status.getByRole('link')).toHaveAttribute('href', /h=1700.*b=frame/);
});

test('the enquiry explains mistakes and ends in an honest demo', async ({ page }) => {
  const posts: string[] = [];
  page.on('request', (request) => request.method() !== 'GET' && posts.push(request.url()));
  await openFlat(page);
  const send = page.getByRole('button', { name: 'Send the frame' });
  const [name, email] = [page.getByLabel('Name'), page.getByLabel('Email')];

  await send.click();
  await expect(name).toBeFocused();
  await expect(name).toHaveAccessibleDescription(/Write your name/);
  await name.fill('Ana Test');
  await expect(page.getByText('Write your name')).toHaveCount(0);
  await email.fill('ana@example');
  await send.click();
  await expect(email).toBeFocused();
  await expect(email).toHaveAccessibleDescription(/looks incomplete/);

  await email.fill('ana@example.com');
  await page.getByLabel('By video call').check();
  await send.click();
  const sent = page.locator('.sent');
  await expect(sent).toBeFocused();
  await expect(sent.getByRole('heading')).toHaveText('This is a demo, so nothing was sent');
  await expect(sent.locator('pre')).toContainText('Ana Test <ana@example.com>');
  await expect(sent.locator('pre')).toContainText('stack 591, reach 388');
  expect(posts).toEqual([]);

  await page.getByRole('button', { name: 'Back to the form' }).click();
  await expect(name).toBeFocused();
  await expect(name).toHaveValue('Ana Test');
  await expect(page.getByLabel('By video call')).toBeChecked();
});

test('each chapter shows its own state of the bike', async ({ page, isMobile }) => {
  await open(page);
  // The rider is still at the sliders: the bike must stay in one piece.
  await page.getByLabel('Posture').scrollIntoViewIfNeeded();
  await expect(stage(page)).toHaveAttribute('data-now', '0');
  for (const [heading, chapter] of [['Eight tubes, cut for you', 1], ['Lugs, filed to a point', 2], ['Nine colours, nine numbers', 3]] as const) {
    await page.getByRole('heading', { name: heading }).evaluate((element, phone) => {
      document.documentElement.style.scrollBehavior = 'auto';
      element.closest('.board')!.scrollIntoView({ block: phone ? 'start' : 'center' });
    }, isMobile);
    await expect(stage(page)).toHaveAttribute('data-now', String(chapter));
  }
});
