import type { FastifyInstance } from 'fastify';
import { createPgResourceStore, type ResourceStore } from './store.js';

/**
 * 资源模块（W3：资源列表/详情/筛选/搜索/标签 API）
 * 路由：
 * - GET  /api/v1/resources            多维筛选 + 排序 + 分页（默认仅 published，拍板 C-3）
 * - GET  /api/v1/resources/:id        资源详情
 * - GET  /api/v1/resources/search     关键词搜索（标题/额度摘要）
 * - GET  /api/v1/resources/tags       标签聚合 Top N
 * - GET  /api/v1/resources/semantic   pgvector 语义检索（一期 embedding 未写入时返回空）
 * 工厂模式：createResourcesPlugin 支持注入 Store，便于路由层单测（FakeStore）。
 */
export function createResourcesPlugin(store: ResourceStore) {
  return async function resources(app: FastifyInstance): Promise<void> {
    /** 列表：GET /api/v1/resources?platform=&tag=&claimMethod=&region=&status=&sort=&page=&pageSize= */
    app.get<{
      Querystring: {
        platform?: string; tag?: string; claimMethod?: string; region?: string;
        status?: string; sort?: string; page?: string; pageSize?: string;
      };
    }>('/api/v1/resources', async (req, reply) => {
      const q = req.query;
      const page = Math.max(Number(q.page ?? 1) || 1, 1);
      const pageSize = Math.min(Math.max(Number(q.pageSize ?? 20) || 20, 1), 50);

      // 枚举校验（拍板 A-1/A-2 取值集合）
      const claimMethods = ['free', 'points', 'code', 'vip'];
      if (q.claimMethod && !claimMethods.includes(q.claimMethod)) {
        return reply.code(400).send({ error: 'claimMethod 仅支持 free/points/code/vip' });
      }
      const regions = ['domestic', 'overseas'];
      if (q.region && !regions.includes(q.region)) {
        return reply.code(400).send({ error: 'region 仅支持 domestic/overseas' });
      }
      if (q.status && !['published', 'pending_review', 'rejected', 'expired', 'all'].includes(q.status)) {
        return reply.code(400).send({ error: 'status 取值非法' });
      }
      const sorts = ['newest', 'deadline', 'hot'];
      if (q.sort && !sorts.includes(q.sort)) {
        return reply.code(400).send({ error: 'sort 仅支持 newest/deadline/hot' });
      }

      const result = await store.listResources({
        platform: q.platform,
        tag: q.tag,
        claimMethod: q.claimMethod,
        region: q.region,
        status: q.status,
        sort: q.sort,
        page,
        pageSize,
      });
      return result;
    });

    /** 详情：GET /api/v1/resources/:id */
    app.get<{ Params: { id: string } }>('/api/v1/resources/:id', async (req, reply) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return reply.code(400).send({ error: '资源 id 非法' });
      }
      const resource = await store.getResource(id);
      if (!resource) {
        return reply.code(404).send({ error: '资源不存在' });
      }
      // 前台不暴露未发布资源（拍板 C-3），非 published 返回 404 语义
      if (resource.status !== 'published') {
        return reply.code(404).send({ error: '资源不存在或未发布' });
      }
      return { resource };
    });

    /** 关键词搜索：GET /api/v1/resources/search?q=&limit= */
    app.get<{ Querystring: { q?: string; limit?: string } }>('/api/v1/resources/search', async (req, reply) => {
      const q = req.query.q?.trim();
      if (!q) {
        return reply.code(400).send({ error: '搜索关键词 q 必填' });
      }
      const items = await store.searchResources(q, Number(req.query.limit ?? 20));
      return { items, keyword: q };
    });

    /** 标签聚合：GET /api/v1/resources/tags?limit= */
    app.get<{ Querystring: { limit?: string } }>('/api/v1/resources/tags', async (req) => {
      const tags = await store.listTags(Number(req.query.limit ?? 50));
      return { tags };
    });

    /** 平台列表：GET /api/v1/platforms（启用平台，前端筛选下拉） */
    app.get('/api/v1/platforms', async () => {
      const items = await store.listPlatforms();
      return { items };
    });

    /** 语义检索：GET /api/v1/resources/semantic?q=（一期 embedding 未写入，返回空并提示） */
    app.get<{ Querystring: { q?: string; limit?: string } }>('/api/v1/resources/semantic', async (req, reply) => {
      const q = req.query.q?.trim();
      if (!q) {
        return reply.code(400).send({ error: '语义查询 q 必填' });
      }
      // 一期无 embedding 生成链路：显式降级提示，接口契约先行（拍板 B-1 text-embedding-3-small）
      return reply.code(200).send({ items: [], keyword: q, note: '语义检索需 embedding 写入链路（W5+），当前降级为空' });
    });
  };
}

/** 默认入口：PG Store 注入（生产注册） */
export default function resources(app: FastifyInstance): Promise<void> {
  return createResourcesPlugin(createPgResourceStore())(app);
}
