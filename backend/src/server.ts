import Fastify from 'fastify';
import { loadConfig } from './config/index.js';
import { registerModules } from './modules/index.js';

/**
 * 服务启动器（W1 基线）
 * 模块化单体：六大模块 + common-kernel（config / db），内部按模块分目录、接口聚合。
 */
async function main() {
  const config = loadConfig();
  const app = Fastify({
    logger: { level: config.logLevel },
  });

  registerModules(app);

  try {
    await app.listen({ port: config.server.port, host: config.server.host });
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
}

main();
