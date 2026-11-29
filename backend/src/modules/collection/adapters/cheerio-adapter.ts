import type { CollectContext, PlatformAdapter, RawResourceItem, SelectorConfig } from './types.js';
import { extractItems, fetchHtmlText } from './extract.js';

/**
 * L2 cheerio 结构化采集适配器（W3 兜底第二级）
 * 抓取静态 HTML 列表页，按平台声明的选择器配置提取结构化条目；
 * 零选择器配置时退化为同源链接提取（骨架可跑通，真实平台 W3+ 补选择器）。
 */
export class CheerioAdapter implements PlatformAdapter {
  readonly level = 'L2' as const;

  constructor(
    public platformCode: string,
    private listUrl: string,
    private selectors: SelectorConfig = {},
  ) {}

  async collect(ctx: CollectContext): Promise<RawResourceItem[]> {
    const html = await fetchHtmlText(this.listUrl, ctx.requestTimeoutMs, ctx.signal);
    return extractItems(html, this.selectors, this.listUrl);
  }
}
