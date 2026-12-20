import { DEFAULT_PAGE_LIMIT, type PageNumber } from '@keel/runtime/pagination';
import {
  type ApiError,
  Button,
  DateTime,
  newNetworkError,
  parseIsoDateTime,
  Table,
  TextField,
} from '@keel/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { errAsync } from 'neverthrow';
import { useState } from 'react';
import { fetchClients, fetchCurrentSessionMe } from '../api.js';
import {
  type Client,
  type ClientFormMode,
  type ClientId,
  ClientListQuerySchema,
  ClientSearchQuerySchema,
} from '../clients.type.js';
import { ClientDetailModal } from '../components/ClientDetailModal.js';
import { ClientFormModal } from '../components/ClientFormModal.js';

const describeApiError = (error: ApiError): string => {
  if (error.kind === 'ApiError' && error.status === 401) {
    return '認証が必要です';
  }
  switch (error.kind) {
    case 'ApiError':
      return error.message;
    case 'UnexpectedResponse':
      return `HTTP ${error.status}`;
    case 'NetworkError':
      return 'ネットワークエラー';
  }
};

const parseDateTimeValue = (value: string) =>
  parseIsoDateTime(value).match(
    (parsed) => parsed,
    () => null,
  );

const parseListQuery = (page: number, q: string) =>
  ClientListQuerySchema.safeParse({
    page,
    limit: DEFAULT_PAGE_LIMIT,
    q,
  });

