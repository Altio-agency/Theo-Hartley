import path from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { alias: { '@': path.resolve(__dirname, '../web/src') } },
  test: {
    environment: 'node',
    include: ['test/**/*.test.ts'],
    globalSetup: ['test/global-setup.ts'],
    testTimeout: 30_000,
    hookTimeout: 120_000,
    fileParallelism: false,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/server.ts', 'src/db.ts'],
      reporter: ['text'],
      // The playbook asks for 80% on the critical path: booking, shop delivery, auth, and the routes that use them.
      thresholds: { 'src/services/**': { lines: 80, statements: 80 }, 'src/auth.ts': { lines: 80, statements: 80 }, 'src/routes/**': { lines: 80, statements: 80 } },
    },
    env: {
      NODE_ENV: 'test', DB_PROVIDER: 'sqlite', DATABASE_URL: 'file:../test.db', SESSION_SECRET: 'test-secret-test-secret-test-secret-123456', IP_HASH_SALT: 'test-salt-test-salt-1234',
      OWNER_EMAIL: 'owner@test.example', OWNER_PASSWORD: 'Owner-Passw0rd-Test', OWNER_NAME: 'Test Owner', SITE_ORIGIN: 'http://localhost:4200', CORS_ORIGINS: 'http://localhost:3200',
      PUBLIC_UPLOAD_DIR: 'uploads-test/public', PRIVATE_UPLOAD_DIR: 'uploads-test/private',
    },
  },
});
