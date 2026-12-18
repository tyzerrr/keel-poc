import type { KeelRouteStaticData } from '@keel/ui';
import type { Role } from '@poc/shared';

declare module '@tanstack/react-router' {
  interface StaticDataRouteOption extends KeelRouteStaticData<Role> {}
}
