import { defineConfig } from 'vitest/config';

/**
 * vitest 配置
 * singleFork：单进程串行执行，规避 Windows 下多 worker 并发写模块缓存目录触发 EPERM。
 */
export default defineConfig({
  test: {
    pool: 'forks',
    poolOptions: {
      forks: { singleFork: true },
    },
  },
});
