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

  describe('软件管理（软件大全）', () => {
    const SOFTWARE_ROW = {
      id: '9',
      name: 'PhotoPea',
      alias: null,
      category: 'design',
      category_name: '设计工具',
      description: '在线图片编辑软件',
      platforms: ['Web'],
      license: 'free',
      price_desc: null,
      official_url: 'https://www.photopea.com',
      outlink_domain: 'www.photopea.com',
      icon_url: null,
      tags: [],
      source: 'manual',
      status: 'pending_review',
      created_at: new Date(),
      updated_at: new Date(),
    };

    it('listSoftwaresAdmin 默认全量视图（不加状态过滤，无软删过滤）', async () => {
      const { query, calls } = createFakeQuery([
        { rows: [{ total: '3' }], rowCount: 1 },
        { rows: [SOFTWARE_ROW], rowCount: 1 },
      ]);
      const store = createPgAdminStore({ query });

      const result = await store.listSoftwaresAdmin({ page: 1, pageSize: 20 });
      expect(result.total).toBe(3);
      expect(result.items).toHaveLength(1);

      // 裁决：软删统一 status=offline，管理端列表不过滤 deleted_at
      expect(calls[0].text).not.toContain('deleted_at');
      expect(calls[0].text).not.toContain('s.status = $');
      expect(calls[1].text).toContain('ORDER BY s.updated_at DESC');
    });

    it('listSoftwaresAdmin 按状态过滤与关键词分词', async () => {
      const { query, calls } = createFakeQuery([
        { rows: [{ total: '1' }], rowCount: 1 },
        { rows: [] },
      ]);
      const store = createPgAdminStore({ query });

      await store.listSoftwaresAdmin({ status: 'pending_review', keyword: '图片编辑', page: 1, pageSize: 20 });
      expect(calls[0].params[0]).toBe('pending_review');
      expect(calls[0].text).toContain('s.status = $1');
      expect(calls[0].text).toContain('s.name ILIKE');
    });

    it('createSoftware 成功：outlink_domain 归一化入库、默认 pending_review', async () => {
      const { query, calls } = createFakeQuery([
        { rows: [{ id: '1' }], rowCount: 1 }, // 品类存在
        { rows: [{ id: '9' }], rowCount: 1 }, // INSERT 命中
        { rows: [SOFTWARE_ROW], rowCount: 1 }, // 回读完整行
      ]);
      const store = createPgAdminStore({ query });

      const result = await store.createSoftware({
        name: 'PhotoPea',
        category: 'design',
        description: '在线图片编辑软件',
        license: 'free',
        official_url: 'https://www.photopea.com/',
      });
      expect(result.ok).toBe(true);
      if (result.ok) expect(result.software.id).toBe('9');

      const insertSql = calls[1].text;
      expect(insertSql).toContain('INSERT INTO software');
      expect(insertSql).toContain("'pending_review'");
      // 归一化域名入库（URL 带路径，域名取 hostname）
      expect(calls[1].params[8]).toBe('www.photopea.com');
      expect(calls[1].params[7]).toBe('https://www.photopea.com/');
    });

    it('createSoftware 重名返回 duplicate_name', async () => {
      const { query } = createFakeQuery([
        { rows: [{ id: '1' }], rowCount: 1 }, // 品类存在
        { rows: [], rowCount: 0 }, // INSERT ON CONFLICT 未命中
      ]);
      const store = createPgAdminStore({ query });

      const result = await store.createSoftware({
        name: 'PhotoPea',
        category: 'design',
        description: 'd',
        license: 'free',
        official_url: 'https://www.photopea.com',
      });
      expect(result).toEqual({ ok: false, error: 'duplicate_name' });
    });

    it('createSoftware 品类不存在返回 invalid_category、URL 非法返回 invalid_url', async () => {
      const { query } = createFakeQuery([{ rows: [], rowCount: 0 }]);
      const store = createPgAdminStore({ query });

      const badCat = await store.createSoftware({
        name: 'A', category: 'nope', description: 'd', license: 'free', official_url: 'https://a.com',
      });
      expect(badCat).toEqual({ ok: false, error: 'invalid_category' });

      const badUrl = await store.createSoftware({
        name: 'A', category: 'design', description: 'd', license: 'free', official_url: 'javascript:alert(1)',
      });
      expect(badUrl).toEqual({ ok: false, error: 'invalid_url' });
    });

    it('updateSoftware 更新外链时 outlink_domain 联动归一化', async () => {
      const { query, calls } = createFakeQuery([
        { rows: [{ id: '9' }], rowCount: 1 }, // 存在
        { rows: [{ id: '9' }], rowCount: 1 }, // UPDATE 命中
        { rows: [SOFTWARE_ROW], rowCount: 1 }, // 回读
      ]);
      const store = createPgAdminStore({ query });

      const result = await store.updateSoftware(9, { official_url: 'https://www.photopea.com/new' });
      expect(result.ok).toBe(true);
      const updateSql = calls[1].text;
      expect(updateSql).toContain('official_url = $');
      expect(updateSql).toContain('outlink_domain = $');
      expect(updateSql).toContain('updated_at = now()');
      expect(calls[1].params).toContain('www.photopea.com');
    });

    it('updateSoftware 不存在返回 not_found、重名返回 duplicate_name', async () => {
      const { query, calls } = createFakeQuery([
        { rows: [], rowCount: 0 }, // 不存在
      ]);
      const store = createPgAdminStore({ query });

      const missing = await store.updateSoftware(999, { name: 'A' });
      expect(missing).toEqual({ ok: false, error: 'not_found' });

      const dupCalls = createFakeQuery([
        { rows: [{ id: '9' }], rowCount: 1 }, // 存在
        { rows: [{ id: '8' }], rowCount: 1 }, // 重名
      ]);
      const store2 = createPgAdminStore({ query: dupCalls.query });
      const dup = await store2.updateSoftware(9, { name: 'Other' });
      expect(dup).toEqual({ ok: false, error: 'duplicate_name' });
      expect(dupCalls.calls[1].text).toContain('id <> $2');
    });

    it('softDeleteSoftware 置 status=offline（无 deleted_at 列）', async () => {
      const { query, calls } = createFakeQuery([{ rows: [{ id: '9' }], rowCount: 1 }]);
      const store = createPgAdminStore({ query });

      const result = await store.softDeleteSoftware(9);
      expect(result.ok).toBe(true);
      expect(calls[0].text).toContain("status = 'offline'");
      expect(calls[0].text).toContain("status <> 'offline'");
      expect(calls[0].text).not.toContain('deleted_at');

      const miss = createFakeQuery([{ rows: [], rowCount: 0 }]);
      const store2 = createPgAdminStore({ query: miss.query });
      expect(await store2.softDeleteSoftware(999)).toEqual({ ok: false });
    });

    it('reviewSoftware approve 流转至 published，未命中返回 ok:false', async () => {
      const { query, calls } = createFakeQuery([{ rows: [{ id: '9' }], rowCount: 1 }]);
      const store = createPgAdminStore({ query });

      const result = await store.reviewSoftware(9, 'approve');
      expect(result.ok).toBe(true);
      expect(calls).toHaveLength(1);
      expect(calls[0].text).toContain("status = 'published'");
      expect(calls[0].text).toContain("status = 'pending_review'");
      // 裁决：software_status_log 本期不建，reviewSoftware 不写状态日志
      expect(calls[0].text).not.toContain('software_status_log');

      const miss = createFakeQuery([{ rows: [], rowCount: 0 }]);
      const store2 = createPgAdminStore({ query: miss.query });
      expect(await store2.reviewSoftware(999, 'approve')).toEqual({ ok: false });
    });

    it('reviewSoftware reject/online 状态流转（不写状态日志）', async () => {
      const { query, calls } = createFakeQuery([
        { rows: [{ id: '9' }], rowCount: 1 },
      ]);
      const store = createPgAdminStore({ query });

      const result = await store.reviewSoftware(9, 'reject', '信息不实');
      expect(result.ok).toBe(true);
      expect(calls).toHaveLength(1);
      expect(calls[0].text).toContain("status = 'rejected'");

      const online = createFakeQuery([{ rows: [{ id: '9' }], rowCount: 1 }]);
      const store2 = createPgAdminStore({ query: online.query });
      const onlineResult = await store2.reviewSoftware(9, 'online');
      expect(onlineResult.ok).toBe(true);
      expect(online.calls[0].text).toContain("IN ('offline', 'rejected')");
    });

  it('listSoftwareOutlinkAudit 联表软件名，limit 上限 100', async () => {
    const { query, calls } = createFakeQuery([{
      rows: [{
        id: '1', token: 't', software_id: '9', software_name: 'PhotoPea', user_id: null,
        client_ip: '::1', target_url: 'u', outlink_domain: 'www.photopea.com',
        status: 'success', fail_reason: null, created_at: new Date(),
      }],
      rowCount: 1,
    }]);
    const store = createPgAdminStore({ query });

    const audits = await store.listSoftwareOutlinkAudit(500);
    expect(audits).toHaveLength(1);
    expect(audits[0].software_name).toBe('PhotoPea');
    expect(audits[0].fail_reason).toBeNull();
    expect(calls[0].text).toContain('software_outlink_audit');
    expect(calls[0].text).toContain('s.name AS software_name');
    expect(calls[0].text).toContain('fail_reason');
    expect(calls[0].params).toEqual([100]);
  });
  });
});
