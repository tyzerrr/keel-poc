import { describe, expect, expectTypeOf, it } from 'vitest';
import {
  HealthResponseSchema,
  MeResponseSchema,
  QaRunIdValueSchema,
  ROLES,
  RoleSchema,
  SessionSchema,
  type TenantId,
  type UserId,
} from './index.js';

describe('@poc/shared schemas', () => {
  it('TenantId と UserId はブランド型として互いに代入できない', () => {
    expectTypeOf<TenantId>().not.toExtend<UserId>();
    expectTypeOf<UserId>().not.toExtend<TenantId>();
    expectTypeOf<string>().not.toExtend<TenantId>();
    expectTypeOf<string>().not.toExtend<UserId>();
  });

  it('SessionSchema は正当なセッションを受理し空文字・不正ロール・未知キーを拒否する', () => {
    expect(ROLES).toEqual(['admin', 'accounting', 'viewer']);
    expect(RoleSchema.safeParse('admin').success).toBe(true);
    expect(RoleSchema.safeParse('superadmin').success).toBe(false);

    const valid = SessionSchema.safeParse({
      tenantId: 't_001',
      userId: 'u_001',
      role: 'accounting',
    });
    expect(valid.success).toBe(true);

    expect(SessionSchema.safeParse({ tenantId: '', userId: 'u_001', role: 'admin' }).success).toBe(
      false,
    );
    expect(SessionSchema.safeParse({ tenantId: 't_001', userId: '', role: 'admin' }).success).toBe(
      false,
    );
    expect(
      SessionSchema.safeParse({
        tenantId: 't_001',
        userId: 'u_001',
        role: 'admin',
        extra: true,
      }).success,
    ).toBe(false);
  });

  it('HealthResponseSchema は ok: true と安全な runId のみ受理し空文字や CRLF を拒否する', () => {
    expect(
      HealthResponseSchema.safeParse({ ok: true, service: 'poc-api', runId: null }).success,
    ).toBe(true);
    expect(
      HealthResponseSchema.safeParse({ ok: true, service: 'poc-api', runId: 'qr_2026_abc' })
        .success,
    ).toBe(true);
    expect(
      HealthResponseSchema.safeParse({ ok: false, service: 'poc-api', runId: null }).success,
    ).toBe(false);
    expect(
      HealthResponseSchema.safeParse({ ok: true, service: 'poc-api', runId: '' }).success,
    ).toBe(false);
    expect(QaRunIdValueSchema.safeParse('run\r\ninjected').success).toBe(false);
    expect(
      HealthResponseSchema.safeParse({
        ok: true,
        service: 'poc-api',
        runId: null,
        extra: 1,
      }).success,
    ).toBe(false);
  });

  it('MeResponseSchema は厳密な session ラッパーを検証する', () => {
    expect(
      MeResponseSchema.safeParse({
        session: { tenantId: 't_001', userId: 'u_001', role: 'viewer' },
      }).success,
    ).toBe(true);
    expect(
      MeResponseSchema.safeParse({
        session: { tenantId: 't_001', userId: 'u_001', role: 'viewer' },
        extra: 'bad',
      }).success,
    ).toBe(false);
  });
});
