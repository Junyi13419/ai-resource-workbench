import { describe, expect, it } from 'vitest';
import { createFallbackAdapter, FallbackAdapter } from './fallback.js';
import type { CollectContext, PlatformAdapter, RawResourceItem } from './types.js';

const ctx: CollectContext = { taskType: 'full', requestTimeoutMs: 5_000 };

function adapter(level: 'L1' | 'L2' | 'L3', behavior: Array<RawResourceItem[] | Error>): PlatformAdapter {
  let i = 0;
  return {
    platformCode: `adapter_${level}`,
    level,
    async collect() {
      const next = behavior[Math.min(i, behavior.length - 1)];
      i++;
      if (next instanceof Error) throw next;
      return next;
    },
  };
}

const item = (url: string): RawResourceItem => ({ sourceUrl: url, title: url });

describe('三级兜底链 FallbackAdapter', () => {
  it('L1 失败降级 L2 并返回结果', async () => {
    const chain = createFallbackAdapter('p', [
      adapter('L1', [new Error('接口 502')]),
      adapter('L2', [[item('https://a.com/1')]]),
    ]);
    const items = await chain.collect(ctx);
    expect(items).toHaveLength(1);
  });

  it('L1 返回空结果同样降级（结构变更场景）', async () => {
    const chain = createFallbackAdapter('p', [
      adapter('L1', [[]]),
      adapter('L2', [[item('https://a.com/1')]]),
    ]);
    expect(await chain.collect(ctx)).toHaveLength(1);
  });

  it('L1/L2 全败时降级 L3 成功', async () => {
    const chain = createFallbackAdapter('p', [
      adapter('L1', [new Error('x')]),
      adapter('L2', [new Error('y')]),
      adapter('L3', [[item('https://a.com/1'), item('https://a.com/2')]]),
    ]);
    expect(await chain.collect(ctx)).toHaveLength(2);
  });

  it('三级全败聚合各级原因抛错', async () => {
    const chain = new FallbackAdapter('p', [
      adapter('L1', [new Error('接口 502')]),
      adapter('L2', [new Error('页面结构变更')]),
      adapter('L3', [new Error('渲染超时')]),
    ]);
    await expect(chain.collect(ctx)).rejects.toThrow(/全部失败/);
    try {
      await chain.collect(ctx);
    } catch (err) {
      const msg = (err as Error).message;
      expect(msg).toContain('L1');
      expect(msg).toContain('L2');
      expect(msg).toContain('L3');
    }
  });

  it('单适配器链直接返回不包装', () => {
    const single = adapter('L1', [[item('https://a.com/1')]]);
    expect(createFallbackAdapter('p', [single])).toBe(single);
  });
});
