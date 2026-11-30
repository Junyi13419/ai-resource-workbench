import { registerChain } from './registry.js';
import { buildDefaultChain } from './default-chain.js';
import { PLATFORM_SEEDS } from './platforms.js';

/**
 * 一期 15 家真实平台采集链注册（W3 真实平台适配器接入）
 * 启动时按平台种子配置构建默认三级兜底链并显式注册，
 * 使 /api/v1/collect/adapters 自检可见、采集器解析走显式注册链。
 * 平台配置变更（listUrl/选择器/分页）后重启即生效，无需改代码。
 */
export function registerPlatformChains(): number {
  for (const seed of PLATFORM_SEEDS) {
    const chain = buildDefaultChain(seed.code, { collect: seed.collect } as Record<string, unknown>);
    if (chain.length > 0) {
      registerChain(seed.code, chain);
    }
  }
  return PLATFORM_SEEDS.length;
}
