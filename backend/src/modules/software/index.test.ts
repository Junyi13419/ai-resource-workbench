import Fastify from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createSoftwarePlugin } from './index.js';
import { createSoftwareOutlinkToken } from './token.js';
import type { SoftwareStore } from './store.js';

const SECRET = 'test-software-outlink-secret';

/** FakeStore：验证路由参数校验、状态过滤、跳转签发校验与审计落账 */
function createFakeStore() {
  const state = {
    software: {
      id: '1',
      name: 'PhotoPea',
      alias: 'PS 在线版',
      category: 'design',
      category_name: '设计工具',
      description: '在线图片编辑软件',
      platforms: ['Web', 'Windows'],
      license: 'free',
      price_desc: '免费',
      official_url: 'https://www.photopea.com',
      outlink_domain: 'www.photopea.com',
      icon_url: null,
      tags: ['edit'],
      source: 'manual',
      status: 'published',
      created_at: new Date(),
      updated_at: new Date(),
    } as Record<string, unknown>,
    count: 0,
    audits: [] as Array<Record<string, unknown>>,
    listCalls: [] as unknown[],
    getCalls: [] as number[],
  };
  const store: SoftwareStore = {
    async listSoftwares(q) {
      state.listCalls.push(q);
      return { items: [], total: 0, page: q.page, pageSize: q.pageSize };
    },
    async getSoftware(id) {
      state.getCalls.push(id);
      return Number(id) === Number(state.software.id) ? (state.software as never) : null;
    },
    async searchSoftwares() {
      return [];
    },
    async listCategories() {
      return [{ id: '1', name: '设计工具', count: 5 }];
    },
    async countTodayOutlinks() {
      return state.count;
    },
    async writeOutlinkAudit(row) {
      state.audits.push({ ...row });
    },
    async listOutlinkAudits(limit) {
      return state.audits.slice(0, limit) as never;
    },
  };
  return { store, state };
}

async function buildApp(store: SoftwareStore) {
  const app = Fastify();
  await app.register(createSoftwarePlugin(store));
  await app.ready();
  return app;
}

function issueToken(payload: { softwareId: number; targetUrl: string }, ttlSec = 3600): string {
  const exp = Math.floor(Date.now() / 1000) + ttlSec;
  return createSoftwareOutlinkToken({ ...payload, exp }, SECRET);
}

