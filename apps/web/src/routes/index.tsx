import { Button } from '@keel/ui';
import type { HealthResponse } from '@poc/shared';
import { useQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { apiFetch } from '../shared/api-client';

function HomePage() {
  const health = useQuery({
    queryKey: ['health'],
    queryFn: () => apiFetch<HealthResponse>('/health'),
  });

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
      <p data-testid="home.health-status">
        {health.isPending
          ? 'API 接続確認中...'
          : health.isError
            ? `API エラー: ${health.error.message}`
            : `API 正常稼働中（テナント: ${health.data.session.tenantId} / ロール: ${health.data.session.role}）`}
      </p>
      <Button testId="home.refresh-health-btn" onClick={() => void health.refetch()}>
        接続再確認
      </Button>
    </section>
  );
}

export const Route = createFileRoute('/')({
  staticData: {
    featureId: 'home.dashboard',
    title: 'ホーム',
    allowedRoles: ['admin', 'accounting', 'viewer'],
    seedScenario: 'default',
  },
  component: HomePage,
});
