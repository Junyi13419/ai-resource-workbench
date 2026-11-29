import type { FastifyInstance } from 'fastify';

/** 大屏模块（W6：大屏轻量单页 /screen/stats 预聚合，一期 3–4 核心图表） */
export default async function screen(app: FastifyInstance): Promise<void> {
  app.get('/api/v1/screen', async () => ({
    status: 'placeholder',
    module: 'screen',
    note: 'W6 实现大屏统计接口',
  }));
}
