import type { CollectContext, PlatformAdapter, RawResourceItem } from './types.js';

/**
 * L1 接口直采适配器（W2 框架默认，W3 收紧为纯 JSON 接口）
 * 平台开通 JSON 接口后仅需注入 listUrl 即可接入；非 JSON 响应抛错，由兜底链降级到 L2/L3。
 * 各平台专有字段、签名鉴权等由真实平台适配器按同接口实现并注册，替换本默认实现。
 */
export class HttpFetchAdapter implements PlatformAdapter {
  readonly level = 'L1' as const;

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
    if (!contentType.includes('application/json')) {
      // 非 JSON 接口：交由兜底链降级 L2（HTML 结构化解析）/ L3（渲染兜底）
      throw new Error(`期望 JSON 接口响应，实际为 ${contentType || '未知类型'}，转交 L2/L3 兜底`);
    }
    return this.parseJson(await res.json());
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
