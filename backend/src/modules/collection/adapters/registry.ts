import type { PlatformAdapter } from './types.js';
import { createFallbackAdapter } from './fallback.js';
import { buildDefaultChain } from './default-chain.js';

/**
 * 采集适配器注册表（W2 单适配器注册，W3 升级为「链注册 + 解析」）
 * 显式注册的平台链优先；未注册平台按 platform.config.collect 构建默认三级兜底链。
 */
const chains = new Map<string, PlatformAdapter[]>();

/** 注册平台采集链（同编码重复注册时覆盖，便于热插拔调试） */
export function registerChain(platformCode: string, chain: PlatformAdapter[]): void {
  chains.set(platformCode.toLowerCase(), chain);
}

/** 查显式注册链（大小写不敏感） */
export function getChain(platformCode: string): PlatformAdapter[] | undefined {
  return chains.get(platformCode.toLowerCase());
}

/**
 * 解析平台的采集执行器：
 * 1. 显式注册链优先；2. 否则按平台配置构建默认三级兜底链；3. 均无则返回 undefined（采集器转失败）。
 * 返回值已包好兜底降级逻辑，采集器直接调用 collect。
 */
export function resolveAdapter(
  platformCode: string,
  platformConfig: Record<string, unknown>,
): PlatformAdapter | undefined {
  const chain = getChain(platformCode) ?? buildDefaultChain(platformCode, platformConfig);
  if (chain.length === 0) return undefined;
  return createFallbackAdapter(platformCode, chain);
}

/** 已注册链概览（框架自检与运维排查用） */
export function listChains(): Array<{ platformCode: string; levels: string[] }> {
  return [...chains.entries()].map(([platformCode, chain]) => ({
    platformCode,
    levels: chain.map((a) => a.level),
  }));
}
