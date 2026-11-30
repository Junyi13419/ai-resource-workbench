import { afterEach, describe, expect, it, vi } from 'vitest';
import { HttpFetchAdapter } from './http-adapter.js';

afterEach(() => {
  vi.unstubAllGlobals();
});

/** 构造 fetch 桩响应 */
function mockFetch(contentType: string, body: string, status = 200) {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue({
      ok: status < 400,
      status,
      headers: new Headers({ 'content-type': contentType }),
      json: async () => JSON.parse(body),
      text: async () => body,
    }),
  );
}

describe('HttpFetchAdapter（L1 接口直采，W3 收紧为纯 JSON）', () => {
  const adapter = new HttpFetchAdapter('demo', 'https://platform.com/api/list');
  const ctx = { taskType: 'full' as const, requestTimeoutMs: 5_000 };

  it('level 为 L1', () => {
    expect(adapter.level).toBe('L1');
  });

  it('解析 JSON 数组响应并映射字段', async () => {
    mockFetch('application/json', JSON.stringify([
      { url: 'https://platform.com/r/1', title: '模型A', tags: ['llm'] },
      { sourceUrl: 'https://platform.com/r/2', name: '模型B' },
    ]));
    const items = await adapter.collect(ctx);
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({ sourceUrl: 'https://platform.com/r/1', title: '模型A', tags: ['llm'] });
    expect(items[1]).toMatchObject({ sourceUrl: 'https://platform.com/r/2', title: '模型B' });
  });

  it('识别 items/data 包裹的 JSON', async () => {
    mockFetch('application/json', JSON.stringify({ data: [{ link: 'https://platform.com/r/9', title: 'X' }] }));
    const items = await adapter.collect(ctx);
    expect(items).toHaveLength(1);
    expect(items[0].sourceUrl).toBe('https://platform.com/r/9');
  });

  it('HTML 响应抛错转交 L2/L3 兜底（W3 起 HTML 归 L2）', async () => {
    mockFetch('text/html', '<a href="/r/1">资源一</a>');
    await expect(adapter.collect(ctx)).rejects.toThrow('转交 L2/L3 兜底');
  });

  it('非 2xx 响应抛错（触发上层重试）', async () => {
    mockFetch('application/json', '{}', 500);
    await expect(adapter.collect(ctx)).rejects.toThrow('HTTP 500');
  });

  it('配置 url 分页时逐页采集并跨页去重，空页终止', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn()
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => [{ url: 'https://platform.com/r/1', title: 'A' }],
          text: async () => '',
        })
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => [{ url: 'https://platform.com/r/1', title: 'A重复' }, { url: 'https://platform.com/r/2', title: 'B' }],
          text: async () => '',
        })
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => [],
          text: async () => '',
        }),
    );
    const paged = new HttpFetchAdapter('demo', 'https://platform.com/api/list', {
      mode: 'url',
      urlTemplate: 'https://platform.com/api/list?page={page}',
      maxPages: 3,
    });
    const items = await paged.collect(ctx);
    expect(items.map((i) => i.title)).toEqual(['A', 'B']);
  });
});
