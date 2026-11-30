import Fastify from 'fastify';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRedirectPlugin } from './index.js';
import { createRedirectToken, type RedirectTokenPayload } from './token.js';
import { createAuthToken } from '../user/token.js';
import type { RedirectStore } from './store.js';

const SECRET = 'test-redirect-secret';

/** FakeStore：验证签发校验、额度逻辑与审计落账 */
function createFakeStore() {
  const state = {
    platform: { id: 7, name: '测试平台', base_url: 'https://platform.example.com', enabled: true },
    count: 0,
    audits: [] as Array<Record<string, unknown>>,
  };
  const store: RedirectStore = {
    async getPlatform(id) {
      return id === state.platform.id ? state.platform : null;
    },
    async countTodayRedirects() {
      return state.count;
    },
    async writeAudit(row) {
      state.audits.push({ ...row });
    },
    async listAudits(limit) {
      return state.audits.slice(0, limit) as never;
    },
  };
  return { store, state };
}

async function buildApp(store: RedirectStore) {
  const app = Fastify({ routerOptions: { maxParamLength: 256 } });
  await app.register(createRedirectPlugin(store));
  await app.ready();
  return app;
}

describe('redirect 路由（W4 导流中间层）', () => {
  beforeEach(() => {
    process.env.REDIRECT_SECRET = SECRET;
    process.env.REDIRECT_DAILY_LIMIT = '2';
  });
  afterEach(() => {
    delete process.env.REDIRECT_SECRET;
    delete process.env.REDIRECT_DAILY_LIMIT;
  });

  function issueToken(payload: Partial<RedirectTokenPayload> & { platformId: number; targetUrl: string }): string {
    const exp = Math.floor(Date.now() / 1000) + 3600;
    return createRedirectToken({ ...payload, exp }, SECRET);
  }

  it('POST /tokens 合法参数签发 Token（同域）', async () => {
    const { store } = createFakeStore();
    const app = await buildApp(store);

    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/redirect/tokens',
      payload: { platformId: 7, targetUrl: 'https://platform.example.com/activity/1' },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.token).toMatch(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
    expect(body.expiresInDays).toBe(7);
    expect(body.targetUrl).toBe('https://platform.example.com/activity/1');
  });

  it('POST /tokens 平台不存在返回 404', async () => {
    const { store } = createFakeStore();
    const app = await buildApp(store);

    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/redirect/tokens',
      payload: { platformId: 999, targetUrl: 'https://platform.example.com/x' },
    });
    expect(res.statusCode).toBe(404);
  });

  it('POST /tokens 平台停用返回 403', async () => {
    const { store, state } = createFakeStore();
    state.platform.enabled = false;
    const app = await buildApp(store);

    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/redirect/tokens',
      payload: { platformId: 7, targetUrl: 'https://platform.example.com/x' },
    });
    expect(res.statusCode).toBe(403);
  });

  it('POST /tokens 跨域目标地址拒绝签发（防开放重定向）', async () => {
    const { store } = createFakeStore();
    const app = await buildApp(store);

    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/redirect/tokens',
      payload: { platformId: 7, targetUrl: 'https://evil.example.com/steal' },
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error).toContain('不同域');
  });

  it('POST /tokens 缺参/非法参数返回 400', async () => {
    const { store } = createFakeStore();
    const app = await buildApp(store);

    const noId = await app.inject({ method: 'POST', url: '/api/v1/redirect/tokens', payload: { targetUrl: 'https://platform.example.com/x' } });
    expect(noId.statusCode).toBe(400);

    const badUrl = await app.inject({
      method: 'POST',
      url: '/api/v1/redirect/tokens',
      payload: { platformId: 7, targetUrl: 'javascript:alert(1)' },
    });
    expect(badUrl.statusCode).toBe(400);
  });

  it('GET /:token 验签通过后 302 跳转并写 success 审计', async () => {
    const { store, state } = createFakeStore();
    state.count = 0;
    const app = await buildApp(store);
    const target = 'https://platform.example.com/activity/1';
    const token = issueToken({ platformId: 7, targetUrl: target });

    const res = await app.inject({ method: 'GET', url: `/api/v1/redirect/${token}` });
    expect(res.statusCode).toBe(302);
    expect(res.headers.location).toBe(target);
    expect(state.audits).toHaveLength(1);
    expect(state.audits[0]).toMatchObject({ token, status: 'success', targetUrl: target, platformId: 7 });
  });

  it('GET /:token 验签失败返回 400', async () => {
    const { store } = createFakeStore();
    const app = await buildApp(store);

    const res = await app.inject({ method: 'GET', url: '/api/v1/redirect/bad.token' });
    expect(res.statusCode).toBe(400);
    expect(res.json().error).toContain('校验失败');
  });

  it('GET /:token 当日额度用尽返回 429 并写 failed 审计（拍板 A-5）', async () => {
    const { store, state } = createFakeStore();
    state.count = 2; // 已达 REDIRECT_DAILY_LIMIT=2
    const app = await buildApp(store);
    const target = 'https://platform.example.com/activity/1';
    const token = issueToken({ platformId: 7, targetUrl: target });

    const res = await app.inject({ method: 'GET', url: `/api/v1/redirect/${token}` });
    expect(res.statusCode).toBe(429);
    expect(res.json().error).toContain('2 次/日');
    expect(state.audits).toHaveLength(1);
    expect(state.audits[0]).toMatchObject({ token, status: 'failed' });
  });

  it('GET /audit 返回审计列表', async () => {
    const { store, state } = createFakeStore();
    state.audits.push({ token: 't1', status: 'success' } as never);
    const app = await buildApp(store);

    const res = await app.inject({ method: 'GET', url: '/api/v1/redirect/audit?limit=10' });
    expect(res.statusCode).toBe(200);
    expect(res.json().audits).toHaveLength(1);
  });

  it('GET /quota 免登录按 ip 维度返回额度（拍板 A-5）', async () => {
    const { store, state } = createFakeStore();
    state.count = 3;
    const app = await buildApp(store);

    const res = await app.inject({ method: 'GET', url: '/api/v1/redirect/quota' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.dailyLimit).toBe(2);
    expect(body.used).toBe(3);
    expect(body.remaining).toBe(0);
    expect(body.dimension).toBe('ip');
  });

  it('GET /quota 登录用户按 user 维度返回额度', async () => {
    const { store, state } = createFakeStore();
    state.count = 1;
    const app = await buildApp(store);
    const authToken = createAuthToken(
      { userId: 5, username: 'tester', exp: Math.floor(Date.now() / 1000) + 3600 },
      SECRET,
    );

    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/redirect/quota',
      headers: { authorization: `Bearer ${authToken}` },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.dimension).toBe('user');
    expect(body.used).toBe(1);
    expect(body.remaining).toBe(1);
  });

  it('GET /:token 登录用户跳转时按 user_id 维度计数并落审计', async () => {
    const { store, state } = createFakeStore();
    state.count = 0;
    const app = await buildApp(store);
    const target = 'https://platform.example.com/activity/1';
    const token = issueToken({ platformId: 7, targetUrl: target });
    const authToken = createAuthToken(
      { userId: 9, username: 'jumper', exp: Math.floor(Date.now() / 1000) + 3600 },
      SECRET,
    );

    const res = await app.inject({
      method: 'GET',
      url: `/api/v1/redirect/${token}`,
      headers: { authorization: `Bearer ${authToken}` },
    });
    expect(res.statusCode).toBe(302);
    expect(state.audits[0]).toMatchObject({ userId: 9, status: 'success' });
  });
});
