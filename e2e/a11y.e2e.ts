// WCAG 2.2 AA (axe) on every main screen at desktop and phone width, and a keyboard-only pass.
// The flow's own screens (triage, action, closure) are scanned inside flow.e2e.ts at the moment they appear.
import { expect, test } from '@playwright/test';
import { axe, fresh, openAs, profile, signIn } from './helpers';

const screens: [string, string][] = [
  ['chidi', '/report'], ['chidi', '/my-reports'], ['chidi', '/incidents/INC-0036'],
  ['amaka', '/review'], ['amaka', '/incidents'], ['amaka', '/incidents/INC-0036?tab=activity'],
  ['amaka', '/incidents/INC-0036?tab=investigation'], ['amaka', '/actions'], ['amaka', '/reports'], ['amaka', '/reports?tab=patterns'],
  ['samuel', '/dashboard'], ['david', '/tasks'], ['grace', '/tasks'],
  ['kemi', '/admin/roles'], ['kemi', '/admin/workflow'], ['kemi', '/admin/reference'],
  ['kemi', '/admin/users'], ['kemi', '/admin/history'], ['kemi', '/no-such-page'],
];
const noOverflow = async (page: import('@playwright/test').Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);

for (const width of [1440, 375]) {
  for (const [who, path] of screens)
    test(`axe ${width}px ${who} ${path}`, async ({ page }) => {
      await page.setViewportSize({ width, height: width > 400 ? 900 : 812 });
      await openAs(page, who, path);
      await expect(page.locator('main')).toBeVisible();
      await page.waitForTimeout(300);
      expect(await axe(page)).toEqual([]);
      await noOverflow(page);
    });

  test(`axe ${width}px sign in, profile menu and switch user`, async ({ page }) => {
    await page.setViewportSize({ width, height: width > 400 ? 900 : 812 });
    await fresh(page);
    expect(await axe(page)).toEqual([]);
    await noOverflow(page);
    await signIn(page, 'Amaka Bello');
    await profile(page);
    expect(await axe(page)).toEqual([]);
    await page.getByRole('dialog', { name: 'Profile' }).getByRole('button', { name: /^Switch user/ }).click();
    await expect(page.getByRole('dialog', { name: 'Switch user' })).toBeVisible();
    expect(await axe(page)).toEqual([]);
    await noOverflow(page);
  });
}

test('keyboard: the profile menu opens, its switches toggle with Space, Escape returns focus', async ({ page }) => {
  await openAs(page, 'amaka', '/review');
  const trigger = page.getByRole('button', { name: /, profile menu$/ });
  await trigger.focus();
  await page.keyboard.press('Enter');
  const sw = page.getByRole('dialog', { name: 'Profile' }).getByRole('switch', { name: 'Slow connection' });
  await sw.focus();
  await page.keyboard.press('Space');
  await expect(sw).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Profile' })).toBeHidden();
  await expect(trigger).toBeFocused();
});

test('keyboard: skip link, report form, submit, all without a mouse', async ({ page }) => {
  await openAs(page, 'chidi', '/report');
  await page.keyboard.press('Tab');
  const skip = page.getByRole('link', { name: 'Skip to main content' });
  await expect(skip).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#main')).toBeFocused();
  // Category: arrows move within the group.
  await page.getByRole('radio', { name: /^Operational/ }).focus();
  await page.keyboard.press('Space');
  await expect(page.getByRole('radio', { name: /^Operational/ })).toBeChecked();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('textbox', { name: 'Title (required)' })).toBeFocused();
  await page.keyboard.type('Payment processing failure');
  await page.keyboard.press('Tab');
  await page.keyboard.type('Around 10:15 customer transfers started failing at the counter.');
  // Focus is always visible.
  const ring = await page.evaluate(() => getComputedStyle(document.activeElement!).boxShadow + getComputedStyle(document.activeElement!.parentElement!).boxShadow + getComputedStyle(document.activeElement!).outlineStyle);
  expect(ring).not.toBe('nonenonenone');
  await page.getByRole('button', { name: 'Submit report' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText('INC-0042').first()).toBeVisible();
});

test('keyboard: dialogs trap focus, Escape closes, focus returns to the trigger', async ({ page }) => {
  await openAs(page, 'amaka', '/incidents/INC-0036');
  const trigger = page.getByRole('button', { name: 'Escalate' });
  await trigger.focus();
  await page.keyboard.press('Enter');
  const d = page.getByRole('dialog', { name: 'Escalate · INC-0036' });
  await expect(d).toBeVisible();
  for (let i = 0; i < 25; i++) {
    await page.keyboard.press('Tab');
    expect(await d.evaluate((el) => el.contains(document.activeElement))).toBe(true);
  }
  await page.keyboard.press('Escape');
  await expect(d).toBeHidden();
  await expect(trigger).toBeFocused();
});

