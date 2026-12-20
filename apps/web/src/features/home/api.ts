import type { ApiError } from '@keel/ui';
import { type MeResponse, MeResponseSchema } from '@poc/shared';
import type { ResultAsync } from 'neverthrow';
import { apiFetch } from '../../shared/api-client.js';

export const fetchCurrentMe = (): ResultAsync<MeResponse, ApiError> =>
  apiFetch('/api/me', MeResponseSchema);
