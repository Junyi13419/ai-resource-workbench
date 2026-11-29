import type { PlatformAdapter } from './types.js';

/**
 * 采集适配器注册表（W2）
 * 平台适配器在服务启动或模块加载时注册；采集器按 platform.name 查表执行。
 */
const adapters = new Map<string, PlatformAdapter>();

/** 注册适配器（同编码重复注册时覆盖，便于热插拔调试） */
export function registerAdapter(adapter: PlatformAdapter): void {
  adapters.set(adapter.platformCode.toLowerCase(), adapter);
}

/** 按平台编码取适配器（大小写不敏感） */
export function getAdapter(platformCode: string): PlatformAdapter | undefined {
  return adapters.get(platformCode.toLowerCase());
}

/** 已注册适配器编码列表（框架自检与运维排查用） */
export function listAdapters(): string[] {
  return [...adapters.keys()];
}
