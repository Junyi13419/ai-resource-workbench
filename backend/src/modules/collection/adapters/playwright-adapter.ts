import type {
  CollectContext,
  PaginationConfig,
  PlatformAdapter,
  RawResourceItem,
  SelectorConfig,
} from './types.js';
import { collectPaged, extractNextPageUrl, DEFAULT_MAX_PAGES } from './extract.js';

/**
 * L3 Playwright 渲染兜底适配器（W3 兜底第三级，W3 采集分页）
 * 面向 JS 渲染的列表页：无头浏览器加载页面，等待渲染完成后取 DOM，
 * 复用 L2 同款选择器提取。浏览器实例在一次采集内复用，逐页渲染翻页。
 * playwright 为懒加载——仅实际触发 L3 时才要求运行环境已安装浏览器
 * （npx playwright install chromium），构建与单测不依赖浏览器二进制。
 */
export class PlaywrightAdapter implements PlatformAdapter {
  readonly level = 'L3' as const;

  constructor(
    public platformCode: string,
    private listUrl: string,
    private selectors: SelectorConfig = {},
    private pagination?: PaginationConfig,
  ) {}

  async collect(ctx: CollectContext): Promise<RawResourceItem[]> {
    const { chromium } = await import('playwright');

    const browser = await chromium.launch({ headless: true });
    try {
      const page = await browser.newPage({
        userAgent: 'ai-resource-workbench-collector/0.1 (headless)',
      });
      const maxPages = this.pagination?.maxPages ?? DEFAULT_MAX_PAGES;
      const nextSelector = this.pagination?.nextSelector ?? '';

      return await collectPaged(
        async (pageUrl) => {
          const url = pageUrl || this.listUrl;
          await page.goto(url, {
            waitUntil: 'domcontentloaded',
            timeout: ctx.requestTimeoutMs,
            signal: ctx.signal,
          });
          // 尽量等网络静默；超时不阻塞（渲染内容可能已就绪）
          await page
            .waitForLoadState('networkidle', { timeout: Math.min(5_000, ctx.requestTimeoutMs) })
            .catch(() => undefined);
          const html = await page.content();
          const nextUrl = nextSelector ? extractNextPageUrl(html, url, nextSelector) : '';
          return { html, pageUrl: url, nextUrl };
        },
        this.selectors,
        maxPages,
      );
    } finally {
      await browser.close();
    }
  }
}
