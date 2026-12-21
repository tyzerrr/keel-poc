import { createFileRoute } from '@tanstack/react-router';
import { ClientsPage } from '../../features/clients/pages/ClientsPage.tsx';

export const Route = createFileRoute('/clients/')({
  staticData: {
    featureId: 'clients.list',
    title: '取引先一覧',
    allowedRoles: ['admin', 'accounting', 'viewer'],
    seedScenario: 'default',
  },
  component: ClientsPage,
});
