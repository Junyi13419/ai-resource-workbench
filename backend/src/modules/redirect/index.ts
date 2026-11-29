import type { FastifyInstance } from 'fastify';

/**
 * 导流模块（W4：/redirect/{token} 验签、审计、失效检测、单用户/单 IP 限流）
 * 限流基线（拍板 C 类已裁决）：导流 20/min
 */
export default async function redirect(app: FastifyInstance): Promise<void> {
  app.get('/api/v1/redirect', async () => ({
    status: 'placeholder',
    module: 'redirect',
    note: 'W4 实现导流中间层',
  }));
}
