import type { FastifyInstance } from 'fastify';

/** 资源模块（W3：资源列表/详情/筛选 API，统一查询构造器 + 多维筛选缓存三级） */
export default async function resources(app: FastifyInstance): Promise<void> {
  app.get('/api/v1/resources', async () => ({
    status: 'placeholder',
    module: 'resources',
    note: 'W3 实现资源列表/详情/筛选',
  }));
}
