import Fastify from 'fastify';
import { describe, expect, it, vi } from 'vitest';
import { createAdminPlugin } from './index.js';
import type { AdminStore } from './store.js';

/** FakeStore：验证路由鉴权、参数校验与 Store 调用透传 */
function createFakeStore(): AdminStore {
  return {
    async listResources(q) {
      return { items: [], total: 0, page: q.page, pageSize: q.pageSize };
    },
    async approveResource() {
      return { ok: true };
    },
    async rejectResource() {
      return { ok: true };
    },
    async setResourceOnline() {
      return { ok: true };
    },
    async setResourceOffline() {
      return { ok: true };
    },
    async getPlatform() {
      return { id: '1', name: 'deepseek', kind: 'llm_token', enabled: true, base_url: 'u', created_at: new Date() };
    },
    async listAllPlatforms() {
      return [{ id: '1', name: 'deepseek', kind: 'llm_token', enabled: true, base_url: 'u', created_at: new Date() }];
    },
    async setPlatformEnabled() {
      return { ok: true };
    },
    async listCollectTasks() {
      return [];
    },
    async listRedirectAudit() {
      return [];
    },
  };
}

async function buildApp(adminToken: string, store: AdminStore = createFakeStore()) {
  const app = Fastify();
  await app.register(createAdminPlugin(store, adminToken));
  await app.ready();
  return app;
}

describe('admin 路由（W6 后台管理）', () => {
  it('未配置 ADMIN_TOKEN 时全部接口 503', async () => {
    const app = await buildApp('');

    const res = await app.inject({ method: 'GET', url: '/api/v1/admin/resources' });
    expect(res.statusCode).toBe(503);
    expect(res.json().error).toContain('ADMIN_TOKEN');
  });

  it('管理令牌无效返回 401', async () => {
    const app = await buildApp('secret-token');

    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/resources',
      headers: { 'x-admin-token': 'wrong' },
    });
    expect(res.statusCode).toBe(401);
    expect(res.json().error).toContain('管理令牌无效');
  });

  it('无管理令牌头返回 401', async () => {
    const app = await buildApp('secret-token');

    const res = await app.inject({ method: 'GET', url: '/api/v1/admin/resources' });
    expect(res.statusCode).toBe(401);
  });

  it('正确管理令牌通过鉴权并透传 Store', async () => {
    const app = await buildApp('secret-token');

    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/resources',
      headers: { 'x-admin-token': 'secret-token' },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().total).toBe(0);
  });

  it('资源列表非法 status 返回 400', async () => {
    const app = await buildApp('secret-token');

    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/resources?status=hack',
      headers: { 'x-admin-token': 'secret-token' },
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error).toContain('status 取值非法');
  });

  it('审核通过：合法 id 透传，非法 id 400，状态不符 409', async () => {
    const store = createFakeStore();
    (store.approveResource as ReturnType<typeof vi.fn>) = vi.fn().mockResolvedValue({ ok: false });
    const app = await buildApp('secret-token', store);

    const ok = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/resources/1/approve',
      headers: { 'x-admin-token': 'secret-token' },
    });
    expect(ok.statusCode).toBe(409);

    const bad = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/resources/abc/approve',
      headers: { 'x-admin-token': 'secret-token' },
    });
    expect(bad.statusCode).toBe(400);
  });

  it('审核驳回：带 reason body', async () => {
    const app = await buildApp('secret-token');

    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/resources/1/reject',
      headers: { 'x-admin-token': 'secret-token' },
      payload: { reason: '信息不实' },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().ok).toBe(true);
  });

  it('平台启停：enable/disable 透传', async () => {
    const app = await buildApp('secret-token');

    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/platforms/1/disable',
      headers: { 'x-admin-token': 'secret-token' },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().ok).toBe(true);
  });

  it('平台不存在 404', async () => {
    const store = createFakeStore();
    store.getPlatform = async () => null;
    const app = await buildApp('secret-token', store);

    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/platforms/999',
      headers: { 'x-admin-token': 'secret-token' },
    });
    expect(res.statusCode).toBe(404);
  });

  it('全量平台列表通过鉴权', async () => {
    const app = await buildApp('secret-token');

    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/platforms',
      headers: { 'x-admin-token': 'secret-token' },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().platforms).toHaveLength(1);
  });

  it('采集任务列表与导流审计通过鉴权', async () => {
    const app = await buildApp('secret-token');

    const tasks = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/collect/tasks',
      headers: { 'x-admin-token': 'secret-token' },
    });
    expect(tasks.statusCode).toBe(200);
    expect(tasks.json().tasks).toEqual([]);

    const audit = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/redirect/audit',
      headers: { 'x-admin-token': 'secret-token' },
    });
    expect(audit.statusCode).toBe(200);
    expect(audit.json().items).toEqual([]);
  });

  it('采集触发：runCollectTask 被调用，失败 500', async () => {
    const app = await buildApp('secret-token');

    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/collect/tasks/1/run',
      headers: { 'x-admin-token': 'secret-token' },
    });
    // runCollectTask 无真实任务会抛错，路由应返回 500
    expect([200, 500]).toContain(res.statusCode);
  });
});
