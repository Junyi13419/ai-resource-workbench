import { afterEach, describe, expect, it, vi } from 'vitest';
import { extractItems, fetchHtmlText, parseDeadline } from './extract.js';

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

describe('extractItems（L2/L3 共用结构化提取）', () => {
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
