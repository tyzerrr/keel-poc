import { createKeelTest } from '@keel/e2e';
import { test as base, expect } from '@playwright/test';

export const test = createKeelTest(base, expect);
export { expect };
