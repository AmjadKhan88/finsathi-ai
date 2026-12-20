import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/tests/**/*.test.ts'],
    restoreMocks: true,
    env: {
      NODE_ENV: 'test',
      LOG_LEVEL: 'silent',
      CLIENT_ORIGIN: 'http://localhost:3000',
      JWT_ACCESS_SECRET: 'test-only-access-secret-0123456789abcdef0123456789abcdef',
    },
  },
});
