import { describe, expect, it, vi } from 'vitest';
import { createPgScreenStore } from './store.js';

/** 记录型假 query：按调用次序返回预设结果集，捕获 SQL 与参数 */
function createFakeQuery(results: Array<{ rows: unknown[]; rowCount?: number }>) {
  const calls: Array<{ text: string; params: readonly unknown[] }> = [];
  let i = 0;
  const query = vi.fn(async (text: string, params: readonly unknown[] = []) => {
    calls.push({ text, params });
    const r = results[Math.min(i, results.length - 1)];
    i++;
    return { rows: r.rows as never, rowCount: (r.rowCount ?? r.rows.length) as never };
  }) as unknown as typeof import('../../db/pool.js').query;
  return { query, calls };
}

describe('ScreenStore PG 实现（聚合查询构造）', () => {
  it('getStats 聚合 5 段查询，summary/trend/分布映射正确', async () => {
    const { query, calls } = createFakeQuery([
      // 1. summary UNION ALL
      {
        rows: [
          { k: 'resource_total', v: '12' },
          { k: 'resource_published', v: '10' },
          { k: 'resource_pending', v: '2' },
          { k: 'platform_total', v: '3' },
          { k: 'platform_enabled', v: '2' },
          { k: 'claim_count', v: '4' },
          { k: 'favorite_count', v: '6' },
          { k: 'subscription_count', v: '1' },
          { k: 'redirect_count', v: '9' },
        ],
        rowCount: 9,
      },
      // 2. trend
      { rows: [{ d: '2026-11-29', resources: '1', redirects: '2', claims: '1' }] },
      // 3. platforms
      { rows: [{ platform: 'deepseek', kind: 'llm_token', count: '5' }] },
      // 4. claimMethods
      { rows: [{ claim_method: 'free', count: '8' }] },
      // 5. tags
      { rows: [{ tag: 'LLM', count: '5' }] },
    ]);
    const store = createPgScreenStore({ query });

    const stats = await store.getStats(7);
    expect(stats.summary).toEqual({
      resourceTotal: 12,
      resourcePublished: 10,
      resourcePending: 2,
      platformTotal: 3,
      platformEnabled: 2,
      claimCount: 4,
      favoriteCount: 6,
      subscriptionCount: 1,
      redirectCount: 9,
    });
    expect(stats.trend).toEqual([
      { date: '2026-11-29', resources: 1, redirects: 2, claims: 1 },
    ]);
    expect(stats.platforms).toEqual([{ platform: 'deepseek', kind: 'llm_token', count: 5 }]);
    expect(stats.claimMethods).toEqual([{ claim_method: 'free', count: 8 }]);
    expect(stats.tags).toEqual([{ tag: 'LLM', count: 5 }]);

    // 共 5 段聚合查询，days 透传
    expect(calls).toHaveLength(5);
    expect(calls[0].text).toContain('resource_total');
    expect(calls[0].text).toContain('redirect_audit');
    expect(calls[1].text).toContain('generate_series');
    expect(calls[1].params).toEqual([7]);
    expect(calls[4].text).toContain('jsonb_array_elements_text');
  });

  it('summary 缺失键按 0 兜底', async () => {
    const { query } = createFakeQuery([
      { rows: [] }, // summary 全空
      { rows: [] }, // trend 空
      { rows: [] },
      { rows: [] },
      { rows: [] },
    ]);
    const store = createPgScreenStore({ query });

    const stats = await store.getStats(7);
    expect(stats.summary.resourceTotal).toBe(0);
    expect(stats.summary.redirectCount).toBe(0);
    expect(stats.trend).toEqual([]);
    expect(stats.platforms).toEqual([]);
  });

  it('days 上限收敛 30、下限收敛 1', async () => {
    const { query, calls } = createFakeQuery([
      { rows: [] },
      { rows: [] },
      { rows: [] },
      { rows: [] },
      { rows: [] },
    ]);
    const store = createPgScreenStore({ query });

    await store.getStats(100);
    expect(calls[1].params[0]).toBe(30);

    const { query: q2, calls: c2 } = createFakeQuery([
      { rows: [] },
      { rows: [] },
      { rows: [] },
      { rows: [] },
      { rows: [] },
    ]);
    const store2 = createPgScreenStore({ query: q2 });
    await store2.getStats(-5);
    expect(c2[1].params[0]).toBe(1);
  });
});
