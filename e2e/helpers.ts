import { expect, test as base, type Page } from '@playwright/test';

/** Fails a test on any page error, and on any request to another server. */
export const test = base.extend<{ page: Page }>({
  page: async ({ page }, use) => {
    const problems: string[] = [];
    page.on('pageerror', (error) => problems.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') problems.push(message.text());
    });
    // Web fonts are the only third-party request; answer them locally.
    await page.route(/fonts\.(googleapis|gstatic)\.com/, (route) =>
      route.fulfill({ status: 200, contentType: 'text/css', body: '' })
    );
    page.on('request', (request) => {
      const { hostname } = new URL(request.url());
      if (!/^(localhost|fonts\.googleapis\.com|fonts\.gstatic\.com)$/.test(hostname))
        problems.push(`unexpected request: ${request.url()}`);
    });
    await use(page);
    expect(problems).toEqual([]);
  },
});

export const terminal = (page: Page) => page.getByRole('textbox', { name: 'Terminal command' });

export async function type(page: Page, command: string) {
  await terminal(page).fill(command);
  await terminal(page).press('Enter');
}

export async function expectNoSidewaysScroll(page: Page, where: string) {
  const extra = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth
  );
  expect(extra, `horizontal overflow at ${where}`).toBeLessThanOrEqual(0);
}

/** The lesson list is closed on a phone until its button is pressed. */
export async function showLessonList(page: Page) {
  const open = page.getByRole('button', { name: 'Show lesson list' });
  if (await open.isVisible()) await open.click();
}
