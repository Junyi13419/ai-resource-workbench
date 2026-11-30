import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPgRedirectStore } from './store.js';

/**
 * 用假 query 断言 PG 实现发起的 SQL 与参数，不依赖真实数据库。
 */
function createFakeQuery() {
  const calls: { sql: string; params: readonly unknown[] }[] = [];
  const query = vi.fn(async (sql: string, params: readonly unknown[] = []) => {
    calls.push({ sql, params });
    if (sql.includes('FROM platform')) {
      return { rows: [{ id: 7, name: '测试平台', base_url: 'https://platform.example.com', enabled: true }], rowCount: 1 } as never;
    }
    if (sql.includes('count(*)::text')) {
      return { rows: [{ count: '19' }], rowCount: 1 } as never;
    }
    if (sql.includes('INSERT INTO redirect_audit')) {
      return { rows: [], rowCount: 1 } as never;
    }
    if (sql.includes('FROM redirect_audit') && sql.includes('ORDER BY')) {
      return { rows: [{ id: 'a1', token: 't', user_id: null, client_ip: '1.2.3.4', target_url: 'https://platform.example.com/x', platform_id: 7, status: 'success', created_at: new Date('2026-11-30T10:00:00Z') }], rowCount: 1 } as never;
    }
    return { rows: [], rowCount: 0 } as never;
  }) as unknown as typeof import('../../db/pool.js').query;
  return { query, calls };
}

describe('redirect/store PG 数据层', () => {
  let svc: ReturnType<typeof createPgRedirectStore>;
  let fake: ReturnType<typeof createFakeQuery>;

  beforeEach(() => {
    fake = createFakeQuery();
    svc = createPgRedirectStore(fake);
  });

  it('getPlatform 按 id 查询 platform 表', async () => {
    const p = await svc.getPlatform(7);
    expect(p?.id).toBe(7);
    expect(p?.base_url).toBe('https://platform.example.com');
    expect(fake.calls[0].sql).toContain('FROM platform');
    expect(fake.calls[0].params).toEqual([7]);
  });

  it('countTodayRedirects 传 since 与维度（userId 优先 / clientIp 兜底）', async () => {
    const since = new Date('2026-11-30T00:00:00Z');
    const used = await svc.countTodayRedirects({ userId: null, clientIp: '1.2.3.4' }, since);
    expect(used).toBe(19);
    expect(fake.calls[0].sql).toContain('redirect_audit');
    expect(fake.calls[0].params).toEqual([since, null, '1.2.3.4']);
  });

  it('countTodayRedirects 登录用户维度传 userId', async () => {
    const since = new Date('2026-11-30T00:00:00Z');
    await svc.countTodayRedirects({ userId: 100, clientIp: '1.2.3.4' }, since);
    expect(fake.calls[0].params).toEqual([since, 100, '1.2.3.4']);
  });

  it('writeAudit 写入六字段', async () => {
    await svc.writeAudit({
      token: 'tok123',
      userId: null,
      clientIp: '1.2.3.4',
      targetUrl: 'https://platform.example.com/x',
      platformId: 7,
      status: 'success',
    });
    const call = fake.calls.find((c) => c.sql.includes('INSERT INTO redirect_audit'));
    expect(call?.params).toEqual(['tok123', null, '1.2.3.4', 'https://platform.example.com/x', 7, 'success']);
  });

  it('listAudits limit 夹紧到 1..100', async () => {
    const rows = await svc.listAudits(0);
    expect(rows.length).toBe(1);
    expect(fake.calls[0].params).toEqual([1]);
  });
});
