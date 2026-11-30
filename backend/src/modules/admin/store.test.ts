import { describe, expect, it, vi } from 'vitest';
import { createPgAdminStore } from './store.js';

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

describe('AdminStore PG 实现（查询构造）', () => {
  it('listResources 默认过滤 pending_review，分页参数正确', async () => {
    const { query, calls } = createFakeQuery([
      { rows: [{ total: '3' }], rowCount: 1 },
      { rows: [{ id: '1', platform_id: '1', platform_name: 'deepseek', title: 't', region: 'domestic', claim_method: 'free', status: 'pending_review', data_status: 'fresh', deadline_at: null, claim_status: null, updated_at: new Date(), created_at: new Date() }], rowCount: 1 },
    ]);
    const store = createPgAdminStore({ query });

    const result = await store.listResources({ page: 1, pageSize: 20 });
    expect(result.total).toBe(3);
    expect(result.items).toHaveLength(1);
    expect(result.items[0].title).toBe('t');

    // 默认 pending_review（参数化，$1 传值）
    expect(calls[0].text).toContain('count(*)');
    expect(calls[0].params).toEqual(['pending_review']);
    expect(calls[1].text).toContain('WHERE r.status = $1');
    expect(calls[1].params).toEqual(['pending_review', 20, 0]);
  });

  it('listResources status=all 不追加状态过滤', async () => {
    const { query, calls } = createFakeQuery([
      { rows: [{ total: '5' }], rowCount: 1 },
      { rows: [] },
    ]);
    const store = createPgAdminStore({ query });

    await store.listResources({ status: 'all', page: 1, pageSize: 20 });
    expect(calls[0].params).toHaveLength(0);
    expect(calls[0].text).not.toContain('WHERE');
  });

  it('approveResource 成功时写状态流转日志', async () => {
    const { query, calls } = createFakeQuery([
      { rows: [{ id: '1' }], rowCount: 1 }, // UPDATE 命中
      { rows: [], rowCount: 1 }, // 状态日志 INSERT
    ]);
    const store = createPgAdminStore({ query });

    const result = await store.approveResource(1);
    expect(result.ok).toBe(true);
    expect(calls[0].text).toContain("status = 'published'");
    expect(calls[0].text).toContain('pending_review');
    expect(calls[1].text).toContain('resource_status_log');
    expect(calls[1].text).toContain('人工审核通过');
  });

  it('approveResource 未命中返回 ok:false', async () => {
    const { query } = createFakeQuery([{ rows: [], rowCount: 0 }]);
    const store = createPgAdminStore({ query });

    const result = await store.approveResource(999);
    expect(result.ok).toBe(false);
  });

  it('rejectResource 带原因写日志', async () => {
    const { query, calls } = createFakeQuery([
      { rows: [{ id: '1' }], rowCount: 1 },
      { rows: [], rowCount: 1 },
    ]);
    const store = createPgAdminStore({ query });

    const result = await store.rejectResource(1, '信息不实');
    expect(result.ok).toBe(true);
    expect(calls[1].params).toEqual([1, '信息不实']);
  });

  it('setResourceOnline 仅允许 offline/rejected 上架', async () => {
    const { query, calls } = createFakeQuery([
      { rows: [{ id: '1' }], rowCount: 1 },
      { rows: [], rowCount: 1 },
    ]);
    const store = createPgAdminStore({ query });

    const result = await store.setResourceOnline(1);
    expect(result.ok).toBe(true);
    expect(calls[0].text).toContain("IN ('offline', 'rejected')");
  });

  it('setResourceOffline 仅允许 published 下架', async () => {
    const { query, calls } = createFakeQuery([
      { rows: [{ id: '1' }], rowCount: 1 },
      { rows: [], rowCount: 1 },
    ]);
    const store = createPgAdminStore({ query });

    const result = await store.setResourceOffline(1);
    expect(result.ok).toBe(true);
    expect(calls[0].text).toContain("status = 'offline'");
    expect(calls[0].text).toContain("WHERE id = $1 AND status = 'published'");
  });

  it('getPlatform 不存在返回 null', async () => {
    const { query } = createFakeQuery([{ rows: [], rowCount: 0 }]);
    const store = createPgAdminStore({ query });

    expect(await store.getPlatform(999)).toBeNull();
  });

  it('listAllPlatforms 返回全量平台（含禁用）', async () => {
    const { query, calls } = createFakeQuery([
      { rows: [{ id: '1', name: 'deepseek', kind: 'llm_token', enabled: true, base_url: 'u', created_at: new Date() }] },
    ]);
    const store = createPgAdminStore({ query });

    const platforms = await store.listAllPlatforms();
    expect(platforms).toHaveLength(1);
    expect(calls[0].text).toContain('FROM platform');
    expect(calls[0].text).not.toContain('WHERE enabled');
  });

  it('setPlatformEnabled 更新 enabled 并刷新 updated_at', async () => {
    const { query, calls } = createFakeQuery([{ rows: [{ id: '1' }], rowCount: 1 }]);
    const store = createPgAdminStore({ query });

    const result = await store.setPlatformEnabled(1, false);
    expect(result.ok).toBe(true);
    expect(calls[0].text).toContain('enabled = $2');
    expect(calls[0].params).toEqual([1, false]);
  });

  it('listCollectTasks / listRedirectAudit 带 limit 上限 100', async () => {
    const { query, calls } = createFakeQuery([
      { rows: [{ id: '1', platform_name: 'deepseek', task_type: 'full', status: 'idle', last_run_at: null, next_run_at: null, created_at: new Date() }] },
      { rows: [{ id: '1', token: 't', user_id: null, client_ip: '::1', target_url: 'u', status: 'success', created_at: new Date(), platform_name: 'deepseek' }] },
    ]);
    const store = createPgAdminStore({ query });

    const tasks = await store.listCollectTasks(500);
    expect(tasks).toHaveLength(1);
    expect(calls[0].params).toEqual([100]);

    const audits = await store.listRedirectAudit(200);
    expect(audits).toHaveLength(1);
    expect(calls[1].params).toEqual([100]);
  });
});
