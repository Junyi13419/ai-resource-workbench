import { describe, expect, it } from 'vitest';
import { PLATFORM_SEEDS } from './platforms.js';
import { registerPlatformChains } from './register-platforms.js';
import { getChain, listChains } from './registry.js';

describe('PLATFORM_SEEDS（一期 15 家真实平台种子）', () => {
  it('覆盖 15 家平台且编码唯一（LLM 8 + 生图 3 + 语音 2 + 3D 2）', () => {
    expect(PLATFORM_SEEDS).toHaveLength(15);
    const codes = PLATFORM_SEEDS.map((p) => p.code);
    expect(new Set(codes).size).toBe(15);

    const byKind = PLATFORM_SEEDS.reduce<Record<string, number>>((acc, p) => {
      acc[p.kind] = (acc[p.kind] ?? 0) + 1;
      return acc;
    }, {});
    expect(byKind).toEqual({ llm_token: 8, image: 3, voice: 2, '3d': 2 });
  });

  it('每条种子 collect 配置合法（listUrl 必填、分页配置完整）', () => {
    for (const seed of PLATFORM_SEEDS) {
      expect(seed.collect.listUrl).toMatch(/^https?:\/\//);
      expect(seed.collect.pagination?.mode).toBe('next');
      expect(seed.collect.pagination?.nextSelector).toBeTruthy();
      expect(seed.collect.pagination?.maxPages).toBeGreaterThan(0);
    }
  });

  it('平台编码符合 kebab_case（与 platform.name 约定一致）', () => {
    for (const seed of PLATFORM_SEEDS) {
      expect(seed.code).toMatch(/^[a-z0-9]+(_[a-z0-9]+)*$/);
    }
  });
});

describe('registerPlatformChains（平台链注册）', () => {
  it('注册后 15 家平台链全部可见且为三级兜底', () => {
    const count = registerPlatformChains();
    expect(count).toBe(15);

    const chains = listChains();
    expect(chains.length).toBeGreaterThanOrEqual(15);
    for (const seed of PLATFORM_SEEDS) {
      const chain = getChain(seed.code);
      expect(chain, `平台 ${seed.code} 应已注册采集链`).toBeDefined();
      expect(chain!.map((a) => a.level)).toEqual(['L1', 'L2', 'L3']);
    }
  });
});
