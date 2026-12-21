import { type ApiError, Button, Modal, TextField, useAppMutation } from '@keel/ui';
import { skipToken, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { createClient, fetchClientById, updateClient } from '../api.ts';
import {
  type Client,
  ClientEmailSchema,
  type ClientFormModalProps,
  type ClientId,
  type ClientVersion,
  CompanyNameSchema,
  ContactNameSchema,
  type CreateClientInput,
  CreateClientInputSchema,
  type UpdateClientInput,
  UpdateClientInputSchema,
} from '../clients.type.ts';

const describeCompanyNameError = (value: string): string | undefined =>
  CompanyNameSchema.safeParse(value).success
    ? undefined
    : '会社名は1文字以上200文字以内で入力してください';

const describeContactNameError = (value: string): string | undefined =>
  ContactNameSchema.safeParse(value).success
    ? undefined
    : '担当者名は1文字以上100文字以内で入力してください';

const describeEmailError = (value: string): string | undefined => {
  if (value.trim().length === 0) {
    return 'メールアドレスを入力してください';
  }
  return ClientEmailSchema.safeParse(value).success
    ? undefined
    : 'メールアドレスの形式が正しくありません';
};

const describeApiError = (error: ApiError): string => {
  if (error.kind === 'ApiError' && error.code === 'UNAUTHENTICATED') {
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

export const ClientFormModal = ({ state, onClose, onSaved }: ClientFormModalProps) => {
  const queryClient = useQueryClient();
  const open = state.kind !== 'closed';
  const [companyName, setCompanyName] = useState(
    state.kind === 'edit' ? state.client.companyName : '',
  );
  const [contactName, setContactName] = useState(
    state.kind === 'edit' ? state.client.contactName : '',
  );
  const [email, setEmail] = useState(state.kind === 'edit' ? state.client.email : '');
  const [baseVersion, setBaseVersion] = useState<ClientVersion | null>(
    state.kind === 'edit' ? state.client.version : null,
  );
  const [companyNameError, setCompanyNameError] = useState<string | undefined>(undefined);
  const [contactNameError, setContactNameError] = useState<string | undefined>(undefined);
  const [emailError, setEmailError] = useState<string | undefined>(undefined);
  const [reloadErrorMessage, setReloadErrorMessage] = useState<string | undefined>(undefined);
  const [conflictDismissed, setConflictDismissed] = useState(false);

  const detailQuery = useQuery({
    queryKey: ['clients', 'detail', state.kind === 'edit' ? state.client.id : null],
    queryFn: state.kind === 'edit' ? async () => fetchClientById(state.client.id) : skipToken,
  });

  const createMutation = useAppMutation({
    mutationFn: (input: CreateClientInput, { idempotencyKey }) =>
      createClient(input, idempotencyKey),
    successMessage: '取引先を登録しました',
    onSuccess: () => {
      onSaved();
    },
  });
  const updateMutation = useAppMutation({
    mutationFn: (
      payload: { readonly id: ClientId; readonly input: UpdateClientInput },
      { idempotencyKey },
    ) => updateClient(payload.id, payload.input, idempotencyKey),
    successMessage: '取引先を更新しました',
    onSuccess: () => {
      onSaved();
    },
    onError: (error) => {
      if (error.kind === 'ApiError' && error.code === 'ABORTED') {
        void queryClient.invalidateQueries({ queryKey: ['clients'] });
      }
    },
  });

  const activeMutation = state.kind === 'create' ? createMutation : updateMutation;
  const pending = activeMutation.state.kind === 'pending';
  const conflictMessage =
    !conflictDismissed &&
    activeMutation.state.kind === 'error' &&
    activeMutation.state.error.kind === 'ApiError' &&
    activeMutation.state.error.code === 'ABORTED'
      ? activeMutation.state.error.message
      : undefined;

  const resetIdempotencyKeys = () => {
    createMutation.resetIdempotencyKey();
    updateMutation.resetIdempotencyKey();
  };

  const applyLatestClient = (latest: Client) => {
    setCompanyName(latest.companyName);
    setContactName(latest.contactName);
    setEmail(latest.email);
    setBaseVersion(latest.version);
    setCompanyNameError(undefined);
    setContactNameError(undefined);
    setEmailError(undefined);
    updateMutation.clearFieldErrors();
    updateMutation.resetIdempotencyKey();
  };

  const resetSubmitAlerts = () => {
    setReloadErrorMessage(undefined);
    setConflictDismissed(false);
  };

  const handleReloadLatest = async () => {
    const result = await detailQuery.refetch();
    if (result.data === undefined) {
      setReloadErrorMessage('最新の内容を読み込めませんでした');
      return;
    }
    result.data.match(
      (latest) => {
        applyLatestClient(latest);
        setReloadErrorMessage(undefined);
        setConflictDismissed(true);
      },
      (error) => {
        setReloadErrorMessage(describeApiError(error));
      },
    );
  };

  const handleClose = () => {
    setCompanyNameError(undefined);
    setContactNameError(undefined);
    setEmailError(undefined);
    resetSubmitAlerts();
    resetIdempotencyKeys();
    createMutation.clearFieldErrors();
    updateMutation.clearFieldErrors();
    onClose();
  };

  const handleSubmit = () => {
    const nextCompanyNameError = describeCompanyNameError(companyName);
    const nextContactNameError = describeContactNameError(contactName);
    const nextEmailError = describeEmailError(email);
    setCompanyNameError(nextCompanyNameError);
    setContactNameError(nextContactNameError);
    setEmailError(nextEmailError);
    if (
      nextCompanyNameError !== undefined ||
      nextContactNameError !== undefined ||
      nextEmailError !== undefined
    ) {
      return;
    }
    if (state.kind === 'create') {
      const parsed = CreateClientInputSchema.safeParse({ companyName, contactName, email });
      if (!parsed.success) {
        return;
      }
      resetSubmitAlerts();
      createMutation.mutate(parsed.data);
      return;
    }
    if (state.kind !== 'edit') {
      return;
    }
    const parsed = UpdateClientInputSchema.safeParse({
      version: baseVersion ?? state.client.version,
      companyName,
      contactName,
      email,
    });
    if (!parsed.success) {
      return;
    }
    resetSubmitAlerts();
    updateMutation.mutate({ id: state.client.id, input: parsed.data });
  };

  return (
    <Modal
      testId="clients.form-modal"
      open={open}
      title={state.kind === 'create' ? '取引先を登録' : '取引先を編集'}
      onClose={handleClose}
    >
      <div style={{ display: 'grid', gap: 16 }}>
        {conflictMessage !== undefined || reloadErrorMessage !== undefined ? (
          <div style={{ display: 'grid', gap: 8 }}>
            {conflictMessage !== undefined ? (
              <p role="alert" data-testid="clients.form-conflict">
                {conflictMessage}
              </p>
            ) : null}
            {reloadErrorMessage !== undefined ? (
              <p role="alert" data-testid="clients.form-reload-error">
                {reloadErrorMessage}
              </p>
            ) : null}
            {state.kind === 'edit' && conflictMessage !== undefined ? (
              <Button
                testId="clients.form-reload-btn"
                variant="secondary"
                loading={detailQuery.isFetching}
                onClick={handleReloadLatest}
              >
                最新の内容を読み込む
              </Button>
            ) : null}
          </div>
        ) : null}
        <TextField
          testId="clients.form-company-name"
          label="会社名"
          value={companyName}
          onChange={(event) => {
            resetIdempotencyKeys();
            setCompanyName(event.target.value);
          }}
          error={companyNameError ?? activeMutation.fieldErrors.get('companyName')}
        />
        <TextField
          testId="clients.form-contact-name"
          label="担当者名"
          value={contactName}
          onChange={(event) => {
            resetIdempotencyKeys();
            setContactName(event.target.value);
          }}
          error={contactNameError ?? activeMutation.fieldErrors.get('contactName')}
        />
        <TextField
          testId="clients.form-email"
          label="メールアドレス"
          type="email"
          value={email}
          onChange={(event) => {
            resetIdempotencyKeys();
            setEmail(event.target.value);
          }}
          error={emailError ?? activeMutation.fieldErrors.get('email')}
        />
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <Button testId="clients.form-cancel-btn" variant="secondary" onClick={handleClose}>
            キャンセル
          </Button>
          <Button testId="clients.form-submit-btn" loading={pending} onClick={handleSubmit}>
            {state.kind === 'create' ? '登録' : '保存'}
          </Button>
        </div>
      </div>
    </Modal>
  );
};
