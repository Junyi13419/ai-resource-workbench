import { describe, expect, it, vi } from 'vitest';
import { createPgUserConversionStore, isValidSubscriptionTarget, type UserConversionStore } from './conversion.js';

type QueryFn = typeof import('../../db/pool.js').query;

/** 用假 query 断言 SQL 与参数（对齐 resources/redirect store 测试手法） */
function createFakeQuery() {
  const calls: Array<{ text: string; params: unknown[] }> = [];
  const query = vi.fn(async (text: string, params: readonly unknown[] = []) => {
    calls.push({ text, params: [...params] });
    return { rows: [] as never[], rowCount: 0 } as never;
  });
  return { query: query as unknown as QueryFn, calls };
}

describe('转化 store（W5 领取/收藏/订阅）', () => {
  it('订阅 target 格式校验', () => {
    expect(isValidSubscriptionTarget('platform:deepseek')).toBe(true);
    expect(isValidSubscriptionTarget('tag:llm')).toBe(true);
    expect(isValidSubscriptionTarget('tag:免费额度')).toBe(true);
    expect(isValidSubscriptionTarget('bad')).toBe(false);
    expect(isValidSubscriptionTarget('platform:')).toBe(false);
    expect(isValidSubscriptionTarget('tag:a b')).toBe(false);
  });

  it('claimResource 资源不存在返回 ok=false', async () => {
    const { query, calls } = createFakeQuery();
    const store = createPgUserConversionStore({ query });

    const result = await store.claimResource(1, 999);
    expect(result.ok).toBe(false);
    expect(calls[0].text).toContain('FROM resource');
  });

  it('claimResource 幂等：已是本人领取不更新', async () => {
    let selectCount = 0;
    const query = vi.fn(async (text: string, _params: readonly unknown[] = []) => {
      selectCount += 1;
      if (text.includes('SELECT claim_user_id')) {
        return { rows: [{ claim_user_id: '1', claim_status: 'claimed' }], rowCount: 1 } as never;
      }
      return { rows: [], rowCount: 0 } as never;
    });
    const store = createPgUserConversionStore({ query: query as unknown as QueryFn });

    const result = await store.claimResource(1, 10);
    expect(result).toEqual({ ok: true, alreadyClaimed: true });
    expect(selectCount).toBe(1); // 未触发 UPDATE
  });

  it('claimResource 他人/未领取时执行 UPDATE', async () => {
    const query = vi.fn(async (text: string, _params: readonly unknown[] = []) => {
      if (text.includes('SELECT claim_user_id')) {
        return { rows: [{ claim_user_id: '2', claim_status: 'claimed' }], rowCount: 1 } as never;
      }
      return { rows: [], rowCount: 1 } as never;
    });
    const store = createPgUserConversionStore({ query: query as unknown as QueryFn });

    const result = await store.claimResource(1, 10);
    expect(result).toEqual({ ok: true, alreadyClaimed: false });
    const updateCall = query.mock.calls.find(([t]) => t.includes('UPDATE resource'));
    expect(updateCall).toBeDefined();
  });

  it('addSubscription 插入 SQL 携带 user_id 与 plan', async () => {
    const { query, calls } = createFakeQuery();
    const store = createPgUserConversionStore({ query });

    await store.addSubscription(3, 'platform:deepseek');
    const insert = calls.find((c) => c.text.includes('INSERT INTO subscription'));
    expect(insert).toBeDefined();
    expect(insert!.params).toContain(3);
    expect(insert!.params).toContain('platform:deepseek');
  });

  it('removeSubscription 按 id 与 user_id 删除', async () => {
    const { query, calls } = createFakeQuery();
    const store = createPgUserConversionStore({ query });

    await store.removeSubscription(3, 7);
    const del = calls.find((c) => c.text.includes('DELETE FROM subscription'));
    expect(del).toBeDefined();
    expect(del!.params).toContain(7);
    expect(del!.params).toContain(3);
  });

  it('createPgUserConversionStore 返回完整接口', () => {
    const { query } = createFakeQuery();
    const store: UserConversionStore = createPgUserConversionStore({ query });
    expect(typeof store.claimResource).toBe('function');
    expect(typeof store.listClaims).toBe('function');
    expect(typeof store.addFavorite).toBe('function');
    expect(typeof store.removeFavorite).toBe('function');
    expect(typeof store.listFavorites).toBe('function');
    expect(typeof store.addSubscription).toBe('function');
    expect(typeof store.listSubscriptions).toBe('function');
    expect(typeof store.removeSubscription).toBe('function');
  });
});
