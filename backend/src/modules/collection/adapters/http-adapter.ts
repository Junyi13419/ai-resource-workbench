import type { CollectContext, PlatformAdapter, RawResourceItem } from './types.js';

/**
 * 通用 HTTP 采集适配器（L1 接口直采，采集框架默认实现，W2）
 * - 配置化列表地址：平台开通接口后仅需注入 listUrl 即可接入；
 * - JSON 响应：识别数组或 {items/list/data} 包裹，映射 url/title/summary 等字段；
 * - HTML 响应：提取同源链接作为候选条目（粗提取，结构化解析由 L2 适配器在 W3 替换）。
 * 真实平台适配器（各平台专有字段、签名鉴权等）在 W3 按同接口实现并注册，替换/补充本适配器。
 */
export class HttpFetchAdapter implements PlatformAdapter {
  constructor(
    public platformCode: string,
    private listUrl: string,
  ) {}

  async collect(ctx: CollectContext): Promise<RawResourceItem[]> {
    const res = await fetch(this.listUrl, {
      signal: ctx.signal ?? AbortSignal.timeout(ctx.requestTimeoutMs),
      headers: {
        'user-agent': 'ai-resource-workbench-collector/0.1',
        accept: 'application/json, text/html;q=0.9',
      },
    });
    if (!res.ok) {
      throw new Error(`列表接口返回 HTTP ${res.status}`);
    }

    const contentType = res.headers.get('content-type') ?? '';
    if (contentType.includes('application/json')) {
      return this.parseJson(await res.json());
    }
    return this.parseHtml(await res.text());
  }

  private parseJson(data: unknown): RawResourceItem[] {
    const arr = Array.isArray(data) ? data : pickArray(data);
    return arr
      .filter((it): it is Record<string, unknown> => !!it && typeof it === 'object')
      .map((it) => {
        const url = str(it.url ?? it.sourceUrl ?? it.link ?? it.href);
        if (!url) return null;
        const summary = str(it.summary ?? it.description ?? it.desc);
        const tags = Array.isArray(it.tags) ? it.tags.map(String) : undefined;
        const item: RawResourceItem = {
          sourceUrl: url,
          title: str(it.title ?? it.name ?? it.title_text) ?? url,
          payload: { raw: it },
        };
        if (summary) item.summary = summary;
        if (tags) item.tags = tags;
        return item;
      })
      .filter((x): x is RawResourceItem => x !== null);
  }

  private parseHtml(html: string): RawResourceItem[] {
    const origin = new URL(this.listUrl).origin;
    const seen = new Set<string>();
    const items: RawResourceItem[] = [];
    const re = /<a\b[^>]*href=["']([^"'#]+)["'][^>]*>([^<]{0,120})<\/a>/gi;
    let m: RegExpExecArray | null;
    while ((m = re.exec(html)) !== null && items.length < 200) {
      const href = m[1];
      if (!href || href.startsWith('javascript:') || href.startsWith('#')) continue;
      const abs = new URL(href, this.listUrl).toString();
      if (!abs.startsWith(origin) || seen.has(abs)) continue;
      seen.add(abs);
      items.push({ sourceUrl: abs, title: decodeEntities(m[2]).trim() || abs });
    }
    return items;
  }
}

function pickArray(data: unknown): unknown[] {
  if (data && typeof data === 'object') {
    for (const key of ['items', 'list', 'data', 'results']) {
      const v = (data as Record<string, unknown>)[key];
      if (Array.isArray(v)) return v;
    }
  }
  return [];
}

function str(v: unknown): string | undefined {
  return typeof v === 'string' && v.trim() ? v.trim() : undefined;
}

function decodeEntities(s: string): string {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}
