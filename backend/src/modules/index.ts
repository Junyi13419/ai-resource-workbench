import type { FastifyInstance } from 'fastify';
import resources from './resources/index.js';
import collection from './collection/index.js';
import user from './user/index.js';
import agent from './agent/index.js';
import screen from './screen/index.js';
import redirect from './redirect/index.js';
import software from './software/index.js';
import { createAdminPlugin } from './admin/index.js';
import { createPgAdminStore } from './admin/store.js';
import { query } from '../db/pool.js';

/**
 * 六大业务模块 + 后台管理模块注册入口（模块化单体，接口聚合）
 * admin 模块需 adminToken（env ADMIN_TOKEN）鉴权，一期简化整体 503/401。
 */
export function registerModules(app: FastifyInstance, adminToken = ''): void {
  // 健康检查（W7 可观测性）：进程存活 + 数据库连通性，供探针与监控使用
  app.get('/api/v1/health', async (_req, reply) => {
    let db: 'ok' | 'down';
    try {
      await query('SELECT 1');
      db = 'ok';
    } catch {
      db = 'down';
    }
    const code = db === 'ok' ? 200 : 503;
    return reply.code(code).send({
      ok: db === 'ok',
      time: new Date().toISOString(),
      db,
    });
  });

  app.register(resources);
  app.register(collection);
  app.register(user);
  app.register(agent);
  app.register(screen);
  app.register(redirect);
  app.register(software);
  app.register(createAdminPlugin(createPgAdminStore(), adminToken));
}
