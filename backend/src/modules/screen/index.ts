import type { FastifyInstance } from 'fastify';
import { createPgScreenStore, type ScreenStore } from './store.js';

/**
 * 大屏模块（W6：大屏轻量单页 /screen 预聚合接口）
 * 路由：
 * - GET /api/v1/screen/stats  核心指标 + 近 N 天趋势 + 平台/领取方式/标签分布
 * 工厂模式：createScreenPlugin 支持注入 Store，便于路由层单测（FakeStore）。
 */
export function createScreenPlugin(store: ScreenStore) {
  return async function screen(app: FastifyInstance): Promise<void> {
    /** 大屏统计：GET /api/v1/screen/stats?days=7（1-30，默认 7） */
    app.get<{ Querystring: { days?: string } }>('/api/v1/screen/stats', async (req, reply) => {
      const days = Number(req.query.days ?? 7);
      if (!Number.isInteger(days) || days < 1 || days > 30) {
        return reply.code(400).send({ error: 'days 取值范围 1-30' });
      }
      const stats = await store.getStats(days);
      return stats;
    });
  };
}

/** 默认入口：PG Store 注入（生产注册） */
export default function screen(app: FastifyInstance): Promise<void> {
  return createScreenPlugin(createPgScreenStore())(app);
}
