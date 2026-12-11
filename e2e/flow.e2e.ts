// The single end-to-end flow (D-174), report to closure, switching user at each hand-over as a presenter would.
// It covers TC01–TC07 and, along the way, the errors and the blocked pages.
import { expect, test, type Page } from '@playwright/test';
import { axe, fresh, profile, signIn, switchTo } from './helpers';

test.describe.configure({ timeout: 240_000 });
const props = (page: Page) => page.getByRole('complementary', { name: 'Incident properties' });
const clean = async (page: Page) => expect(await axe(page)).toEqual([]);

test('report to closure, with errors and restricted pages', async ({ page }) => {
  // ── Sign in: unknown email, wrong password, locked, reset, then in. ─────────────
  await fresh(page);
  await clean(page);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByText('Enter your work email')).toBeVisible();
  await page.getByRole('textbox', { name: /Work email/ }).fill('someone@bank.example');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByText(/There’s no account with this email/)).toBeVisible();
  await page.getByRole('combobox', { name: /Demo account/ }).click();
  await page.getByRole('option', { name: /^Chidi Okafor ·/ }).click();
  for (const left of ['2 tries left', '1 try left']) {
    await page.getByLabel(/Password/).fill('wrong-password');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByText(new RegExp(left))).toBeVisible();
  }
  await page.getByLabel(/Password/).fill('wrong-password');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByText('This account is locked')).toBeVisible();
  await clean(page);
  await page.getByRole('button', { name: 'Reset demo' }).click();
  await signIn(page, 'Chidi Okafor');

  // ── 1. Employee reports (TC01): validation, then a save that fails and keeps the input. ──
  await expect(page).toHaveURL(/\/report$/);
  await page.getByRole('button', { name: 'Submit report' }).click();
  await expect(page.getByText(/fix|problem|check/i).first()).toBeVisible();
  await page.getByRole('radio', { name: /^Operational/ }).check();
  await page.getByRole('textbox', { name: 'Title (required)' }).fill('Payment processing failure');
  await page.getByRole('textbox', { name: 'What happened (required)' }).fill('Around 10:15 customer transfers started failing at the counter with a switch error.');
  const menu = await profile(page);
  await menu.getByRole('switch', { name: 'Fail at each key step' }).click();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Submit report' }).click();
  await expect(page.getByText(/wasn’t (saved|sent)/).first()).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Title (required)' })).toHaveValue('Payment processing failure');
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByText('INC-0042').first()).toBeVisible();
  await clean(page);

  // Restricted: another person's report.
  await (await profile(page)).getByRole('button', { name: /^Try a restricted page/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText(/restricted|access/i);
  await expect(page.getByRole('main')).not.toContainText('Customer data emailed');
  await clean(page);

  // ── 2. Risk & compliance officer triages, with the AI suggestions, and assigns Ngozi (TC02, TC07). ──
  await switchTo(page, 'Amaka Bello');
  await expect(page).toHaveURL(/\/incidents\/INC-0042/);
  await expect(props(page)).toContainText('Not set');
  await page.getByRole('button', { name: /Start triage/ }).first().click();
  const triage = page.getByRole('dialog', { name: 'Triage INC-0042' });
  await triage.getByRole('radio', { name: /^Operational/ }).check();
  await triage.getByRole('button', { name: 'Next: Severity' }).click();
  await triage.getByRole('radio', { name: /^High/ }).check();
  await triage.getByRole('button', { name: 'Next: Investigator' }).click();
  await triage.getByRole('button', { name: 'Next: Confirm' }).click();
  await expect(triage.getByText('Choose who will investigate')).toBeVisible();
  await triage.getByRole('radio', { name: /^Ngozi Uche/ }).check();
  await triage.getByRole('button', { name: 'Next: Confirm' }).click();
  await clean(page);
  await triage.getByRole('button', { name: 'Confirm triage' }).click();
  await expect(triage.getByText(/ kept|wasn’t/).first()).toBeVisible();
  await triage.getByRole('button', { name: 'Confirm triage' }).click();
  await expect(triage).toBeHidden();
  await expect(props(page)).toContainText('Ngozi Uche');
  // Restricted: a risk officer can't open Administration.
  await (await profile(page)).getByRole('button', { name: /^Try a restricted page/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText(/restricted|access/i);

  // ── 3. The investigator Amaka picked investigates and adds an action (TC03). ──
  await switchTo(page, 'Ngozi Uche');
  await expect(page).toHaveURL(/\/incidents\/INC-0042/);
  await page.getByRole('tab', { name: 'Investigation' }).click();
  const tab = page.getByRole('tabpanel', { name: 'Investigation' });
  await tab.getByRole('button', { name: 'Record findings' }).click();
  await tab.getByRole('textbox', { name: 'What did the investigation find? (required)' }).fill('The 1 Dec switch configuration change removed a timeout setting; transfers failed from 10:05.');
  await tab.getByRole('button', { name: 'Save findings' }).click();
  await tab.getByRole('textbox', { name: 'What caused it? (required)' }).fill('A configuration change at the payment switch on 1 Dec was not tested before release.');
  await tab.getByRole('button', { name: 'Record root cause' }).click();
  await tab.getByRole('button', { name: 'Add action' }).click();
  const add = page.getByRole('dialog', { name: 'Add action · INC-0042' });
  await add.getByRole('button', { name: 'Create action' }).click();
  await expect(add.getByRole('combobox', { name: /^Owner/ })).toHaveAttribute('aria-invalid', 'true');
  await add.getByRole('textbox', { name: 'What needs to be done (required)' }).fill('Restore the switch configuration and add a rollback test');
  await add.getByRole('combobox', { name: /^Owner/ }).click();
  // The incident's department comes first.
  await expect(page.getByRole('listbox').getByText('Same department · Operations')).toBeVisible();
  await page.getByRole('option', { name: /^Fatima Ali/ }).click();
  await add.getByRole('textbox', { name: 'Due date (required)' }).fill('9 Dec 2026');
  await add.getByRole('textbox', { name: 'Due date (required)' }).press('Tab');
  await clean(page);
  await add.getByRole('button', { name: 'Create action' }).click();
  await expect(add).toBeHidden();
  await expect(tab).toContainText('ACT-0042-1');

  // ── 4. The action owner Ngozi picked submits evidence (TC04, first half). ──
  await switchTo(page, 'Fatima Ali');
  await expect(page).toHaveURL(/\/actions\/ACT-0042-1/);
  // In context: the incident shows its summary only, never the investigation.
  await page.getByRole('link', { name: 'INC-0042' }).first().click();
  await expect(page.getByRole('main')).toContainText('Investigation details are only shown to the investigation team');
  await expect(page.getByRole('tab', { name: 'Investigation' })).toHaveCount(0);
  await page.goBack();
  // D-187: the owner starts the work, marks it Blocked, then asks for more time.
  await page.getByRole('button', { name: 'Start work' }).click();
  await expect(page.getByRole('main')).toContainText('In progress');
  await page.getByRole('button', { name: 'Update status' }).click();
  const ws = page.getByRole('dialog', { name: 'Update status · ACT-0042-1' });
  await ws.getByRole('radio', { name: /^Blocked/ }).check();
  await ws.getByRole('button', { name: 'Update status' }).click();
  await expect(ws.getByText('Say what is blocking the work')).toBeVisible();
  await ws.getByRole('textbox', { name: /What’s blocking it/ }).fill('The switch vendor has not given us change access yet.');
  await ws.getByRole('textbox', { name: /What do you need/ }).fill('Change access from the vendor, approved by IT Security.');
  await clean(page);
  await ws.getByRole('button', { name: 'Update status' }).click();
  await expect(ws).toBeHidden();
  await expect(page.getByRole('main').getByText('Blocked').first()).toBeVisible();
  await page.getByRole('button', { name: 'Request more time' }).click();
  const mt = page.getByRole('dialog', { name: 'Request more time · ACT-0042-1' });
  await mt.getByRole('textbox', { name: /New due date/ }).fill('11 Dec 2026');
  await mt.getByRole('textbox', { name: /New due date/ }).press('Tab');
  await mt.getByRole('textbox', { name: /Why do you need more time/ }).fill('Vendor access arrives on 10 Dec.');
  await clean(page);
  await mt.getByRole('button', { name: 'Send request' }).click();
  await expect(mt).toBeHidden();
  await expect(page.getByRole('main')).toContainText('More time requested');
  await page.getByRole('button', { name: 'Update status' }).click();
  await ws.getByRole('radio', { name: /^On track/ }).check();
  await ws.getByRole('button', { name: 'Update status' }).click();
  await expect(ws).toBeHidden();
  await page.locator('input[type=file]').first().setInputFiles({ name: 'config-restored.png', mimeType: 'image/png', buffer: Buffer.from('demo') });
  await page.getByRole('button', { name: 'Submit evidence' }).click();
  await expect(page.getByText(/ kept|wasn’t/).first()).toBeVisible();
  await expect(page.getByText('config-restored.png').first()).toBeVisible();
  await page.getByRole('button', { name: 'Submit evidence' }).click();
  await expect(page.getByRole('main')).toContainText(/Evidence submitted/);
  await clean(page);
  await (await profile(page)).getByRole('button', { name: /^Try a restricted page/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText(/restricted|access/i);

  // ── 5. The reviewer approves; the risk officer closes (TC04, TC05). ──
  await switchTo(page, 'Ngozi Uche');
  await expect(page).toHaveURL(/\/actions\/ACT-0042-1/);
  // D-187: the reviewer decides on the request for more time.
  await page.getByRole('button', { name: 'Decide on the request' }).click();
  const dm = page.getByRole('dialog', { name: 'More time for ACT-0042-1?' });
  await dm.getByRole('radio', { name: /^Move the due date/ }).check();
  await clean(page);
  await dm.getByRole('button', { name: 'Save decision' }).click();
  await expect(dm).toBeHidden();
  await expect(page.getByRole('main')).toContainText('Due 11 Dec 2026');
  await page.getByRole('button', { name: 'Review evidence' }).click();
  const review = page.getByRole('dialog', { name: 'Review evidence · ACT-0042-1' });
  for (const g of await review.getByRole('group').filter({ has: page.getByRole('button', { name: 'Met', exact: true }) }).all()) await g.getByRole('button', { name: 'Met', exact: true }).click();
  await review.getByRole('radio', { name: /^Approve/ }).check();
  await clean(page);
  await review.getByRole('button', { name: 'Approve' }).click();
  await expect(review).toBeHidden();

  // Ngozi is the investigator, so closing is hers too: Switch user marks it as the next step.
  await (await profile(page)).getByRole('button', { name: /^Switch user/ }).click();
  const sw = page.getByRole('dialog', { name: 'Switch user' });
  await expect(sw.getByRole('listitem').filter({ hasText: 'Close INC-0042' })).toContainText('Ngozi Uche');
  await clean(page);
  await sw.getByRole('button', { name: 'Close', exact: true }).last().click();
  await page.goto('/incidents/INC-0042');
  await page.getByRole('button', { name: 'Close incident' }).first().click();
  const close = page.getByRole('dialog', { name: 'Close incident · INC-0042' });
  await close.getByRole('textbox', { name: 'What confirms it? (required)' }).fill('Test transactions after the restore all completed (ACT-0042-1).');
  await close.getByRole('textbox', { name: 'Closure comment (internal) (required)' }).fill('Configuration restored and rollback test added to the change process.');
  await close.getByRole('textbox', { name: 'Outcome note for the reporter (required)' }).fill('We found and fixed the cause of the failed transfers. Thank you for reporting it quickly.');
  await clean(page);
  await close.getByRole('button', { name: 'Close incident' }).click();
  await page.getByRole('dialog', { name: 'Close INC-0042?' }).getByRole('button', { name: 'Close incident' }).click();
  await expect(page.getByText(/ kept|wasn’t/).first()).toBeVisible();
  await close.getByRole('button', { name: 'Close incident' }).click();
  await page.getByRole('dialog', { name: 'Close INC-0042?' }).getByRole('button', { name: 'Close incident' }).click();
  await expect(close).toBeHidden();
  await expect(props(page)).toContainText('Closed');

  // ── 6. The reporter sees the outcome only; the executive monitors (TC06). ──
  await switchTo(page, 'Chidi Okafor');
  const main = page.getByRole('main');
  await expect(main).toContainText('Resolved');
  await expect(main).toContainText('We found and fixed the cause');
  await expect(main).not.toContainText('Configuration restored and rollback test');

  await switchTo(page, 'Samuel Adeleke');
  await expect(page).toHaveURL(/\/dashboard/);
  await clean(page);
  await page.getByRole('button', { name: /^Severity/ }).first().click();
  await page.getByRole('menu', { name: 'Severity' }).getByRole('menuitem', { name: 'High', exact: true }).click();
  await expect(page).toHaveURL(/severity=High/);
  await (await profile(page)).getByRole('button', { name: /^Try a restricted page/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText(/restricted|access/i);

  // ── Sign out ──
  await (await profile(page)).getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/sign-in/);
  await page.goto('/dashboard');
  await expect(page).toHaveURL(/\/sign-in/);
});
