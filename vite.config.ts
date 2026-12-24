import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Scoped to src so tests in .claude/worktrees are not picked up.
  test: { include: ['src/**/*.test.ts'] },
});
