import { expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

/** A fresh demo: storage cleared, so the flow starts at 2 Dec 10:40 with nobody signed in. */
export async function fresh(page: Page) {
  await page.goto('/sign-in');
  await page.evaluate(() => localStorage.clear());
  await page.goto('/sign-in');
  await expect(page.getByRole('heading', { name: 'Sign in', level: 1 })).toBeVisible();
}

/** Signs in through the form, picking the demo account (which fills the shared demo password). */
export async function signIn(page: Page, name: string) {
  await page.getByRole('combobox', { name: /Demo account/ }).click();
  await page.getByRole('option', { name: new RegExp(`^${name} ·`) }).click();
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('button', { name: new RegExp(`^${name} .*, profile menu$`) })).toBeVisible();
}

/** Opens a screen already signed in as someone, for scans that don't need the flow's data. */
export async function openAs(page: Page, personId: string, path: string) {
  await page.goto('/sign-in');
  await page.evaluate((id) => {
    localStorage.clear();
    localStorage.setItem('clarisk-session', JSON.stringify({ state: { personId: id, signedIn: true, attempts: {} }, version: 2 }));
  }, personId);
  await page.goto(path);
}

export async function profile(page: Page) {
  await page.getByRole('button', { name: /, profile menu$/ }).click();
  return page.getByRole('dialog', { name: 'Profile' });
}

/** Switch user from the profile menu: the person's row in "In this flow". */
export async function switchTo(page: Page, name: string) {
  await (await profile(page)).getByRole('button', { name: /^Switch user/ }).click();
  const d = page.getByRole('dialog', { name: 'Switch user' });
  await d.getByRole('listitem').filter({ hasText: name }).getByRole('button').click();
  await expect(d).toBeHidden();
  await expect(page.getByRole('button', { name: new RegExp(`^${name} .*, profile menu$`) })).toBeVisible();
}

/** WCAG 2.2 AA scan of the current screen. */
export async function axe(page: Page) {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  return r.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.length}× ${v.nodes[0]?.target.join(' ')} — ${v.help}`);
}
