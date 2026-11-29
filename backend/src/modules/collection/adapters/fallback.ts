import type { CollectContext, PlatformAdapter, RawResourceItem } from './types.js';

/**
 * 三级兜底链（W3）
 * 按 L1 → L2 → L3 顺序尝试：某级抛错或返回空结果即降级下一级；
 * 全部失败时聚合各级原因抛出，交由采集器转告警（拍板 C-5）。
 */
export class FallbackAdapter implements PlatformAdapter {
  constructor(
    public platformCode: string,
    public readonly chain: PlatformAdapter[],
  ) {}

  get level(): 'L1' | 'L2' | 'L3' {
    return this.chain[0]?.level ?? 'L1';
  }

  async collect(ctx: CollectContext): Promise<RawResourceItem[]> {
    const failures: string[] = [];
    for (const adapter of this.chain) {
      const label = `${adapter.level}(${adapter.platformCode})`;
      try {
        const items = await adapter.collect(ctx);
        if (items.length > 0) {
          return items;
        }
        failures.push(`${label}: 空结果`);
      } catch (err) {
        failures.push(`${label}: ${String(err)}`);
      }
    }
    throw new Error(`采集链全部失败（${this.chain.length} 级兜底均未取到数据）：${failures.join('；')}`);
  }
}

/** 组装兜底链：单适配器直接返回，多适配器包成 FallbackAdapter */
export function createFallbackAdapter(
  platformCode: string,
  chain: PlatformAdapter[],
): PlatformAdapter {
  if (chain.length === 1) return chain[0];
  return new FallbackAdapter(platformCode, chain);
}
