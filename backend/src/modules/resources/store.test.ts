import { describe, expect, it, vi } from 'vitest';
import { createPgResourceStore } from './store.js';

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

const SAMPLE_ROW = {
  id: '1',
  platform_id: '1',
  platform_name: 'deepseek',
  activity_id: null,
  title: 'DeepSeek 免费额度',
  activity_title: null,
  quota_desc: '新用户免费 500 万 tokens',
  frequency_desc: null,
  region: 'domestic',
  claim_method: 'free',
  deadline_at: null,
  risk_note: null,
  risk_level: 0,
  status: 'published',
  data_status: 'fresh',
  source_url: 'https://platform.deepseek.com',
  tags: ['llm', 'token'],
  first_seen_at: new Date(),
  last_seen_at: new Date(),
  created_at: new Date(),
};

describe('ResourceStore PG 实现（查询构造）', () => {
  it('listResources 默认过滤 published，分页参数正确', async () => {
    const { query, calls } = createFakeQuery([
      { rows: [{ total: '1' }], rowCount: 1 },
      { rows: [SAMPLE_ROW], rowCount: 1 },
    ]);
    const store = createPgResourceStore({ query });

    const result = await store.listResources({ page: 2, pageSize: 20 });
    expect(result.items).toHaveLength(1);
    expect(result.total).toBe(1);
    expect(result.page).toBe(2);

    // 第一次调用是 count，第二次是列表
    const countSql = calls[0].text;
    expect(countSql).toContain('count(*)');
    const sql = calls[1].text;
    expect(sql).toContain("r.status = $1");
    expect(sql).toContain('LIMIT');
    expect(sql).toContain('OFFSET');
    // 第 2 页第 20 条 → OFFSET 20
    expect(calls[1].params).toContain(20);
  });

  it('多维筛选条件拼接（platform/tag/claimMethod/region/status）', async () => {
    const { query, calls } = createFakeQuery([
      { rows: [{ total: '1' }], rowCount: 1 },
      { rows: [SAMPLE_ROW], rowCount: 1 },
    ]);
    const store = createPgResourceStore({ query });

    await store.listResources({
      platform: 'deepseek',
      tag: 'llm',
      claimMethod: 'free',
      region: 'domestic',
      status: 'all',
      page: 1,
      pageSize: 10,
    });

    const sql = calls[1].text;
    expect(sql).toContain('p.name = $');
    expect(sql).toContain('r.claim_method = $');
    expect(sql).toContain('r.region = $');
    expect(sql).toContain('r.tags::text LIKE $');
    // status='all' 时不追加状态过滤
    expect(sql).not.toContain('r.status = $');
  });

  it('getResource 有行返回、无行返回 null', async () => {
    const { query } = createFakeQuery([{ rows: [SAMPLE_ROW], rowCount: 1 }]);
    const store = createPgResourceStore({ query });
    expect(await store.getResource(1)).toMatchObject({ id: '1' });

    const empty = createFakeQuery([{ rows: [], rowCount: 0 }]);
    const store2 = createPgResourceStore({ query: empty.query });
    expect(await store2.getResource(999)).toBeNull();
  });

  it('searchResources 仅查 published 且带关键词', async () => {
    const { query, calls } = createFakeQuery([{ rows: [SAMPLE_ROW], rowCount: 1 }]);
    const store = createPgResourceStore({ query });

    const items = await store.searchResources('免费额度', 20);
    expect(items).toHaveLength(1);
    const sql = calls[0].text;
    expect(sql).toContain("r.status = 'published'");
    expect(sql).toContain('plainto_tsquery');
    expect(calls[0].params[0]).toBe('免费额度');
  });

  it('semanticSearch 走 pgvector 余弦距离并转 vector 字面量', async () => {
    const { query, calls } = createFakeQuery([{ rows: [SAMPLE_ROW], rowCount: 1 }]);
    const store = createPgResourceStore({ query });

    const items = await store.semanticSearch([0.1, 0.2, 0.3], 10);
    expect(items).toHaveLength(1);
    const sql = calls[0].text;
    expect(sql).toContain('resource_vector');
    expect(sql).toContain('<=>');
    expect(calls[0].params[0]).toBe('[0.1,0.2,0.3]');
  });

  it('listTags 标签计数由字符串转数字', async () => {
    const { query } = createFakeQuery([{
      rows: [
        { tag: 'llm', count: '12' },
        { tag: 'token', count: '5' },
      ],
      rowCount: 2,
    }]);
    const store = createPgResourceStore({ query });

    const tags = await store.listTags(10);
    expect(tags).toEqual([
      { tag: 'llm', count: 12 },
      { tag: 'token', count: 5 },
    ]);
  });
});
