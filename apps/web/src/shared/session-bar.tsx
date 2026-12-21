import { Select, type SelectOption } from '@keel/ui';
import { ROLES, type Role, RoleSchema, TenantIdSchema } from '@poc/shared';
import { Link } from '@tanstack/react-router';
import { QA_TENANT_OPTIONS } from './qa-auth.ts';
import { QaTenantOptionSchema, type TenantSelectValue } from './qa-auth.type.ts';
import type { SessionBarProps } from './session-bar.type.ts';

const TENANT_SELECT_OPTIONS: readonly SelectOption<TenantSelectValue>[] = [
  { value: '', label: '未選択' },
  ...QA_TENANT_OPTIONS.map(
    (tenant): SelectOption<TenantSelectValue> => ({
      value: tenant,
      label: tenant,
    }),
  ),
];

const ROLE_SELECT_OPTIONS: readonly SelectOption<Role>[] = ROLES.map((role) => ({
  value: role,
  label: role,
}));

export const SessionBar = ({ session, onChangeSession }: SessionBarProps) => {
  const parsedCurrentTenant =
    session === null ? null : QaTenantOptionSchema.safeParse(session.tenantId);
  const activeTenant: TenantSelectValue =
    parsedCurrentTenant !== null && parsedCurrentTenant.success ? parsedCurrentTenant.data : '';
  const activeRole = session?.role ?? ROLES[0];

  return (
    <header
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '12px 24px',
        background: '#ffffff',
        borderBottom: '1px solid #cbd5e1',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
        <Link to="/" style={{ fontWeight: 700, textDecoration: 'none', color: '#0f172a' }}>
          PoC Invoice
        </Link>
        <nav style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <Link
            to="/"
            data-testid="shell.nav-home"
            style={{ textDecoration: 'none', color: '#0f172a' }}
          >
            ホーム
          </Link>
          <Link
            to="/clients"
            data-testid="shell.nav-clients"
            style={{ textDecoration: 'none', color: '#0f172a' }}
          >
            取引先一覧
          </Link>
        </nav>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <Select
          testId="shell.tenant-select"
          label="テナント"
          value={activeTenant}
          options={TENANT_SELECT_OPTIONS}
          onChange={(e) => {
            if (e.target.value === '') {
              onChangeSession(null);
              return;
            }
            const parsedTenant = TenantIdSchema.safeParse(e.target.value);
            if (parsedTenant.success) {
              onChangeSession({
                tenantId: parsedTenant.data,
                role: activeRole,
              });
            }
          }}
        />
        <Select
          testId="shell.role-select"
          label="ロール"
          value={activeRole}
          options={ROLE_SELECT_OPTIONS}
          onChange={(e) => {
            const parsedRole = RoleSchema.safeParse(e.target.value);
            if (parsedRole.success && session !== null) {
              onChangeSession({
                tenantId: session.tenantId,
                role: parsedRole.data,
              });
            }
          }}
        />
      </div>
    </header>
  );
};
