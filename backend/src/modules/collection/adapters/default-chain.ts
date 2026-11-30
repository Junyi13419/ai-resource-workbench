import type { PlatformAdapter, PlatformCollectConfig } from './types.js';
import { CheerioAdapter } from './cheerio-adapter.js';
import { HttpFetchAdapter } from './http-adapter.js';
import { PlaywrightAdapter } from './playwright-adapter.js';

/**
 * 默认三级兜底链构建器（W3）
 * 按平台采集配置（platform.config.collect）构建 L1 接口直采 → L2 结构化解析 → L3 渲染兜底；
 * 未配置 listUrl 返回空链，由采集器判定「未配置采集链」转失败。
 * 真实平台可在注册表显式注册自定义链（含签名鉴权、分页等），覆盖默认链。
 */
export function buildDefaultChain(
  platformCode: string,
  platformConfig: Record<string, unknown>,
): PlatformAdapter[] {
  const collect = (platformConfig.collect ?? {}) as PlatformCollectConfig;
  const listUrl = collect.listUrl;
  if (!listUrl) return [];

  const selectors = collect.selectors ?? {};
  const pagination = collect.pagination;
  return [
    new HttpFetchAdapter(platformCode, listUrl, pagination),
    new CheerioAdapter(platformCode, listUrl, selectors, pagination),
    new PlaywrightAdapter(platformCode, listUrl, selectors, pagination),
  ];
}
