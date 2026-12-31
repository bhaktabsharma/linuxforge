import { readFileSync } from 'node:fs';
import { expect } from '@playwright/test';
import { allLessons } from '../src/lessons';
import { expectNoSidewaysScroll, terminal, test, type } from './helpers';

const PAGES: [hash: string, heading: string][] = [
  ['#/', 'Learn Linux by doing, then defend it.'],
  ['#/dashboard', 'Dashboard'],
  ['#/roadmap', 'Roadmap'],
  ['#/lesson/p07-perms', ''],
  ['#/terminal', 'Terminal'],
  ['#/commands', 'Command library'],
  ['#/commands/grep', 'Command library'],
  ['#/glossary', 'Glossary'],
  ['#/glossary/Inode', 'Glossary'],
  ['#/lesson/nope', 'Page not found'],
];

test('every page opens from its address and survives a reload', async ({ page }) => {
  for (const [hash, heading] of PAGES) {
    await test.step(hash, async () => {
      await page.goto(`./${hash}`);
      for (let visit = 0; visit < 2; visit++) {
        const title = page.getByRole('heading', { level: 1 });
        if (heading) await expect(title).toHaveText(heading);
        else await expect(title).toBeVisible();
        expect(page.url()).toContain(hash);
        await expectNoSidewaysScroll(page, hash);
        await page.reload();
      }
    });
  }
});

