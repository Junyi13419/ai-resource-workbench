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

  it('配置 next 分页时逐页采集并跨页去重', async () => {
    const page1 = '<ul><li class="item"><a href="/r/1">A</a></li></ul><a class="next" href="/list?page=2">下一页</a>';
    const page2 = '<ul><li class="item"><a href="/r/1">A重复</a></li><li class="item"><a href="/r/2">B</a></li></ul>';
    vi.stubGlobal(
      'fetch',
      vi.fn()
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'text/html' }),
          text: async () => page1,
        })
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'text/html' }),
          text: async () => page2,
        }),
    );
    const adapter = new CheerioAdapter(
      'demo',
      'https://platform.com/list',
      { item: 'li.item', title: 'a', url: 'a' },
      { mode: 'next', nextSelector: 'a.next', maxPages: 3 },
    );
    const items = await adapter.collect(ctx);
    expect(items.map((i) => i.title)).toEqual(['A', 'B']);
  });

  it('未配置分页时仅采第一页', async () => {
    mockHtml('<ul><li class="item"><a href="/r/1">A</a></li></ul><a class="next" href="/list?page=2">下一页</a>');
    const adapter = new CheerioAdapter('demo', 'https://platform.com/list', { item: 'li.item', title: 'a', url: 'a' });
    const items = await adapter.collect(ctx);
    expect(items).toHaveLength(1);
  });
});
