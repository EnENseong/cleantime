import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      // 화면 컴포넌트는 브라우저로 검증하고, 단위 테스트는 날짜·일정·상태 로직(.ts)을 측정한다
      include: ['src/lib/**/*.ts', 'src/data/**/*.ts', 'src/state/**/*.ts'],
      exclude: ['**/*.test.ts'],
    },
  },
});
