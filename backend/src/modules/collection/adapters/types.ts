/**
 * 平台采集适配器抽象（W2 采集框架，W3 三级兜底）
 * 采集三级兜底：L1 接口直采（HTTP JSON，W2）→ L2 cheerio 结构化解析（W3）→ L3 Playwright 渲染兜底（W3）。
 * 各平台以适配器实现接入，采集器不感知平台差异；兜底链见 fallback.ts。
 */

/** 采集层级标识 */
export type CollectLevel = 'L1' | 'L2' | 'L3';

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
  /** 采集层级：L1 接口直采 / L2 结构化解析 / L3 渲染兜底 */
  level: CollectLevel;
  /** 执行一次采集，输出原始资源条目列表 */
  collect(ctx: CollectContext): Promise<RawResourceItem[]>;
}

/** L2/L3 结构化解析选择器配置（对应 platform.config.collect.selectors） */
export interface SelectorConfig {
  /** 列表项选择器；缺省时退化为同源链接提取 */
  item?: string;
  /** 标题选择器（item 内，取文本） */
  title?: string;
  /** 链接选择器（item 内；缺省取第一个 <a> 的 href） */
  url?: string;
  /** 摘要选择器（item 内，取文本） */
  summary?: string;
  /** 标签选择器（item 内，多元素取文本，支持逗号分隔） */
  tags?: string;
  /** 截止时间选择器（item 内，取文本后解析为 ISO） */
  deadline?: string;
}

/** 平台采集配置（platform.config.collect 段） */
export interface PlatformCollectConfig {
  /** 列表页/接口地址 */
  listUrl?: string;
  /** L2/L3 结构化解析选择器 */
  selectors?: SelectorConfig;
  /** 列表分页配置（缺省不分页，仅采第一页） */
  pagination?: PaginationConfig;
}

/**
 * 列表分页配置（W3 采集分页）
 * - next 模式（L2/L3 默认）：按 nextSelector 在页面内找「下一页」链接，翻页至无链接或达 maxPages；
 * - url 模式（L1/接口型）：按 urlTemplate 构造翻页地址，{page} 占位替换为页码。
 */
export interface PaginationConfig {
  /** 分页模式 */
  mode: 'next' | 'url';
  /** next 模式：下一页链接选择器（取首个匹配的 href） */
  nextSelector?: string;
  /** url 模式：翻页地址模板，{page} 为页码占位（页码从 1 起） */
  urlTemplate?: string;
  /** 最大翻页数上限（含首页），缺省 5，防止无限翻页失控 */
  maxPages?: number;
}
