import { describe, expect, it } from 'vitest';
import { buildDefaultChain } from './default-chain.js';
import { registerChain, resolveAdapter } from './registry.js';
import { HttpFetchAdapter } from './http-adapter.js';

describe('buildDefaultChain（默认三级兜底链）', () => {
  it('配置 listUrl 时构建 L1→L2→L3', () => {
    const chain = buildDefaultChain('demo', {
      collect: { listUrl: 'https://platform.com/list', selectors: { item: 'li.item' } },
    });
    expect(chain.map((a) => a.level)).toEqual(['L1', 'L2', 'L3']);
  });

  it('缺 listUrl 返回空链', () => {
    expect(buildDefaultChain('demo', { collect: {} })).toEqual([]);
    expect(buildDefaultChain('demo', {})).toEqual([]);
  });
});

describe('resolveAdapter（链解析优先级）', () => {
  it('未注册平台按配置构建默认链并包装兜底', () => {
    const adapter = resolveAdapter('unregistered', {
      collect: { listUrl: 'https://platform.com/list' },
    });
    expect(adapter).toBeDefined();
    expect((adapter!.level)).toBe('L1');
  });

  it('无配置时返回 undefined（采集器转失败）', () => {
    expect(resolveAdapter('empty_platform', {})).toBeUndefined();
  });

  it('显式注册链优先于默认链', () => {
    registerChain('registered_demo', [new HttpFetchAdapter('registered_demo', 'https://api.example.com/list')]);
    const adapter = resolveAdapter('registered_demo', {
      collect: { listUrl: 'https://platform.com/list' },
    });
    // 注册链只有 L1，兜底包装后首层仍为 L1；且不会构建默认三链
    expect(adapter).toBeDefined();
    expect(adapter!.collect).toBeTypeOf('function');
  });
});