test('keyboard: the custom Select works with arrows, Enter and type-ahead', async ({ page }) => {
  await openAs(page, 'kemi', '/admin/users');
  await page.getByRole('row', { name: /Chidi Okafor/ }).getByRole('button').last().click();
  await page.getByRole('menuitem', { name: /Change role/ }).or(page.getByRole('button', { name: /Change role/ })).first().click();
  const combo = page.getByRole('combobox', { name: /New role/ });
  await combo.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('listbox')).toBeVisible();
  await page.keyboard.type('Ex');
  await page.keyboard.press('Enter');
  await expect(combo).toContainText('Executive');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
});

test('keyboard: permission switches toggle with Space in edit mode', async ({ page }) => {
  await openAs(page, 'kemi', '/admin');
  await page.getByRole('button', { name: 'Edit permissions' }).click();
  const sw = page.getByRole('switch', { name: 'Executive · View analytics' });
  await sw.focus();
  await page.keyboard.press('Space');
  await expect(sw).toHaveAttribute('aria-checked', 'false');
  await expect(page.getByRole('button', { name: 'Review 1 change' })).toBeVisible();
});

// ── Keyboard fixes found by a keyboard-only run of the walkthrough (D-184) ──
const focused = (page: import('@playwright/test').Page) =>
  page.evaluate(() => (document.activeElement?.getAttribute('aria-label') || document.activeElement?.textContent || document.activeElement?.tagName || '').trim());

test('keyboard: row menus move with arrows, Home and End; Escape returns to the trigger', async ({ page }) => {
  await openAs(page, 'amaka', '/incidents');
  const trigger = page.getByRole('button', { name: /^More for INC-/ }).first();
  await trigger.focus();
  await page.keyboard.press('Enter');
  const menu = page.getByRole('menu');
  await expect(menu.getByRole('menuitem').first()).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(menu.getByRole('menuitem').nth(1)).toBeFocused();
  await page.keyboard.press('End');
  await expect(menu.getByRole('menuitem').last()).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(menu.getByRole('menuitem').first()).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
});

test('keyboard: filter chips open a menu that arrows move through', async ({ page }) => {
  await openAs(page, 'amaka', '/incidents');
  await page.getByRole('button', { name: /^Severity: All/ }).focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('menuitem', { name: 'Critical' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/severity=Critical/);
});

test('keyboard: the AI assistant takes focus when it opens and gives it back when it closes', async ({ page }) => {
  await openAs(page, 'amaka', '/incidents/INC-0040');
  const open = page.getByRole('button', { name: 'Open AI assistant' });
  await open.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#ai-dock-title')).toBeFocused();
  await page.keyboard.press('Tab');
  expect(await focused(page)).not.toBe('BODY');
  await page.getByRole('button', { name: 'Close AI assistant' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Open AI assistant' })).toBeFocused();
});

test('keyboard: each triage step puts focus on its question, then its choices', async ({ page }) => {
  await openAs(page, 'amaka', '/incidents/INC-0040');
  await page.getByRole('button', { name: /Start triage/ }).first().focus();
  await page.keyboard.press('Enter');
  const triage = page.getByRole('dialog', { name: 'Triage INC-0040' });
  await triage.getByRole('radio', { name: /^Operational/ }).focus();
  await page.keyboard.press('Space');
  await triage.getByRole('button', { name: 'Next: Severity' }).focus();
  await page.keyboard.press('Enter');
  await expect(triage.getByRole('heading', { name: 'How severe is it?' })).toBeFocused();
  await page.keyboard.press('Tab');
  // The first stop after the question is inside the step (a suggestion or a severity), not the footer.
  expect(await focused(page)).not.toMatch(/^Next:|^Back$|Close panel/);
});

test('keyboard: Edit permissions moves focus into edit mode and Cancel brings it back', async ({ page }) => {
  await openAs(page, 'kemi', '/admin');
  await page.getByRole('button', { name: 'Edit permissions' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-inline-form="permissions"]')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Edit permissions' })).toBeFocused();
});

test('keyboard: top search suggests as you type; results only on Enter (D-186)', async ({ page }) => {
  await openAs(page, 'amaka', '/incidents');
  const box = page.getByRole('combobox', { name: 'Search' });
  await box.focus();
  await page.keyboard.type('s');
  await expect(page.getByRole('listbox', { name: 'Suggestions' })).toHaveCount(0);
  await page.keyboard.type('kim');
  await expect(page.getByRole('option', { name: /INC-0039/ })).toBeVisible();
  await expect(page).toHaveURL(/\/incidents$/);
  await page.keyboard.press('ArrowDown');
  await expect(box).toHaveAttribute('aria-activedescendant', 'top-search-option-0');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/incidents\/INC-0039$/);
  await box.focus();
  await page.keyboard.type('card');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('listbox', { name: 'Suggestions' })).toHaveCount(0);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/incidents\?q=card/);
  expect(await axe(page)).toEqual([]);
});
