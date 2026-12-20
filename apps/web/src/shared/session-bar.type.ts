import type { Role, Session, TenantId } from '@poc/shared';

export type SessionChangePayload = {
  readonly tenantId: TenantId;
  readonly role: Role;
};

export type SessionBarProps = {
  readonly session: Session | null;
  readonly onChangeSession: (next: SessionChangePayload | null) => void;
};
