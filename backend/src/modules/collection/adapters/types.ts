/**
 * 平台采集适配器抽象（W2 采集框架）
 * 采集三级兜底：L1 接口直采（本框架，W2）→ L2 cheerio 结构化解析（W3）→ L3 Playwright 兜底（W3+）。
 * 各平台以适配器实现接入，采集器不感知平台差异。
 */

/** 采集到的原始资源条目（适配器统一输出，字段尽力而为，入库前归一化） */
export interface RawResourceItem {
  /** 资源来源 URL（必填，指纹计算基准） */
  sourceUrl: string;
  /** 资源标题 */
  title: string;
  /** 摘要 */
  summary?: string;
  /** 标签 */
  tags?: string[];
  /** 内容哈希（可选，参与源指纹计算） */
  contentHash?: string;
  /** 截止时间（ISO 字符串，可选） */
  deadlineIso?: string;
  /** 扩展字段（领取方式、配额说明等，原样存 payload） */
  payload?: Record<string, unknown>;
}

/** 采集上下文 */
export interface CollectContext {
  /** 任务类型：全量 / 增量（拍板 C-2：T+1 全量校准 + 全天增量同步） */
  taskType: 'full' | 'increment';
  /** 请求超时（毫秒，来自配置） */
  requestTimeoutMs: number;
  /** 中止信号（调度器停止时取消在途采集） */
  signal?: AbortSignal;
}

/** 平台采集适配器：与 platform.name 对应的稳定编码为键 */
export interface PlatformAdapter {
  /** 平台编码（对应 platform.name，如 'llm_token_demo'） */
  platformCode: string;
  /** 执行一次采集，输出原始资源条目列表 */
  collect(ctx: CollectContext): Promise<RawResourceItem[]>;
}