export const ClientsPage = () => {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [draftQuery, setDraftQuery] = useState('');
  const [appliedQuery, setAppliedQuery] = useState('');
  const [searchError, setSearchError] = useState<string | undefined>(undefined);
  const [formOpen, setFormOpen] = useState(false);
  const [formMode, setFormMode] = useState<ClientFormMode>('create');
  const [editingClient, setEditingClient] = useState<Client | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailClientId, setDetailClientId] = useState<ClientId | null>(null);

  const meQuery = useQuery({
    queryKey: ['me'],
    queryFn: async () => fetchCurrentSessionMe(),
  });

  const sessionRole =
    meQuery.data === undefined
      ? null
      : meQuery.data.match(
          (data) => data.session.role,
          () => null,
        );
  const canMutate = sessionRole === 'admin' || sessionRole === 'accounting';
  const meError =
    meQuery.data === undefined
      ? undefined
      : meQuery.data.match(
          () => undefined,
          (error) => describeApiError(error),
        );

  const clientsQuery = useQuery({
    queryKey: ['clients', page, appliedQuery],
    queryFn: async () => {
      const parsed = parseListQuery(page, appliedQuery);
      if (parsed.success) {
        return fetchClients(parsed.data);
      }
      const fallback = parseListQuery(1, '');
      if (fallback.success) {
        return fetchClients(fallback.data);
      }
      return errAsync(newNetworkError());
    },
    enabled: meError === undefined && !meQuery.isPending,
  });

  const refreshClients = () => {
    void queryClient.invalidateQueries({ queryKey: ['clients'] });
  };

  const handleSearch = () => {
    const parsed = ClientSearchQuerySchema.safeParse(draftQuery);
    if (!parsed.success) {
      setSearchError('検索語は200文字以内で入力してください');
      return;
    }
    setSearchError(undefined);
    setAppliedQuery(parsed.data);
    setPage(1);
  };

  const handleClearSearch = () => {
    setDraftQuery('');
    setAppliedQuery('');
    setSearchError(undefined);
    setPage(1);
  };

  const handlePageChange = (nextPage: PageNumber) => {
    setPage(nextPage);
  };

  const listed =
    clientsQuery.data === undefined
      ? null
      : clientsQuery.data.match(
          (data) => data,
          () => null,
        );
  const listError =
    clientsQuery.data === undefined
      ? undefined
      : clientsQuery.data.match(
          () => undefined,
          (error) => describeApiError(error),
        );

  return (
    <section
      style={{
        background: '#ffffff',
        border: '1px solid #cbd5e1',
        borderRadius: 8,
        padding: 24,
        display: 'grid',
        gap: 16,
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 12,
          flexWrap: 'wrap',
        }}
      >
        <h1 style={{ margin: 0 }}>取引先一覧</h1>
        {canMutate ? (
          <Button
            testId="clients.create-btn"
            onClick={() => {
              setFormMode('create');
              setEditingClient(null);
              setFormOpen(true);
            }}
          >
            取引先を登録
          </Button>
        ) : null}
      </div>
      {meQuery.isPending ? <p>認証状態を確認しています...</p> : null}
      {meError !== undefined ? (
        <p role="alert" data-testid="clients.auth-error">
          {meError}
        </p>
      ) : null}
      {meError === undefined && !meQuery.isPending ? (
        <>
          <div
            style={{
              display: 'flex',
              gap: 8,
              alignItems: 'flex-end',
              flexWrap: 'wrap',
            }}
          >
            <div style={{ flex: '1 1 240px' }}>
              <TextField
                testId="clients.search-input"
                label="会社名で検索"
                value={draftQuery}
                onChange={(event) => setDraftQuery(event.target.value)}
                error={searchError}
              />
            </div>
            <Button testId="clients.search-btn" onClick={handleSearch}>
              検索
            </Button>
            <Button
              testId="clients.search-clear-btn"
              variant="secondary"
              onClick={handleClearSearch}
            >
              クリア
            </Button>
          </div>
          {listError !== undefined ? (
            <p role="alert" data-testid="clients.list-error">
              {listError}
            </p>
          ) : null}
          {listed !== null ? (
            <Table
              testId="clients.table"
              columns={[
                {
                  key: 'companyName',
                  header: '会社名',
                  render: (row) => row.companyName,
                },
                {
                  key: 'contactName',
                  header: '担当者名',
                  render: (row) => row.contactName,
                },
                {
                  key: 'email',
                  header: 'メールアドレス',
                  render: (row) => row.email,
                },
                {
                  key: 'updatedAt',
                  header: '更新日時',
                  render: (row) => (
                    <DateTime
                      testId="clients.row-updated-at"
                      value={parseDateTimeValue(row.updatedAt)}
                    />
                  ),
                },
                {
                  key: 'actions',
                  header: '操作',
                  render: (row) => (
                    <Button
                      testId="clients.row-detail-btn"
                      variant="secondary"
                      onClick={() => {
                        setDetailClientId(row.id);
                        setDetailOpen(true);
                      }}
                    >
                      詳細
                    </Button>
                  ),
                },
              ]}
              rows={listed.items}
              getRowKey={(row) => row.id}
              pagination={listed.pagination}
              onPageChange={handlePageChange}
              emptyMessage="取引先がありません"
            />
          ) : clientsQuery.isPending ? (
            <p>取引先を読み込んでいます...</p>
          ) : null}
        </>
      ) : null}
      <ClientFormModal
        key={formOpen ? `form-${formMode}-${editingClient?.id ?? 'create'}` : 'form-closed'}
        open={formOpen}
        mode={formMode}
        client={editingClient}
        onClose={() => setFormOpen(false)}
        onSaved={() => {
          setFormOpen(false);
          refreshClients();
        }}
      />
      <ClientDetailModal
        key={detailOpen ? `detail-${detailClientId ?? 'none'}` : 'detail-closed'}
        open={detailOpen}
        clientId={detailClientId}
        canMutate={canMutate}
        onClose={() => setDetailOpen(false)}
        onEdit={(client) => {
          setDetailOpen(false);
          setFormMode('edit');
          setEditingClient(client);
          setFormOpen(true);
        }}
        onDeleted={() => {
          setDetailOpen(false);
          refreshClients();
        }}
      />
    </section>
  );
};
