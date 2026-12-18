import { expect, test } from './fixtures';

test('home shell renders and reflects tenant/role switcher without console or 5xx errors', async ({
  page,
  qa,
}) => {
  await qa.loginAs({ tenantId: 'tenant-a', role: 'admin' });
  await page.goto('/');

  await expect(page.getByTestId('home.health-status')).toContainText('tenant-a');
  await expect(page.getByTestId('home.health-status')).toContainText('admin');

  await page.getByTestId('shell.tenant-select').selectOption('tenant-b');
  await page.getByTestId('shell.role-select').selectOption('accounting');

  await expect(page.getByTestId('home.health-status')).toContainText('tenant-b');
  await expect(page.getByTestId('home.health-status')).toContainText('accounting');
});
