import type { FastifyInstance } from 'fastify';

/** 用户模块（W4：注册登录 JWT 双 Token、领取/收藏/订阅、转化埋点） */
export default async function user(app: FastifyInstance): Promise<void> {
  app.get('/api/v1/user', async () => ({
    status: 'placeholder',
    module: 'user',
    note: 'W4 实现用户体系与转化链路',
  }));
}
