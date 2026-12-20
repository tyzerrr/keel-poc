import { Button, Modal, TextField, useAppMutation } from '@keel/ui';
import { useState } from 'react';
import { createClient, updateClient } from '../api.js';
import {
  ClientEmailSchema,
  type ClientFormModalProps,
  CompanyNameSchema,
  ContactNameSchema,
  CreateClientInputSchema,
  type UpdateClientInput,
  UpdateClientInputSchema,
} from '../clients.type.js';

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

export const ClientFormModal = ({ open, mode, client, onClose, onSaved }: ClientFormModalProps) => {
  const [companyName, setCompanyName] = useState(
    mode === 'edit' && client !== null ? client.companyName : '',
  );
  const [contactName, setContactName] = useState(
    mode === 'edit' && client !== null ? client.contactName : '',
  );
  const [email, setEmail] = useState(mode === 'edit' && client !== null ? client.email : '');
  const [companyNameError, setCompanyNameError] = useState<string | undefined>(undefined);
  const [contactNameError, setContactNameError] = useState<string | undefined>(undefined);
  const [emailError, setEmailError] = useState<string | undefined>(undefined);

  const createMutation = useAppMutation({
    mutationFn: createClient,
    successMessage: '取引先を登録しました',
    onSuccess: () => {
      onSaved();
    },
  });
  const updateMutation = useAppMutation({
    mutationFn: (input: UpdateClientInput) =>
      client === null
        ? createClient({
            companyName: input.companyName,
            contactName: input.contactName,
            email: input.email,
          })
        : updateClient(client.id, input),
    successMessage: '取引先を更新しました',
    onSuccess: () => {
      onSaved();
    },
  });

  const activeMutation = mode === 'create' ? createMutation : updateMutation;
  const pending = activeMutation.state.kind === 'pending';
  const conflictMessage =
    activeMutation.state.kind === 'error' &&
    activeMutation.state.error.kind === 'ApiError' &&
    (activeMutation.state.error.status === 409 || activeMutation.state.error.code === 'ABORTED')
      ? activeMutation.state.error.message
      : undefined;

  const handleClose = () => {
    setCompanyNameError(undefined);
    setContactNameError(undefined);
    setEmailError(undefined);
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
    if (mode === 'create') {
      const parsed = CreateClientInputSchema.safeParse({ companyName, contactName, email });
      if (!parsed.success) {
        return;
      }
      createMutation.mutate(parsed.data);
      return;
    }
    if (client === null) {
      return;
    }
    const parsed = UpdateClientInputSchema.safeParse({
      version: client.version,
      companyName,
      contactName,
      email,
    });
    if (!parsed.success) {
      return;
    }
    updateMutation.mutate(parsed.data);
  };

  return (
    <Modal
      testId="clients.form-modal"
      open={open}
      title={mode === 'create' ? '取引先を登録' : '取引先を編集'}
      onClose={handleClose}
    >
      <div style={{ display: 'grid', gap: 16 }}>
        {conflictMessage !== undefined ? (
          <p role="alert" data-testid="clients.form-conflict">
            {conflictMessage}
          </p>
        ) : null}
        <TextField
          testId="clients.form-company-name"
          label="会社名"
          value={companyName}
          onChange={(event) => setCompanyName(event.target.value)}
          error={companyNameError ?? activeMutation.fieldErrors.get('companyName')}
        />
        <TextField
          testId="clients.form-contact-name"
          label="担当者名"
          value={contactName}
          onChange={(event) => setContactName(event.target.value)}
          error={contactNameError ?? activeMutation.fieldErrors.get('contactName')}
        />
        <TextField
          testId="clients.form-email"
          label="メールアドレス"
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          error={emailError ?? activeMutation.fieldErrors.get('email')}
        />
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <Button testId="clients.form-cancel-btn" variant="secondary" onClick={handleClose}>
            キャンセル
          </Button>
          <Button testId="clients.form-submit-btn" loading={pending} onClick={handleSubmit}>
            {mode === 'create' ? '登録' : '保存'}
          </Button>
        </div>
      </div>
    </Modal>
  );
};
