import type {
  CollectContext,
  PaginationConfig,
  PlatformAdapter,
  RawResourceItem,
  SelectorConfig,
} from './types.js';
import { collectPaged, extractNextPageUrl, fetchHtmlText, DEFAULT_MAX_PAGES } from './extract.js';

/**
 * L2 cheerio 结构化采集适配器（W3 兜底第二级，W3 采集分页）
 * 抓取静态 HTML 列表页，按平台声明的选择器配置提取结构化条目；
 * 零选择器配置时退化为同源链接提取（骨架可跑通，真实平台 W3+ 补选择器）。
 * 配置 pagination.mode='next' 时按 nextSelector 翻页，跨页按 sourceUrl 去重。
 */
export class CheerioAdapter implements PlatformAdapter {
  readonly level = 'L2' as const;

  constructor(
    public platformCode: string,
    private listUrl: string,
    private selectors: SelectorConfig = {},
    private pagination?: PaginationConfig,
  ) {}

  async collect(ctx: CollectContext): Promise<RawResourceItem[]> {
    const maxPages = this.pagination?.maxPages ?? DEFAULT_MAX_PAGES;
    const nextSelector = this.pagination?.nextSelector ?? '';

    return collectPaged(
      async (pageUrl) => {
        const url = pageUrl || this.listUrl;
        const html = await fetchHtmlText(url, ctx.requestTimeoutMs, ctx.signal);
        const nextUrl = nextSelector ? extractNextPageUrl(html, url, nextSelector) : '';
        return { html, pageUrl: url, nextUrl };
      },
      this.selectors,
      maxPages,
    );
  }
}
