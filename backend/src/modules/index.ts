import type { FastifyInstance } from 'fastify';
import resources from './resources/index.js';
import collection from './collection/index.js';
import user from './user/index.js';
import agent from './agent/index.js';
import screen from './screen/index.js';
import redirect from './redirect/index.js';

/** 六大模块注册入口（模块化单体，接口聚合） */
export function registerModules(app: FastifyInstance): void {
  app.get('/api/v1/health', async () => ({ ok: true, time: new Date().toISOString() }));

  app.register(resources);
  app.register(collection);
  app.register(user);
  app.register(agent);
  app.register(screen);
  app.register(redirect);
}
