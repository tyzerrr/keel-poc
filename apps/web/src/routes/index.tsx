import { type ApiError, Button } from '@keel/ui';
import { useQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { fetchCurrentMe } from '../features/home/api.ts';

const describeApiError = (error: ApiError): string => {
  switch (error.kind) {
    case 'ApiError':
      return error.message;
    case 'UnexpectedResponse':
      return `HTTP ${error.status}`;
    case 'NetworkError':
      return 'ネットワークエラー';
  }
};

const HomePage = () => {
  const meQuery = useQuery({
    queryKey: ['me'],
    queryFn: async () => fetchCurrentMe(),
  });

  const statusText = meQuery.isPending
    ? 'API 接続確認中...'
    : meQuery.data === undefined
      ? 'API 応答を取得できません'
      : meQuery.data.match(
          (data) =>
            `API 正常稼働中（テナント: ${data.session.tenantId} / ロール: ${data.session.role}）`,
          (error) => `API エラー: ${describeApiError(error)}`,
        );

  return (
    <section
      style={{
        background: '#ffffff',
        border: '1px solid #cbd5e1',
        borderRadius: 8,
        padding: 24,
      }}
    >
      <h1 style={{ marginTop: 0 }}>ミニ請求書管理（PoC 土台）</h1>
      <p data-testid="home.health-status">{statusText}</p>
      <Button
        testId="home.refresh-health-btn"
        loading={meQuery.isFetching}
        onClick={() => void meQuery.refetch()}
      >
        接続再確認
      </Button>
    </section>
  );
};

export const Route = createFileRoute('/')({
  staticData: {
    featureId: 'home.dashboard',
    title: 'ホーム',
    allowedRoles: ['admin', 'accounting', 'viewer'],
    seedScenario: 'default',
  },
  component: HomePage,
});
