/**
 * 後台作品頁：貼網址新增一件、儲存。
 *
 * 2026-10-29 到 12-08 之間草稿是陣列，共用的 set 把它攤成物件，一按「加入」整頁就掛掉；
 * 儲存送的也是裸陣列，後端要的是 { items }。PUT 攔下來原樣回，不動 e2e 的資料庫。
 */

import { expect, test } from './fixtures';

import { gotoAdminUntil } from './admin-session';

test('作品頁：貼網址加一件，存的是 { items }', async ({ page }) => {
  await page.route('**/api/admin/github/works?*', (route) => route.fulfill({ json: { works: [] } }));
  await page.route('**/api/admin/pages/works', (route) => route.fulfill({ json: route.request().postDataJSON() }));

  await gotoAdminUntil(page, '/admin/pages?tab=works', (p) => p.locator('.pg-paste input'));
  const rows = page.locator('.pg-work-repo');
  const before = await rows.count();

  await page.locator('.pg-paste input').fill('https://github.com/e2e-owner/e2e-repo.git');
  await page.locator('.pg-paste button').click();
  await expect(rows).toHaveCount(before + 1);
  await expect(rows.last()).toContainText('e2e-owner/e2e-repo');

  const put = page.waitForRequest((r) => r.method() === 'PUT' && r.url().endsWith('/api/admin/pages/works'));
  await page.getByRole('button', { name: '儲存', exact: true }).click();
  const body = (await put).postDataJSON() as { items: { repo: string }[] };
  expect(body.items).toHaveLength(before + 1);
  expect(body.items.at(-1)?.repo).toBe('e2e-owner/e2e-repo');
  await expect(rows).toHaveCount(before + 1);
});
