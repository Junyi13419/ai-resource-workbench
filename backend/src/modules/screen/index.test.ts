import Fastify from 'fastify';
import { describe, expect, it } from 'vitest';
import { createScreenPlugin } from './index.js';
import type { ScreenStore } from './store.js';

/** FakeStore：验证路由参数校验与 Store 调用透传 */
function createFakeStore(): ScreenStore & { daysCalls: number[] } {
  const daysCalls: number[] = [];
  return {
    daysCalls,
    async getStats(days) {
      daysCalls.push(days);
      return {
        summary: {
          resourceTotal: 10,
          resourcePublished: 8,
          resourcePending: 2,
          platformTotal: 3,
          platformEnabled: 2,
          claimCount: 1,
          favoriteCount: 2,
          subscriptionCount: 1,
          redirectCount: 3,
        },
        trend: [{ date: '2026-11-30', resources: 1, redirects: 2, claims: 1 }],
        platforms: [{ platform: 'deepseek', kind: 'llm_token', count: 5 }],
        claimMethods: [{ claim_method: 'free', count: 8 }],
        tags: [{ tag: 'LLM', count: 5 }],
        recentResources: [
          { id: 1, title: '演示资源', platform: 'deepseek', quotaDesc: null, region: 'domestic', createdAt: '2026-11-30T00:00:00.000Z' },
        ],
        platformCoverage: [{ name: 'deepseek', enabled: true, total: 5, published: 4 }],
        dailyComparison: { today: 1, yesterday: 0, weekTotal: 1, daily: [{ date: '2026-11-30', count: 1 }] },
      };
    },
  };
}

async function buildApp(store: ScreenStore) {
  const app = Fastify();
  await app.register(createScreenPlugin(store));
  await app.ready();
  return app;
}

describe('screen 路由（W6 大屏统计）', () => {
  it('GET /api/v1/screen/stats 默认 days=7 透传 Store', async () => {
    const store = createFakeStore();
    const app = await buildApp(store);

    const res = await app.inject({ method: 'GET', url: '/api/v1/screen/stats' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.summary.resourceTotal).toBe(10);
    expect(body.summary.resourcePublished).toBe(8);
    expect(body.summary.redirectCount).toBe(3);
    expect(body.trend).toHaveLength(1);
    expect(body.platforms[0].platform).toBe('deepseek');
    expect(body.claimMethods[0].claim_method).toBe('free');
    expect(body.tags[0].tag).toBe('LLM');
    expect(store.daysCalls).toEqual([7]);
  });

  it('days=14 透传 Store', async () => {
    const store = createFakeStore();
    const app = await buildApp(store);

    const res = await app.inject({ method: 'GET', url: '/api/v1/screen/stats?days=14' });
    expect(res.statusCode).toBe(200);
    expect(store.daysCalls).toEqual([14]);
  });

  it('days 非法（0/31/非数字）返回 400', async () => {
    const store = createFakeStore();
    const app = await buildApp(store);

    for (const bad of ['0', '31', 'abc']) {
      const res = await app.inject({ method: 'GET', url: `/api/v1/screen/stats?days=${bad}` });
      expect(res.statusCode).toBe(400);
      expect(res.json().error).toContain('1-30');
    }
    expect(store.daysCalls).toHaveLength(0);
  });

  it('days 边界 1 与 30 通过', async () => {
    const store = createFakeStore();
    const app = await buildApp(store);

    for (const ok of ['1', '30']) {
      const res = await app.inject({ method: 'GET', url: `/api/v1/screen/stats?days=${ok}` });
      expect(res.statusCode).toBe(200);
    }
    expect(store.daysCalls).toEqual([1, 30]);
  });
});