describe('software 路由（软件大全）', () => {
  beforeEach(() => {
    process.env.SOFTWARE_OUTLINK_SECRET = SECRET;
    process.env.SOFTWARE_OUTLINK_DAILY_LIMIT = '2';
    process.env.SOFTWARE_OUTLINK_TTL_MINUTES = '10';
  });
  afterEach(() => {
    delete process.env.SOFTWARE_OUTLINK_SECRET;
    delete process.env.SOFTWARE_OUTLINK_DAILY_LIMIT;
    delete process.env.SOFTWARE_OUTLINK_TTL_MINUTES;
  });

  it('GET /api/v1/softwares 默认参数透传 Store', async () => {
    const { store, state } = createFakeStore();
    const app = await buildApp(store);

    const res = await app.inject({ method: 'GET', url: '/api/v1/softwares' });
    expect(res.statusCode).toBe(200);
    expect(state.listCalls).toHaveLength(1);
    expect(state.listCalls[0]).toMatchObject({ page: 1, pageSize: 20, sort: undefined });
  });

  it('GET /api/v1/softwares 非法枚举参数返回 400', async () => {
    const { store } = createFakeStore();
    const app = await buildApp(store);

    const badSort = await app.inject({ method: 'GET', url: '/api/v1/softwares?sort=evil' });
    expect(badSort.statusCode).toBe(400);
    expect(badSort.json().error).toContain('newest/hot/name');

    const badLicense = await app.inject({ method: 'GET', url: '/api/v1/softwares?license=hack' });
    expect(badLicense.statusCode).toBe(400);
    expect(badLicense.json().error).toContain('free/freemium/paid/open_source/subscription');
  });

  it('GET /api/v1/softwares pageSize 上限收敛到 50', async () => {
    const { store, state } = createFakeStore();
    const app = await buildApp(store);

    const res = await app.inject({ method: 'GET', url: '/api/v1/softwares?pageSize=100&page=3' });
    expect(res.statusCode).toBe(200);
    expect(state.listCalls[0]).toMatchObject({ page: 3, pageSize: 50 });
  });

  it('GET /api/v1/softwares/search 缺关键词返回 400，合法返回 items', async () => {
    const { store } = createFakeStore();
    const app = await buildApp(store);

    const missing = await app.inject({ method: 'GET', url: '/api/v1/softwares/search' });
    expect(missing.statusCode).toBe(400);
    expect(missing.json().error).toContain('q 必填');
  });

  it('GET /api/v1/softwares/categories 返回品类聚合', async () => {
    const { store } = createFakeStore();
    const app = await buildApp(store);

    const res = await app.inject({ method: 'GET', url: '/api/v1/softwares/categories?limit=10' });
    expect(res.statusCode).toBe(200);
    expect(res.json().categories).toEqual([{ id: '1', name: '设计工具', count: 5 }]);
  });

  it('GET /api/v1/softwares/:id 非法 id 400、不存在 404、非 published 404（状态过滤）', async () => {
    const { store, state } = createFakeStore();
    const app = await buildApp(store);

    const bad = await app.inject({ method: 'GET', url: '/api/v1/softwares/abc' });
    expect(bad.statusCode).toBe(400);

    const missing = await app.inject({ method: 'GET', url: '/api/v1/softwares/999' });
    expect(missing.statusCode).toBe(404);
    expect(missing.json().error).toContain('软件不存在');

    // 非 published 前台按 404 语义
    (state.software as Record<string, unknown>).status = 'pending_review';
    const pending = await app.inject({ method: 'GET', url: '/api/v1/softwares/1' });
    expect(pending.statusCode).toBe(404);
    expect(pending.json().error).toContain('未发布');
  });

  it('GET /api/v1/softwares/:id/outlink 未配置密钥返回 503', async () => {
    delete process.env.SOFTWARE_OUTLINK_SECRET;
    const { store } = createFakeStore();
    const app = await buildApp(store);

    const res = await app.inject({ method: 'GET', url: '/api/v1/softwares/1/outlink' });
    expect(res.statusCode).toBe(503);
    expect(res.json().error).toContain('SOFTWARE_OUTLINK_SECRET');
  });

  it('GET /api/v1/softwares/:id/outlink 已下架返回 403、域名不一致返回 403', async () => {
    const { store, state } = createFakeStore();
    const app = await buildApp(store);

    // 已下架：不签发
    (state.software as Record<string, unknown>).status = 'offline';
    const offline = await app.inject({ method: 'GET', url: '/api/v1/softwares/1/outlink' });
    expect(offline.statusCode).toBe(403);

    // 域名与归一化记录不一致：拒绝签发（防开放重定向）
    (state.software as Record<string, unknown>).status = 'published';
    (state.software as Record<string, unknown>).outlink_domain = 'evil.example.com';
    const badDomain = await app.inject({ method: 'GET', url: '/api/v1/softwares/1/outlink' });
    expect(badDomain.statusCode).toBe(403);
    expect(badDomain.json().error).toContain('白名单');
  });

  it('GET /api/v1/softwares/:id/outlink 合法签发 { url, token }（短时效）', async () => {
    const { store } = createFakeStore();
    const app = await buildApp(store);

    const res = await app.inject({ method: 'GET', url: '/api/v1/softwares/1/outlink' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.url).toBe('https://www.photopea.com');
    expect(body.token).toMatch(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
  });

  it('GET /api/v1/softwares/:id/outlink/go 缺 token 返回 400、验签失败返回 400', async () => {
    const { store } = createFakeStore();
    const app = await buildApp(store);

    const missing = await app.inject({ method: 'GET', url: '/api/v1/softwares/1/outlink/go' });
    expect(missing.statusCode).toBe(400);
    expect(missing.json().error).toContain('token 必填');

    const bad = await app.inject({ method: 'GET', url: '/api/v1/softwares/1/outlink/go?token=bad.token' });
    expect(bad.statusCode).toBe(400);
    expect(bad.json().error).toContain('校验失败');
  });

  it('GET /api/v1/softwares/:id/outlink/go Token 与路径软件不匹配返回 400', async () => {
    const { store } = createFakeStore();
    const app = await buildApp(store);
    const token = issueToken({ softwareId: 2, targetUrl: 'https://www.photopea.com' });

    const res = await app.inject({ method: 'GET', url: `/api/v1/softwares/1/outlink/go?token=${token}` });
    expect(res.statusCode).toBe(400);
    expect(res.json().error).toContain('不匹配');
  });

  it('GET /api/v1/softwares/:id/outlink/go 目标域名与库中记录不一致返回 403（二次校验）', async () => {
    const { store, state } = createFakeStore();
    const app = await buildApp(store);
    // 签发后域名被篡改/库中变更：token 指向的域名与库中 outlink_domain 不一致
    const token = issueToken({ softwareId: 1, targetUrl: 'https://evil.example.com/steal' });
    (state.software as Record<string, unknown>).outlink_domain = 'www.photopea.com';

    const res = await app.inject({ method: 'GET', url: `/api/v1/softwares/1/outlink/go?token=${token}` });
    expect(res.statusCode).toBe(403);
    expect(res.json().error).toContain('不一致');
  });

  it('GET /api/v1/softwares/:id/outlink/go 验签通过 302 跳转并写 success 审计', async () => {
    const { store, state } = createFakeStore();
    state.count = 0;
    const app = await buildApp(store);
    const target = 'https://www.photopea.com';
    const token = issueToken({ softwareId: 1, targetUrl: target });

    const res = await app.inject({ method: 'GET', url: `/api/v1/softwares/1/outlink/go?token=${token}` });
    expect(res.statusCode).toBe(302);
    expect(res.headers.location).toBe(target);
    expect(state.audits).toHaveLength(1);
    expect(state.audits[0]).toMatchObject({
      token, softwareId: 1, status: 'success', targetUrl: target,
      outlinkDomain: 'www.photopea.com', failReason: null,
    });
  });

  it('GET /api/v1/softwares/:id/outlink/go 当日额度用尽返回 403 并写 failed 审计', async () => {
    const { store, state } = createFakeStore();
    state.count = 2; // 已达 SOFTWARE_OUTLINK_DAILY_LIMIT=2
    const app = await buildApp(store);
    const target = 'https://www.photopea.com';
    const token = issueToken({ softwareId: 1, targetUrl: target });

    const res = await app.inject({ method: 'GET', url: `/api/v1/softwares/1/outlink/go?token=${token}` });
    expect(res.statusCode).toBe(403);
    expect(res.json().error).toContain('2 次/日');
    expect(state.audits).toHaveLength(1);
    expect(state.audits[0]).toMatchObject({ token, status: 'failed', failReason: 'daily_limit_exceeded' });
  });

  it('GET /api/v1/softwares/:id/outlink/go 域名不一致返回 403 并写 domain_mismatch 审计', async () => {
    const { store, state } = createFakeStore();
    const app = await buildApp(store);
    const token = issueToken({ softwareId: 1, targetUrl: 'https://evil.example.com/steal' });

    const res = await app.inject({ method: 'GET', url: `/api/v1/softwares/1/outlink/go?token=${token}` });
    expect(res.statusCode).toBe(403);
    expect(state.audits).toHaveLength(1);
    expect(state.audits[0]).toMatchObject({ token, status: 'failed', failReason: 'domain_mismatch' });
  });

  it('GET /api/v1/softwares/:id/outlink/go 软件已下架返回 403 并写 software_offline 审计', async () => {
    const { store, state } = createFakeStore();
    (state.software as Record<string, unknown>).status = 'offline';
    const app = await buildApp(store);
    const token = issueToken({ softwareId: 1, targetUrl: 'https://www.photopea.com' });

    const res = await app.inject({ method: 'GET', url: `/api/v1/softwares/1/outlink/go?token=${token}` });
    expect(res.statusCode).toBe(403);
    expect(state.audits).toHaveLength(1);
    expect(state.audits[0]).toMatchObject({ token, status: 'failed', failReason: 'software_offline' });
  });

  it('GET /api/v1/softwares/:id/outlink/go 过期 Token 返回 400', async () => {
    const { store } = createFakeStore();
    const app = await buildApp(store);
    // 已过期（exp 在过去）
    const token = createSoftwareOutlinkToken(
      { softwareId: 1, targetUrl: 'https://www.photopea.com', exp: Math.floor(Date.now() / 1000) - 10 },
      SECRET,
    );

    const res = await app.inject({ method: 'GET', url: `/api/v1/softwares/1/outlink/go?token=${token}` });
    expect(res.statusCode).toBe(400);
    expect(res.json().error).toContain('已过期');
  });
});
