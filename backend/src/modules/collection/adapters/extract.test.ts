import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildPageUrl,
  collectPaged,
  extractItems,
  extractNextPageUrl,
  fetchHtmlText,
  parseDeadline,
  DEFAULT_MAX_PAGES,
} from './extract.js';

afterEach(() => {
  vi.unstubAllGlobals();
});

const FIXTURE = `
<ul class="list">
  <li class="item">
    <a class="title" href="/r/1">模型A</a>
    <p class="desc">免费 API 额度</p>
    <span class="tag">llm</span><span class="tag">new</span>
    <time class="deadline">2026-12-31</time>
  </li>
  <li class="item">
    <a class="title" href="/r/2">模型B</a>
    <p class="desc">限时活动</p>
    <time class="deadline">2026年11月30日</time>
  </li>
</ul>`;

const CARD_FIXTURE = `
<div class="grid">
  <a class="motion_card" href="/models/deepseek-ai%2FDeepSeek-V4.1-Flash">
    <div class="cat">DeepSeek 对话</div>
    <div class="meta">deepseek-ai/DeepSeek-V4.1-Flash 发布时间: 2026年09月10日</div>
    <div class="desc">升级版本，原生支持图像</div>
  </a>
  <a class="motion_card" href="/models/MiniMaxAI%2FMiniMax-H3">
    <div class="cat">MiniMax 视频</div>
    <div class="meta">MiniMaxAI/MiniMax-H3 发布时间: 2026年10月01日</div>
  </a>
</div>`;

describe('extractItems（L2/L3 共用结构化提取）', () => {
  it('item 本身为 <a> 卡片时取自身 href 与文本（SSR 卡片型平台）', () => {
    const items = extractItems(
      CARD_FIXTURE,
      { item: 'a.motion_card' },
      'https://platform.com/models',
    );
    expect(items).toHaveLength(2);
    expect(items[0].sourceUrl).toBe('https://platform.com/models/deepseek-ai%2FDeepSeek-V4.1-Flash');
    // item 为 a 且未配 title 选择器时，标题取链接自身文本
    expect(items[0].title).toContain('DeepSeek-V4.1-Flash');
  });

  it('按 item 选择器提取并映射 title/url/summary/tags/deadline', () => {
    const items = extractItems(FIXTURE, {
      item: 'li.item',
      title: '.title',
      url: 'a',
      summary: '.desc',
      tags: '.tag',
      deadline: '.deadline',
    }, 'https://platform.com/list');
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({
      sourceUrl: 'https://platform.com/r/1',
      title: '模型A',
      summary: '免费 API 额度',
      tags: ['llm', 'new'],
      deadlineIso: '2026-12-31',
    });
    expect(items[1].deadlineIso).toBe('2026-11-30');
  });

  it('未配置 item 时退化为同源链接提取（去重、限 200）', () => {
    const items = extractItems('<a href="/a">A</a><a href="/a">A重复</a><a href="https://other.com">外站</a>', {}, 'https://p.com/x');
    expect(items).toHaveLength(1);
    expect(items[0].sourceUrl).toBe('https://p.com/a');
  });

  it('标题缺失时以 URL 兜底', () => {
    const items = extractItems('<ul><li class="item"><a href="/r/9"></a></li></ul>', { item: 'li.item', url: 'a' }, 'https://p.com/x');
    expect(items[0].title).toBe('https://p.com/r/9');
  });
});

describe('parseDeadline', () => {
  it('支持 横线/斜杠/中文日期 格式', () => {
    expect(parseDeadline('2026-12-31')).toBe('2026-12-31');
    expect(parseDeadline('2026/12/31')).toBe('2026-12-31');
    expect(parseDeadline('2026年11月30日')).toBe('2026-11-30');
    expect(parseDeadline('长期有效')).toBe('');
  });
});

describe('fetchHtmlText', () => {
  function mockFetch(contentType: string, body: string, status = 200) {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: status < 400,
        status,
        headers: new Headers({ 'content-type': contentType }),
        text: async () => body,
      }),
    );
  }

  it('HTML 响应返回文本', async () => {
    mockFetch('text/html; charset=utf-8', '<html></html>');
    expect(await fetchHtmlText('https://p.com/x', 5000)).toBe('<html></html>');
  });

  it('非 HTML 内容类型抛错（交由兜底链降级）', async () => {
    mockFetch('application/json', '{}');
    await expect(fetchHtmlText('https://p.com/x', 5000)).rejects.toThrow('期望 HTML');
  });
});

describe('extractNextPageUrl（next 模式翻页）', () => {
  it('按选择器取首个下一页 href 并转绝对链接', () => {
    const html = '<div class="pagination"><a class="next" href="/list?page=2">下一页</a></div>';
    expect(extractNextPageUrl(html, 'https://p.com/list?page=1', 'a.next')).toBe('https://p.com/list?page=2');
  });

  it('无匹配链接返回空串（翻页终止）', () => {
    expect(extractNextPageUrl('<div>无分页</div>', 'https://p.com/list', 'a.next')).toBe('');
  });
});

describe('buildPageUrl（url 模式翻页）', () => {
  it('模板含 {page} 时替换页码', () => {
    expect(buildPageUrl('https://api.com/list?page={page}', 3)).toBe('https://api.com/list?page=3');
  });

  it('模板无 {page} 时追加 page 查询参数', () => {
    expect(buildPageUrl('https://api.com/list', 2)).toBe('https://api.com/list?page=2');
  });
});

describe('collectPaged（分页聚合）', () => {
  it('逐页采集并跨页按 sourceUrl 去重', async () => {
    const pages = new Map<string, string>([
      ['', '<ul><li class="item"><a href="/r/1">A</a></li></ul><a class="next" href="/list?page=2">下一页</a>'],
      ['https://p.com/list?page=2', '<ul><li class="item"><a href="/r/1">A重复</a></li><li class="item"><a href="/r/2">B</a></li></ul>'],
    ]);
    const items = await collectPaged(
      async (pageUrl) => {
        const key = pageUrl || '';
        const html = pages.get(key) ?? '<html></html>';
        const next = key
          ? ''
          : extractNextPageUrl(html, 'https://p.com/list', 'a.next');
        return { html, pageUrl: key || 'https://p.com/list', nextUrl: next };
      },
      { item: 'li.item', title: 'a', url: 'a' },
      DEFAULT_MAX_PAGES,
    );
    expect(items.map((i) => i.title)).toEqual(['A', 'B']);
  });

  it('翻页次数受 maxPages 上限保护', async () => {
    let calls = 0;
    const items = await collectPaged(
      async (_pageUrl) => {
        calls++;
        return {
          html: `<ul><li class="item"><a href="/r/${calls}">X</a></li></ul><a class="next" href="/list?page=${calls + 1}">下一页</a>`,
          pageUrl: 'https://p.com/list',
          nextUrl: `https://p.com/list?page=${calls + 1}`,
        };
      },
      { item: 'li.item', title: 'a', url: 'a' },
      3,
    );
    // 首页 + 2 次翻页 = 3 次抓取
    expect(calls).toBe(3);
    expect(items).toHaveLength(3);
  });
});
