import type { FastifyInstance } from 'fastify';

/**
 * 采集模块（W2：采集框架——L1 接口直采适配器、任务调度、重试退避、指纹去重）
 * 采集三级兜底 L1 接口直采 → L2 cheerio → L3 Playwright（W2–W3）
 */
export default async function collection(app: FastifyInstance): Promise<void> {
  app.get('/api/v1/collect', async () => ({
    status: 'placeholder',
    module: 'collection',
    note: 'W2 实现采集任务管理与调度',
  }));
}
