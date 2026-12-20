import { expect, parseQaScenario, parseQaSession, test } from './fixtures';

test('[QA-home.dashboard-H01][SPEC:"複数社（マルチテナント）で利用する"] ホーム画面が認証セッションとロール切替・別テナント隔離セッションを反映する', async ({
  page,
  qa,
}) => {
  const scenario = parseQaScenario('default')._unsafeUnwrap();
  const session = parseQaSession({ tenantId: 'tenant-a', role: 'admin' })._unsafeUnwrap();

  const seeded = await qa.resetAndSeed(scenario);
  expect(seeded._unsafeUnwrap().scenario).toBe('default');
  expect((await qa.loginAs(session))._unsafeUnwrap()).toBeUndefined();

  await page.goto('/');

  await expect(page.getByTestId('home.health-status')).toContainText('tenant-a');
  await expect(page.getByTestId('home.health-status')).toContainText('admin');

  await page.getByTestId('shell.role-select').selectOption('accounting');

  await expect(page.getByTestId('home.health-status')).toContainText('tenant-a');
  await expect(page.getByTestId('home.health-status')).toContainText('accounting');

  const tenantBSession = (
    await qa.newSession(parseQaSession({ tenantId: 'tenant-b', role: 'viewer' })._unsafeUnwrap())
  )._unsafeUnwrap();

  await tenantBSession.page.goto('/');

  await expect(tenantBSession.page.getByTestId('home.health-status')).toContainText('tenant-b');
  await expect(tenantBSession.page.getByTestId('home.health-status')).toContainText('viewer');

  await page.reload();

  await expect(page.getByTestId('home.health-status')).toContainText('tenant-a');
  await expect(page.getByTestId('home.health-status')).toContainText('accounting');
});

test('[QA-home.dashboard-R01][B2B:error-order-401-403-400-404] 未認証アクセスは /api/me で 401 UNAUTHENTICATED となる', async ({
  page,
  qa,
}) => {
  const scenario = parseQaScenario('default')._unsafeUnwrap();
  const seeded = await qa.resetAndSeed(scenario);
  expect(seeded._unsafeUnwrap().scenario).toBe('default');

  qa.expectResponse({
    method: 'GET',
    route: '/api/me',
    status: 401,
    code: 'UNAUTHENTICATED',
    count: { exactly: 1 },
  });

  await page.goto('/');
  await expect(page.getByTestId('home.health-status')).toContainText('API エラー: 認証が必要です');
});

test('[QA-home.dashboard-R02][B2B:error-order-401-403-400-404] テナントを未選択に戻すとセッションが消去され /api/me が 401 UNAUTHENTICATED となる', async ({
  page,
  qa,
}) => {
  const scenario = parseQaScenario('default')._unsafeUnwrap();
  const session = parseQaSession({ tenantId: 'tenant-a', role: 'admin' })._unsafeUnwrap();

  const seeded = await qa.resetAndSeed(scenario);
  expect(seeded._unsafeUnwrap().scenario).toBe('default');
  expect((await qa.loginAs(session))._unsafeUnwrap()).toBeUndefined();

  await page.goto('/');
  await expect(page.getByTestId('home.health-status')).toContainText('tenant-a');

  qa.expectResponse({
    method: 'GET',
    route: '/api/me',
    status: 401,
    code: 'UNAUTHENTICATED',
    count: { exactly: 1 },
  });

  await page.getByTestId('shell.tenant-select').selectOption('');
  await expect(page.getByTestId('home.health-status')).toContainText('API エラー: 認証が必要です');
});
