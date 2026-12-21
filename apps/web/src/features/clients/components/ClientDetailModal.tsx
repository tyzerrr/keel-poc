import { Button, DateTime, Modal, parseIsoDateTime, useAppMutation } from '@keel/ui';
import { skipToken, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { deleteClient, fetchClientById } from '../api.ts';
import type { Client, ClientDetailModalProps } from '../clients.type.ts';

const parseDateTimeValue = (value: string) =>
  parseIsoDateTime(value).match(
    (parsed) => parsed,
    () => null,
  );

export const ClientDetailModal = ({
  state,
  canMutate,
  onClose,
  onEdit,
  onDeleted,
}: ClientDetailModalProps) => {
  const queryClient = useQueryClient();
  const open = state.kind === 'open';
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const detailQuery = useQuery({
    queryKey: ['clients', 'detail', state.kind === 'open' ? state.clientId : null],
    queryFn: state.kind === 'open' ? async () => fetchClientById(state.clientId) : skipToken,
  });

  const deleteMutation = useAppMutation({
    mutationFn: (target: Client, { idempotencyKey }) =>
      deleteClient(target.id, target.version, idempotencyKey),
    successMessage: '取引先を削除しました',
    onSuccess: () => {
      onDeleted();
    },
    onError: (error) => {
      if (error.kind === 'ApiError' && error.code === 'ABORTED') {
        deleteMutation.resetIdempotencyKey();
        setConfirmingDelete(false);
        void queryClient.invalidateQueries({ queryKey: ['clients'] });
      }
    },
  });

  const client =
    detailQuery.data === undefined
      ? null
      : detailQuery.data.match(
          (value) => value,
          () => null,
        );

  const conflictMessage =
    deleteMutation.state.kind === 'error' &&
    deleteMutation.state.error.kind === 'ApiError' &&
    deleteMutation.state.error.code === 'ABORTED'
      ? deleteMutation.state.error.message
      : undefined;

  const handleClose = () => {
    setConfirmingDelete(false);
    deleteMutation.clearFieldErrors();
    deleteMutation.resetIdempotencyKey();
    onClose();
  };

  const handleDelete = () => {
    if (client === null || deleteMutation.state.kind === 'pending') {
      return;
    }
    deleteMutation.mutate(client);
  };

  return (
    <Modal testId="clients.detail-modal" open={open} title="取引先詳細" onClose={handleClose}>
      {detailQuery.isPending ? <p>読み込み中...</p> : null}
      {detailQuery.data !== undefined
        ? detailQuery.data.match(
            () => null,
            () => <p role="alert">取引先の取得に失敗しました</p>,
          )
        : null}
      {client !== null ? (
        <div style={{ display: 'grid', gap: 12 }}>
          {conflictMessage !== undefined ? (
            <p role="alert" data-testid="clients.detail-conflict">
              {conflictMessage}
            </p>
          ) : null}
          <p>
            会社名: <span data-testid="clients.detail-company-name">{client.companyName}</span>
          </p>
          <p>
            担当者名: <span data-testid="clients.detail-contact-name">{client.contactName}</span>
          </p>
          <p>
            メールアドレス: <span data-testid="clients.detail-email">{client.email}</span>
          </p>
          <p>
            作成日時:{' '}
            <DateTime
              testId="clients.detail-created-at"
              value={parseDateTimeValue(client.createdAt)}
            />
          </p>
          <p>
            更新日時:{' '}
            <DateTime
              testId="clients.detail-updated-at"
              value={parseDateTimeValue(client.updatedAt)}
            />
          </p>
          {canMutate ? (
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, flexWrap: 'wrap' }}>
              {confirmingDelete ? (
                <>
                  <p>この取引先を削除しますか？</p>
                  <Button
                    testId="clients.detail-delete-cancel-btn"
                    variant="secondary"
                    onClick={() => setConfirmingDelete(false)}
                  >
                    戻る
                  </Button>
                  <Button
                    testId="clients.detail-delete-confirm-btn"
                    variant="danger"
                    loading={deleteMutation.state.kind === 'pending'}
                    onClick={handleDelete}
                  >
                    削除する
                  </Button>
                </>
              ) : (
                <>
                  <Button
                    testId="clients.detail-edit-btn"
                    variant="secondary"
                    onClick={() => onEdit(client)}
                  >
                    編集
                  </Button>
                  <Button
                    testId="clients.detail-delete-btn"
                    variant="danger"
                    onClick={() => {
                      deleteMutation.resetIdempotencyKey();
                      setConfirmingDelete(true);
                    }}
                  >
                    削除
                  </Button>
                </>
              )}
            </div>
          ) : null}
        </div>
      ) : null}
    </Modal>
  );
};
