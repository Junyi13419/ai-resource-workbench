import Fastify from 'fastify';
import { describe, expect, it, vi } from 'vitest';
import { createResourcesPlugin } from './index.js';
import type { ResourceStore } from './store.js';

/** FakeStore：验证路由参数校验与 Store 调用透传 */
function createFakeStore(): ResourceStore & { listCalls: unknown[] } {
  const listCalls: unknown[] = [];
  return {
    listCalls,
    async listResources(q) {
      listCalls.push(q);
      return { items: [], total: 0, page: q.page, pageSize: q.pageSize };
    },
    async getResource() {
      return null;
    },
    async searchResources() {
      return [];
    },
    async semanticSearch() {
      return [];
    },
    async listTags() {
      return [{ tag: 'llm', count: 3 }];
    },
    async listPlatforms() {
      return [{ id: 1, name: 'DeepSeek', kind: 'llm_token' }];
    },
  };
}

async function buildApp(store: ResourceStore) {
  const app = Fastify();
  await app.register(createResourcesPlugin(store));
  await app.ready();
  return app;
}

describe('resources 路由（W3 资源服务）', () => {
  it('GET /api/v1/resources 默认参数透传 Store', async () => {
    const store = createFakeStore();
    const app = await buildApp(store);

    const res = await app.inject({ method: 'GET', url: '/api/v1/resources' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.total).toBe(0);
    expect(store.listCalls).toHaveLength(1);
    expect(store.listCalls[0]).toMatchObject({ page: 1, pageSize: 20, status: undefined });
  });

  it('非法枚举参数返回 400（拍板 A-1/A-2 取值集合）', async () => {
    const store = createFakeStore();
    const app = await buildApp(store);

    const badClaim = await app.inject({ method: 'GET', url: '/api/v1/resources?claimMethod=hack' });
    expect(badClaim.statusCode).toBe(400);
    expect(badClaim.json().error).toContain('free/points/code/vip');

    const badRegion = await app.inject({ method: 'GET', url: '/api/v1/resources?region=cn' });
    expect(badRegion.statusCode).toBe(400);
    expect(badRegion.json().error).toContain('domestic/overseas');

    const badSort = await app.inject({ method: 'GET', url: '/api/v1/resources?sort=evil' });
    expect(badSort.statusCode).toBe(400);
  });

  it('GET /api/v1/resources/:id 非法 id 返回 400、不存在返回 404', async () => {
    const store = createFakeStore();
    const app = await buildApp(store);

    const bad = await app.inject({ method: 'GET', url: '/api/v1/resources/abc' });
    expect(bad.statusCode).toBe(400);

    const missing = await app.inject({ method: 'GET', url: '/api/v1/resources/999' });
    expect(missing.statusCode).toBe(404);
    expect(missing.json().error).toContain('资源不存在');
  });

  it('GET /api/v1/resources/search 缺关键词返回 400', async () => {
    const store = createFakeStore();
    const app = await buildApp(store);

    const res = await app.inject({ method: 'GET', url: '/api/v1/resources/search' });
    expect(res.statusCode).toBe(400);
    expect(res.json().error).toContain('q 必填');
  });

  it('GET /api/v1/resources/tags 返回标签聚合', async () => {
    const store = createFakeStore();
    const app = await buildApp(store);

    const res = await app.inject({ method: 'GET', url: '/api/v1/resources/tags?limit=10' });
    expect(res.statusCode).toBe(200);
    expect(res.json().tags).toEqual([{ tag: 'llm', count: 3 }]);
  });

  it('GET /api/v1/platforms 返回启用平台精简列表', async () => {
    const store = createFakeStore();
    const app = await buildApp(store);

    const res = await app.inject({ method: 'GET', url: '/api/v1/platforms' });
    expect(res.statusCode).toBe(200);
    expect(res.json().items).toEqual([{ id: 1, name: 'DeepSeek', kind: 'llm_token' }]);
  });

  it('GET /api/v1/resources/semantic 一期降级返回空与提示', async () => {
    const store = createFakeStore();
    const app = await buildApp(store);

    const res = await app.inject({ method: 'GET', url: '/api/v1/resources/semantic?q=免费额度' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.items).toEqual([]);
    expect(body.note).toContain('embedding');
  });
});
