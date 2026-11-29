import { afterEach, describe, expect, it, vi } from 'vitest';
import { CheerioAdapter } from './cheerio-adapter.js';

afterEach(() => {
  vi.unstubAllGlobals();
});

function mockHtml(body: string, status = 200) {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue({
      ok: status < 400,
      status,
      headers: new Headers({ 'content-type': 'text/html; charset=utf-8' }),
      text: async () => body,
    }),
  );
}

describe('CheerioAdapter（L2 结构化解析）', () => {
  const ctx = { taskType: 'full' as const, requestTimeoutMs: 5_000 };

  it('抓取静态 HTML 并按选择器输出条目', async () => {
    mockHtml('<ul><li class="item"><a href="/r/1">模型A</a></li><li class="item"><a href="/r/2">模型B</a></li></ul>');
    const adapter = new CheerioAdapter('demo', 'https://platform.com/list', {
      item: 'li.item',
      title: 'a',
      url: 'a',
    });
    expect(adapter.level).toBe('L2');
    const items = await adapter.collect(ctx);
    expect(items.map((i) => i.title)).toEqual(['模型A', '模型B']);
  });

  it('列表页 500 时抛错（交由兜底链降级 L3）', async () => {
    mockHtml('', 500);
    const adapter = new CheerioAdapter('demo', 'https://platform.com/list', {});
    await expect(adapter.collect(ctx)).rejects.toThrow('HTTP 500');
  });
});