test('navigation links move between pages', async ({ page }) => {
  await page.goto('./');
  const nav = page.getByRole('navigation', { name: 'Main' });
  for (const [link, heading] of [
    ['Dashboard', 'Dashboard'],
    ['Roadmap', 'Roadmap'],
    ['Commands', 'Command library'],
    ['Glossary', 'Glossary'],
    ['Terminal', 'Terminal'],
  ]) {
    await nav.getByRole('link', { name: link }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(heading);
    await expect(nav.getByRole('link', { name: link })).toHaveAttribute('aria-current', 'page');
  }
  await nav.getByRole('link', { name: 'Lessons' }).click();
  await expect(page.locator('.lesson-header h1')).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Terminal');
});

test('search opens with Ctrl+K and goes to the chosen result', async ({ page }) => {
  await page.goto('./#/dashboard');
  await page.keyboard.press('Control+k');
  const box = page.getByRole('combobox', { name: 'Search lessons, commands and terms' });
  await expect(box).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await page.getByRole('button', { name: /^Search/ }).click();
  await box.fill('chmod');
  await expectNoSidewaysScroll(page, 'search');
  await box.press('Enter');
  await expect(page).toHaveURL(/#\/commands\/chmod$/);
  await expect(page.locator('#cmd-chmod details')).toHaveAttribute('open', '');

  await page.keyboard.press('Control+k');
  await box.fill('inode');
  await page.getByRole('option', { name: /^Term Inode/ }).click();
  await expect(page.locator('#term-inode')).toBeInViewport();
});

test('progress appears on the dashboard and the roadmap', async ({ page }) => {
  await page.goto('./#/dashboard');
  const overall = page.getByRole('progressbar', { name: 'Overall progress' });
  await expect(overall).toHaveAttribute('aria-valuenow', '0');
  await expect(page.getByText('Earned', { exact: true })).toHaveCount(0);

  await page.getByRole('link', { name: 'Start', exact: true }).click();
  const hint = await page.locator('.hint-code').textContent();
  await type(page, hint!);
  await expect(page.locator('.task-card .status-pill')).toHaveText('✓ Task done');
  await page.locator('.quiz-option').first().click();
  for (const i of [1, 2]) {
    if (await page.locator('.quiz-feedback.wrong').isVisible())
      await page.locator('.quiz-option').nth(i).click();
  }
  await expect(page.locator('.lesson-header .status-pill')).toHaveText('✓ Completed');

  await page.goto('./#/dashboard');
  await expect(overall).toHaveAttribute('aria-valuenow', '1');
  await expect(page.getByText('Earned', { exact: true })).toHaveCount(1);
  await expect(page.getByRole('link', { name: 'Resume' })).toBeVisible();

  // With saved progress, opening the bare address lands on the dashboard.
  await page.goto('about:blank');
  await page.goto('./');
  await expect(page).toHaveURL(/#\/dashboard$/);
});

test('the roadmap filters phases and marks locked ones', async ({ page }) => {
  await page.goto('./#/roadmap');
  const cards = page.locator('.phase-card');
  const all = await cards.count();
  await page.getByLabel('Level').selectOption('beginner');
  expect(await cards.count()).toBeLessThan(all);
  await page.getByLabel('Level').selectOption('');
  await page.getByLabel('Career track').selectOption('dfir');
  expect(await cards.count()).toBeLessThan(all);

  const locked = page.locator('.phase-card.locked').first();
  await expect(locked).toContainText('Locked: finish');
  await locked.getByText('Study anyway').click();
  await locked.locator('.lesson-row').first().click();
  await expect(page).toHaveURL(/#\/lesson\//);
  await expect(page.locator('.lock-note')).toContainText('builds on');
});

test('the command library puts an example on the command line', async ({ page }) => {
  await page.goto('./#/commands/pwd');
  await page.locator('#cmd-pwd').getByRole('button', { name: 'Try' }).click();
  await expect(page).toHaveURL(/#\/terminal$/);
  await expect(terminal(page)).toHaveValue('pwd');
  await expect(terminal(page)).toBeFocused();
});

test('terminal tabs have their own shell and share the machine', async ({ page }) => {
  await page.goto('./#/terminal');
  const log = page.locator('.terminal-log');
  await type(page, 'cd /tmp; X=one; echo shared > shared.txt');
  await page.getByRole('button', { name: 'New terminal tab' }).click();
  await type(page, 'pwd; echo "X is $X"; cat /tmp/shared.txt');
  await expect(log).toContainText('/home/student\nX is \nshared');
  await page.getByRole('tab', { name: 'shell 1' }).click();
  await type(page, 'pwd; echo $X');
  await expect(log).toContainText('/tmp\none');
  await page.getByRole('button', { name: 'Close shell 2' }).click();
  await expect(page.getByRole('tab')).toHaveCount(1);
});

test('suggestions, copy and full screen work', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('./#/terminal');

  await terminal(page).fill('whoa');
  await page.getByRole('button', { name: 'whoami', exact: true }).first().click();
  await expect(terminal(page)).toHaveValue('whoami ');
  await terminal(page).press('Enter');

  await page.getByRole('button', { name: 'Copy' }).click();
  await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toContain('student@forge:/home/student$ whoami');

  await page.getByRole('button', { name: 'Full screen' }).click();
  await expect(page.locator('.terminal-pane.full')).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeHidden();
  await expectNoSidewaysScroll(page, 'full screen');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
});

test('the highlighted command lines up with the typed text', async ({ page }) => {
  await page.goto('./#/terminal');
  const long = `echo "${'a long argument '.repeat(8)}" | grep -i long > /tmp/out`;
  await terminal(page).fill(long);
  await terminal(page).press('End');
  await expect(page.locator('.input-highlight')).toHaveText(long);
  await expect
    .poll(() =>
      page.evaluate(() => {
        const input = document.querySelector<HTMLInputElement>('.terminal-input')!;
        const copy = document.querySelector<HTMLElement>('.input-highlight')!;
        return Math.abs(input.scrollLeft - copy.scrollLeft);
      })
    )
    .toBeLessThan(2);
  await expectNoSidewaysScroll(page, 'long command');
});

test('the chosen theme is kept', async ({ page }) => {
  await page.goto('./#/dashboard');
  const theme = () => page.locator('html').getAttribute('data-theme');
  const before = await theme();
  await page.getByRole('button', { name: /^Switch to/ }).click();
  const after = await theme();
  expect(after).not.toBe(before);
  await page.reload();
  expect(await theme()).toBe(after);
});

test('the terminal can be resized with the keyboard', async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 0) <= 1120, 'the terminal is full width here');
  await page.goto('./#/lesson/p00-linux');
  const pane = page.locator('.terminal-pane');
  const width = () => pane.evaluate((el) => el.getBoundingClientRect().width);
  const start = await width();
  await page.getByRole('separator', { name: 'Terminal width' }).press('ArrowLeft');
  expect(await width()).toBeGreaterThan(start + 20);
});

test('progress and files saved by an older version are kept', async ({ page }) => {
  const file = new URL('../test/fixtures/lab-saved-by-v0.16.json', import.meta.url);
  const saved = JSON.stringify({
    state: JSON.parse(readFileSync(file, 'utf8')),
    done: ['p00-linux', 'q:p00-linux'],
  });
  await page.goto('./#/glossary');
  await page.evaluate((value) => localStorage.setItem('linuxforge-v1', value), saved);
  await page.reload();

  await page.goto('./#/dashboard');
  await expect(page.getByText(`1 of ${allLessons.length} lessons and missions`)).toBeVisible();
  await page.goto('./#/terminal');
  await type(page, 'cat ~/keep.txt; echo "$PWD"');
  await expect(page.locator('.terminal-log')).toContainText('keep\n/');
});

test('less opens a viewer, and a pipe into it shows the input', async ({ page }) => {
  await page.goto('./#/terminal');
  await type(page, 'less /etc/passwd');
  const viewer = page.getByLabel('File viewer');
  await expect(viewer).toContainText('root:x:0:0');
  await expect(viewer).toBeFocused();
  await expectNoSidewaysScroll(page, 'viewer');
  await page.keyboard.press('q');
  await expect(viewer).toHaveCount(0);
  await type(page, 'echo from-a-pipe | less');
  await expect(viewer).toContainText('from-a-pipe');
  await page.getByRole('button', { name: 'Quit' }).click();
});
