import Fastify from 'fastify';
import { loadConfig } from './config/index.js';
import { registerModules } from './modules/index.js';
import { registerObservability } from './common/observability.js';
import { startScheduler, stopScheduler, type SchedulerHandle } from './modules/collection/scheduler.js';
import { registerPlatformChains } from './modules/collection/adapters/register-platforms.js';
import { closePool, query } from './db/pool.js';

/**
 * 服务启动器（W2：接入采集调度器与优雅退出；W3：注册一期 15 家平台采集链）
 * 模块化单体：六大模块 + common-kernel（config / db / common），内部按模块分目录、接口聚合。
 */
async function main() {
  const config = loadConfig();
  const app = Fastify({
    logger: { level: config.logLevel },
    // 导流 Token 作为路径参数（base64url 载荷 + HMAC 签名），超过默认 100 上限；
    // Fastify 5 推荐经 routerOptions 传入（v6 将移除顶层 maxParamLength）。
    routerOptions: { maxParamLength: 256 },
  });

  // 一期 15 家真实平台采集链注册（W3）：显式注册链，自检与采集解析均可见
  const registered = registerPlatformChains();
  app.log.info({ platforms: registered }, '平台采集链注册完成');

  // 平台采集链注册后：可观测性钩子（访问日志/错误日志/指标）
  registerObservability(app);

  registerModules(app, config.admin.token);

  // 采集调度器：服务启动即拉起，按配置间隔轮询到期任务
  const scheduler = startScheduler(app.log);

  // 优雅退出：停止调度 → 关闭连接池
  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    app.log.info({ signal }, '收到退出信号，开始优雅关闭');
    stopScheduler(scheduler);
    try {
      await app.close();
      await closePool();
    } finally {
      process.exit(0);
    }
  };
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));

  try {
    await app.listen({ port: config.server.port, host: config.server.host });
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
}

main();
