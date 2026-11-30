import { describe, expect, it, vi } from 'vitest';

/**
 * L3 Playwright 适配器单测：vi.mock 拦截 playwright，
 * 验证渲染流程（goto → networkidle → content）与渲染后 DOM 复用 L2 选择器提取，无需真实浏览器。
 */
const h = vi.hoisted(() => {
  const goto = vi.fn().mockResolvedValue(undefined);
  const waitForLoadState = vi.fn().mockResolvedValue(undefined);
  const content = vi.fn().mockResolvedValue(
    '<ul><li class="item"><a href="/r/1">渲染模型A</a></li><li class="item"><a href="/r/2">渲染模型B</a></li></ul>',
  );
  const newPage = vi.fn().mockResolvedValue({ goto, waitForLoadState, content });
  const close = vi.fn().mockResolvedValue(undefined);
  const launch = vi.fn().mockResolvedValue({ newPage, close });
  return { goto, waitForLoadState, content, newPage, close, launch };
});

vi.mock('playwright', () => ({ chromium: { launch: h.launch } }));

import { PlaywrightAdapter } from './playwright-adapter.js';

describe('PlaywrightAdapter（L3 渲染兜底）', () => {
  it('渲染页面后按 L2 选择器提取，且浏览器正确关闭', async () => {
    const adapter = new PlaywrightAdapter('demo', 'https://platform.com/list', {
      item: 'li.item',
      title: 'a',
      url: 'a',
    });
    expect(adapter.level).toBe('L3');

    const items = await adapter.collect({ taskType: 'full', requestTimeoutMs: 10_000 });
    expect(items.map((i) => i.title)).toEqual(['渲染模型A', '渲染模型B']);
    expect(items[0].sourceUrl).toBe('https://platform.com/r/1');

    expect(h.launch).toHaveBeenCalledOnce();
    expect(h.goto).toHaveBeenCalledWith('https://platform.com/list', expect.objectContaining({ waitUntil: 'domcontentloaded' }));
    expect(h.close).toHaveBeenCalledOnce();
  });

  it('渲染失败时确保浏览器关闭（finally）', async () => {
    h.newPage.mockRejectedValueOnce(new Error('浏览器启动失败'));
    const adapter = new PlaywrightAdapter('demo', 'https://platform.com/list', {});
    await expect(
      adapter.collect({ taskType: 'full', requestTimeoutMs: 10_000 }),
    ).rejects.toThrow('浏览器启动失败');
    expect(h.close).toHaveBeenCalled();
  });

  it('配置 next 分页时渲染多页并跨页去重', async () => {
    // 清零历史用例的调用计数
    h.goto.mockClear();
    h.content.mockReset();
    h.content.mockResolvedValueOnce(
      '<ul><li class="item"><a href="/r/1">渲染A</a></li></ul><a class="next" href="/list?page=2">下一页</a>',
    );
    h.content.mockResolvedValueOnce(
      '<ul><li class="item"><a href="/r/1">渲染A重复</a></li><li class="item"><a href="/r/2">渲染B</a></li></ul>',
    );
    const adapter = new PlaywrightAdapter(
      'demo',
      'https://platform.com/list',
      { item: 'li.item', title: 'a', url: 'a' },
      { mode: 'next', nextSelector: 'a.next', maxPages: 3 },
    );
    const items = await adapter.collect({ taskType: 'full', requestTimeoutMs: 10_000 });
    expect(items.map((i) => i.title)).toEqual(['渲染A', '渲染B']);
    expect(h.goto).toHaveBeenCalledTimes(2);
  });
});
