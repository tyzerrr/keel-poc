import { ToastProvider } from '@keel/ui';
import type { Role } from '@poc/shared';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { createRootRoute, Outlet } from '@tanstack/react-router';
import { useState } from 'react';
import { getCurrentSession, setCurrentSession } from '../shared/api-client';
import { SessionBar } from '../shared/session-bar';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
    },
  },
});

function RootShell() {
  const [session, setSession] = useState(() => getCurrentSession());
  const qc = useQueryClient();

  const handleChangeSession = (next: { tenantId: string; role: Role }) => {
    const updated = setCurrentSession(next);
    setSession(updated);
    void qc.invalidateQueries();
  };

  return (
    <div style={{ minHeight: '100vh', background: '#f8fafc', color: '#0f172a' }}>
      <SessionBar session={session} onChangeSession={handleChangeSession} />
      <main style={{ maxWidth: 1080, margin: '0 auto', padding: '24px' }}>
        <Outlet />
      </main>
    </div>
  );
}

function RootLayout() {
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <RootShell />
      </ToastProvider>
    </QueryClientProvider>
  );
}

export const Route = createRootRoute({
  staticData: {
    featureId: 'shell.root',
    title: 'アプリシェル',
    allowedRoles: ['admin', 'accounting', 'viewer'],
    seedScenario: 'default',
  },
  component: RootLayout,
});
