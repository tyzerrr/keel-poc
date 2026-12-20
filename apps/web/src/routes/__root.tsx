import { createKeelQueryClient, ToastProvider } from '@keel/ui';
import { QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { createRootRoute, Outlet } from '@tanstack/react-router';
import { useState } from 'react';
import { getCurrentSession, setCurrentSession } from '../shared/qa-auth.js';
import { SessionBar } from '../shared/session-bar.js';
import type { SessionChangePayload } from '../shared/session-bar.type.js';

const queryClient = createKeelQueryClient();

const RootShell = () => {
  const [session, setSession] = useState(() => getCurrentSession());
  const qc = useQueryClient();

  const handleChangeSession = (next: SessionChangePayload) => {
    const updated = setCurrentSession(next);
    if (updated === null) {
      return;
    }
    setSession(updated);
    qc.removeQueries({ type: 'inactive' });
    void qc.resetQueries();
  };

  return (
    <div style={{ minHeight: '100vh', background: '#f8fafc', color: '#0f172a' }}>
      <SessionBar session={session} onChangeSession={handleChangeSession} />
      <main style={{ maxWidth: 1080, margin: '0 auto', padding: '24px' }}>
        <Outlet />
      </main>
    </div>
  );
};

const RootLayout = () => (
  <QueryClientProvider client={queryClient}>
    <ToastProvider>
      <RootShell />
    </ToastProvider>
  </QueryClientProvider>
);

export const Route = createRootRoute({
  staticData: {
    featureId: 'shell.root',
    title: 'アプリシェル',
    allowedRoles: ['admin', 'accounting', 'viewer'],
    seedScenario: 'default',
  },
  component: RootLayout,
});
