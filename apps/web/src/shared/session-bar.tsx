import { Select } from '@keel/ui';
import { ROLES, TENANTS, type Role, type Session } from '@poc/shared';
import { Link } from '@tanstack/react-router';

interface SessionBarProps {
  readonly session: Session;
  readonly onChangeSession: (next: { tenantId: string; role: Role }) => void;
}

export function SessionBar({ session, onChangeSession }: SessionBarProps) {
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
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <Select
          testId="shell.tenant-select"
          label="テナント"
          value={session.tenantId}
          options={TENANTS.map((t) => ({ value: t, label: t }))}
          onChange={(e) =>
            onChangeSession({
              tenantId: e.target.value,
              role: session.role,
            })
          }
        />
        <Select
          testId="shell.role-select"
          label="ロール"
          value={session.role}
          options={ROLES.map((r) => ({ value: r, label: r }))}
          onChange={(e) =>
            onChangeSession({
              tenantId: session.tenantId,
              role: e.target.value as Role,
            })
          }
        />
      </div>
    </header>
  );
}
