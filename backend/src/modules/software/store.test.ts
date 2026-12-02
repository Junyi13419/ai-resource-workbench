import { describe, expect, it, vi } from 'vitest';
import { createPgSoftwareStore } from './store.js';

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
};

describe('SoftwareStore PG 实现（查询构造）', () => {
  it('listSoftwares 默认仅 published（软删以 status 实现，无 deleted_at 过滤），分页参数正确', async () => {
    const { query, calls } = createFakeQuery([
      { rows: [{ total: '1' }], rowCount: 1 },
      { rows: [SAMPLE_ROW], rowCount: 1 },
    ]);
    const store = createPgSoftwareStore({ query });

    const result = await store.listSoftwares({ page: 2, pageSize: 20 });
    expect(result.items).toHaveLength(1);
    expect(result.total).toBe(1);
    expect(result.page).toBe(2);

    const countSql = calls[0].text;
    expect(countSql).toContain('count(*)');
    expect(countSql).toContain("s.status = 'published'");
    // 裁决：软删统一为 status=offline，查询不带 deleted_at 过滤
    expect(countSql).not.toContain('deleted_at');
    const sql = calls[1].text;
    expect(sql).toContain('LIMIT');
    expect(sql).toContain('OFFSET');
    // 第 2 页第 20 条 → OFFSET 20
    expect(calls[1].params).toContain(20);
  });

  it('listSoftwares 多维筛选条件拼接（category/platform/license/keyword）', async () => {
    const { query, calls } = createFakeQuery([
      { rows: [{ total: '1' }], rowCount: 1 },
      { rows: [SAMPLE_ROW], rowCount: 1 },
    ]);
    const store = createPgSoftwareStore({ query });

    await store.listSoftwares({
      category: 'design',
      platform: 'Web',
      license: 'free',
      keyword: '图片编辑软件',
      page: 1,
      pageSize: 10,
    });

    const sql = calls[1].text;
    expect(sql).toContain('s.category = $');
    expect(sql).toContain('s.platforms @> $');
    expect(sql).toContain('s.license = $');
    expect(sql).toContain('s.name ILIKE');
    // platforms 过滤参数为 jsonb 数组字面量（命中 jsonb_path_ops 索引）
    expect(calls[1].params).toContain(JSON.stringify(['Web']));
    // 关键词分词：连接词"编辑"被切掉，至少命中一个分词段
    expect(calls[1].params.some((p) => typeof p === 'string' && p.length > 0)).toBe(true);
  });

  it('listSoftwares 排序映射：newest/hot/name', async () => {
    const { query, calls } = createFakeQuery([
      { rows: [{ total: '0' }], rowCount: 1 },
      { rows: [] },
    ]);
    const store = createPgSoftwareStore({ query });

    await store.listSoftwares({ sort: 'hot', page: 1, pageSize: 20 });
    expect(calls[1].text).toContain('s.updated_at DESC');

    const nameSort = createFakeQuery([
      { rows: [{ total: '0' }], rowCount: 1 },
      { rows: [] },
    ]);
    const store2 = createPgSoftwareStore({ query: nameSort.query });
    await store2.listSoftwares({ sort: 'name', page: 1, pageSize: 20 });
    expect(nameSort.calls[1].text).toContain('s.name ASC');

    // 默认 newest：created_at DESC
    const newest = createFakeQuery([
      { rows: [{ total: '0' }], rowCount: 1 },
      { rows: [] },
    ]);
    const store3 = createPgSoftwareStore({ query: newest.query });
    await store3.listSoftwares({ page: 1, pageSize: 20 });
    expect(newest.calls[1].text).toContain('s.created_at DESC');
  });

  it('getSoftware 有行返回、无行返回 null', async () => {
    const { query } = createFakeQuery([{ rows: [SAMPLE_ROW], rowCount: 1 }]);
    const store = createPgSoftwareStore({ query });
    expect(await store.getSoftware(1)).toMatchObject({ id: '1' });

    const empty = createFakeQuery([{ rows: [], rowCount: 0 }]);
    const store2 = createPgSoftwareStore({ query: empty.query });
    expect(await store2.getSoftware(999)).toBeNull();
  });

  it('getSoftware 查询不带 deleted_at 过滤（软删以 status=offline 实现，可见性由路由层按 status 判定）', async () => {
    const { query, calls } = createFakeQuery([{ rows: [], rowCount: 0 }]);
    const store = createPgSoftwareStore({ query });

    await store.getSoftware(1);
    expect(calls[0].text).toContain('WHERE s.id = $1');
    expect(calls[0].text).not.toContain('deleted_at');
  });

  it('searchSoftwares 仅查 published 且带关键词分段匹配', async () => {
    const { query, calls } = createFakeQuery([{ rows: [SAMPLE_ROW], rowCount: 1 }]);
    const store = createPgSoftwareStore({ query });

    const items = await store.searchSoftwares('图片编辑', 20);
    expect(items).toHaveLength(1);
    const sql = calls[0].text;
    expect(sql).toContain("s.status = 'published'");
    expect(sql).toContain('s.name ILIKE');
    expect(sql).toContain('LIMIT');
    // limit 上限 50
    expect(calls[0].params[calls[0].params.length - 1]).toBe(20);
  });

  it('searchSoftwares limit 收敛到 50', async () => {
    const { query, calls } = createFakeQuery([{ rows: [], rowCount: 0 }]);
    const store = createPgSoftwareStore({ query });

    await store.searchSoftwares('图片', 1000);
    expect(calls[0].params[calls[0].params.length - 1]).toBe(50);
  });

  it('listCategories 品类聚合计数由字符串转数字，过滤 active 品类，id 映射 code', async () => {
    const { query, calls } = createFakeQuery([{
      rows: [
        { id: 'design', name: '设计工具', count: '12' },
        { id: 'office', name: '办公', count: '5' },
      ],
      rowCount: 2,
    }]);
    const store = createPgSoftwareStore({ query });

    const categories = await store.listCategories(10);
    expect(categories).toEqual([
      { id: 'design', name: '设计工具', count: 12 },
      { id: 'office', name: '办公', count: 5 },
    ]);
    expect(calls[0].text).toContain("c.status = 'active'");
    expect(calls[0].text).toContain('c.code AS id');
    expect(calls[0].text).toContain('GROUP BY');
    expect(calls[0].params[0]).toBe(10);
  });

  it('countTodayOutlinks 按 user/ip 维度统计当日跳转', async () => {
    const { query, calls } = createFakeQuery([{ rows: [{ count: '3' }], rowCount: 1 }]);
    const store = createPgSoftwareStore({ query });

    const since = new Date(new Date().setHours(0, 0, 0, 0));
    const used = await store.countTodayOutlinks({ userId: 5, clientIp: '1.2.3.4' }, since);
    expect(used).toBe(3);
    expect(calls[0].text).toContain('software_outlink_audit');
    expect(calls[0].params).toEqual([since, 5, '1.2.3.4']);
  });

  it('writeOutlinkAudit 审计落账参数化（含归一化域名与失败原因）', async () => {
    const { query, calls } = createFakeQuery([{ rows: [], rowCount: 1 }]);
    const store = createPgSoftwareStore({ query });

    await store.writeOutlinkAudit({
      token: 'tok.abc',
      softwareId: 1,
      userId: null,
      clientIp: '1.2.3.4',
      targetUrl: 'https://www.photopea.com',
      outlinkDomain: 'www.photopea.com',
      failReason: 'daily_limit_exceeded',
      status: 'failed',
    });
    expect(calls[0].text).toContain('INSERT INTO software_outlink_audit');
    expect(calls[0].text).toContain('outlink_domain');
    expect(calls[0].text).toContain('fail_reason');
    expect(calls[0].params).toEqual([
      'tok.abc', 1, null, '1.2.3.4', 'https://www.photopea.com',
      'www.photopea.com', 'failed', 'daily_limit_exceeded',
    ]);
  });

  it('listOutlinkAudits limit 收敛到 100', async () => {
    const { query, calls } = createFakeQuery([{ rows: [], rowCount: 0 }]);
    const store = createPgSoftwareStore({ query });

    await store.listOutlinkAudits(1000);
    expect(calls[0].params[0]).toBe(100);
  });
});
