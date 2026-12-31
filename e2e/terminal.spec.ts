import { expect } from '@playwright/test';
import { expectNoSidewaysScroll, showLessonList, terminal, test, type } from './helpers';

test('output, errors and completion appear in the terminal', async ({ page }) => {
  await page.goto('./#/lesson/p00-linux');
  const log = page.locator('.terminal-log');
  await type(page, 'echo "I am $(whoami)"');
  await expect(log).toContainText('I am student');

  await type(page, 'ls /nope');
  await expect(log.locator('.term-line-err')).toContainText("cannot access '/nope'");

  await terminal(page).fill('cat /etc/os-r');
  await terminal(page).press('Tab');
  await expect(terminal(page)).toHaveValue('cat /etc/os-release ');

  await type(page, 'ls -l /etc');
  await expect(log).toContainText(/-rw-r--r-- 1 root root +\d+ .* passwd/);
  await expectNoSidewaysScroll(page, 'long listing');

  await type(page, 'clear');
  await expect(log).toHaveText('');
});

test('a prose hint is not offered as a command', async ({ page }) => {
  await page.goto('./#/lesson/p00-linux');
  const hint = page.locator('.hint-details');
  await hint.locator('summary').click();
  await expect(hint.getByRole('button', { name: 'Try' })).toBeVisible();

  await showLessonList(page);
  await page.getByRole('searchbox').fill('Editing files');
  await page.locator('.lesson-btn', { hasText: 'Editing files' }).click();
  await hint.locator('summary').click();
  await expect(hint).toContainText('then Save');
  await expect(hint.getByRole('button', { name: 'Try' })).toHaveCount(0);
});

test('a lab saved in the browser survives a reload', async ({ page }) => {
  await page.goto('./#/lesson/p00-linux');
  await type(page, 'echo remember > ~/note; cd /tmp');
  await page.reload();
  await type(page, 'cat ~/note; pwd');
  await expect(page.locator('.terminal-log')).toContainText('remember\n/tmp');
});
