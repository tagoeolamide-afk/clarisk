// No sideways scrolling at common laptop and desktop widths, with real (classic) scrollbars showing.
// Headless Chrome hides scrollbars by default, which hid a 32 px overflow on the report form at 1366 px.
import { expect, test } from '@playwright/test';
import { fresh, openAs } from './helpers';

test.use({ launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] } });

const screens: [string, string][] = [
  ['chidi', '/report'], ['chidi', '/my-reports'], ['amaka', '/review'], ['amaka', '/incidents'],
  ['amaka', '/incidents/INC-0036?tab=investigation'], ['amaka', '/actions'], ['amaka', '/reports'],
  ['samuel', '/dashboard'], ['kemi', '/admin/roles'], ['kemi', '/admin/users'], ['david', '/tasks'],
];
const overflow = (page: import('@playwright/test').Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

for (const width of [1920, 1366, 1280, 1024])
  test(`no sideways scroll at ${width}px`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width, height: 800 });
    await fresh(page);
    expect(await overflow(page), '/sign-in').toBeLessThanOrEqual(0);
    for (const [who, path] of screens) {
      await openAs(page, who, path);
      await expect(page.locator('main')).toBeVisible();
      await page.waitForTimeout(300);
      expect(await overflow(page), path).toBeLessThanOrEqual(0);
    }
  });
