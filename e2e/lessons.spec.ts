import { expect, type Page } from '@playwright/test';
import { allLessons } from '../src/lessons';
import { expectNoSidewaysScroll, showLessonList, test, type } from './helpers';

/** Lessons whose task is done in the editor: the command that opens it and the line to add. */
const editorTasks: Record<string, { open: string; line: string }> = {
  'p05-edit': { open: 'sudo nano /etc/hosts', line: '10.0.0.20 app01' },
  'p09-cron': { open: 'crontab -e', line: '30 2 * * * /usr/bin/date' },
};

async function editFile(page: Page, open: string, line: string) {
  await type(page, open);
  const editor = page.getByRole('textbox', { name: 'File editor' });
  const before = await editor.inputValue();
  // The editor must show the current file, so that saving keeps what was there.
  expect(before).not.toBe('');
  await editor.fill(`${before}${line}\n`);
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Saved.', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Close', exact: true }).click();
}

/** The vi lesson, typed key by key as a learner would. */
async function editWithVi(page: Page) {
  await type(page, 'vi ~/note.txt');
  const box = page.getByRole('textbox', { name: 'vi editor' });
  await expect(box).toBeFocused();
  await page.keyboard.press('i');
  await expect(page.getByText('-- INSERT --')).toBeVisible();
  await page.keyboard.type('hello from vi');
  await page.keyboard.press('Escape');
  await page.keyboard.type(':q');
  await page.keyboard.press('Enter');
  await expect(page.getByText(/E37: No write/)).toBeVisible();
  await page.keyboard.type(':wq');
  await page.keyboard.press('Enter');
  await expect(box).toHaveCount(0);
}

// One learner working through the whole course in order, keeping the same lab throughout.
test('every lesson and mission can be completed', async ({ page }) => {
  await page.goto('./#/lesson/p00-linux');
  const status = page.locator('.lesson-header .status-pill');

  for (const [i, lesson] of allLessons.entries()) {
    await test.step(lesson.id, async () => {
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(lesson.title);
      const editor = editorTasks[lesson.id];
      if (lesson.id === 'p05-vim') await editWithVi(page);
      else if (editor) await editFile(page, editor.open, editor.line);
      else await type(page, lesson.solution ?? lesson.hint);
      if (lesson.quiz) await page.locator('.quiz-option').nth(lesson.quiz.answer).click();
      await expect(status, lesson.id).toHaveText('✓ Completed');
      // Leave the root shell that the user-switching lesson opens.
      if (lesson.id === 'p06-su') await type(page, 'exit');
      await expectNoSidewaysScroll(page, lesson.id);
      if (i < allLessons.length - 1) await page.getByRole('link', { name: 'Next →' }).click();
    });
  }

  // Phase counts exist at every width; the progress bar is hidden on phones.
  const phases = new Set(allLessons.map((l) => l.group)).size;
  await showLessonList(page);
  await expect(page.locator('.phase-count.all-done')).toHaveCount(phases);
  await page.reload();
  await showLessonList(page);
  await expect(page.locator('.phase-count.all-done')).toHaveCount(phases);
});
