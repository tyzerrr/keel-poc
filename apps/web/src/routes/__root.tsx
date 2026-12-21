import { createKeelQueryClient, ToastProvider } from '@keel/ui';
import type { Session } from '@poc/shared';
import { QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { createRootRoute, Outlet } from '@tanstack/react-router';
import { useState } from 'react';
import { clearCurrentSession, getCurrentSession, setCurrentSession } from '../shared/qa-auth.ts';
import { SessionBar } from '../shared/session-bar.tsx';
import type { SessionChangePayload } from '../shared/session-bar.type.ts';

const queryClient = createKeelQueryClient();

const RootShell = () => {
  const [session, setSession] = useState(() => getCurrentSession());
  const qc = useQueryClient();

  const applySession = (updated: Session | null) => {
    setSession(updated);
    qc.removeQueries({ type: 'inactive' });
    void qc.resetQueries();
  };

  const handleChangeSession = (next: SessionChangePayload | null) => {
    if (next === null) {
      clearCurrentSession();
      applySession(null);
      return;
    }
    const updated = setCurrentSession(next);
    if (updated === null) {
      return;
    }
    applySession(updated);
  };

  return (
    <div style={{ minHeight: '100vh', background: '#f8fafc', color: '#0f172a' }}>
      <SessionBar session={session} onChangeSession={handleChangeSession} />
      <main style={{ maxWidth: 1080, margin: '0 auto', padding: '24px' }}>
        <Outlet key={session === null ? 'anonymous' : `${session.tenantId}:${session.role}`} />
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
