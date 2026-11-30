import * as cheerio from 'cheerio';
import type { RawResourceItem, SelectorConfig } from './types.js';

/**
 * 结构化提取工具（W3，L2 cheerio / L3 Playwright 渲染后共用）
 * 选择器配置驱动：平台在 platform.config.collect.selectors 声明 item/title/url/summary/tags/deadline，
 * 缺省时退化为「同源链接提取」，保证零配置平台也能跑通骨架。
 */

/** 抓取 HTML 文本（校验内容类型，非 HTML 抛错交由兜底链降级） */
export async function fetchHtmlText(url: string, timeoutMs: number, signal?: AbortSignal): Promise<string> {
  const res = await fetch(url, {
    signal: signal ?? AbortSignal.timeout(timeoutMs),
    headers: {
      'user-agent': 'ai-resource-workbench-collector/0.1',
      accept: 'text/html,application/xhtml+xml;q=0.9',
    },
  });
  if (!res.ok) {
    throw new Error(`列表页返回 HTTP ${res.status}`);
  }
  const contentType = res.headers.get('content-type') ?? '';
  if (!contentType.includes('html')) {
    throw new Error(`期望 HTML 响应，实际为 ${contentType || '未知类型'}`);
  }
  return res.text();
}

/** 解析截止时间文本：支持 2026-12-31 / 2026/12/31 / 2026年12月31日，返回 ISO 日期；无法识别返回空串 */
export function parseDeadline(text: string): string {
  const cleaned = text.replace(/[年月]/g, '-').replace(/[日号]/g, '');
  const m = cleaned.match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (!m) return '';
  const [, y, mo, d] = m;
  const month = Number(mo);
  const day = Number(d);
  // 直接拼装日期串，避免 Date 本地化转换引入时区偏移
  if (month < 1 || month > 12 || day < 1 || day > 31) return '';
  return `${y}-${month.toString().padStart(2, '0')}-${day.toString().padStart(2, '0')}`;
}

/** 相对链接转绝对链接（非法链接返回空串） */
function resolveUrl(href: string | undefined, baseUrl: string): string {
  if (!href) return '';
  try {
    return new URL(href, baseUrl).toString();
  } catch {
    return '';
  }
}

/**
 * 提取「下一页」链接（W3 采集分页，next 模式）。
 * 按选择器找首个匹配元素的 href；找不到返回空串（翻页终止）。
 */
export function extractNextPageUrl(html: string, baseUrl: string, nextSelector: string): string {
  const $ = cheerio.load(html);
  const href = $(nextSelector).first().attr('href');
  return resolveUrl(href, baseUrl);
}

/**
 * 构造翻页地址（W3 采集分页，url 模式）。
 * 模板中 {page} 替换为页码（从 1 起）；模板缺 {page} 时追加 ?page=N 查询参数。
 */
export function buildPageUrl(urlTemplate: string, page: number): string {
  if (urlTemplate.includes('{page}')) {
    return urlTemplate.replace(/\{page\}/g, String(page));
  }
  const u = new URL(urlTemplate);
  u.searchParams.set('page', String(page));
  return u.toString();
}

/** 采集分页上限缺省值 */
export const DEFAULT_MAX_PAGES = 5;

/**
 * 分页抓取并聚合条目（W3 采集分页，L2/L3 共用）。
 * - 按 fetchPage 逐页取 HTML 并提取条目，跨页按 sourceUrl 去重；
 * - next 模式：由 fetchPage 基于上一页 HTML 的 nextSelector 决定下一页地址，返回空串则终止；
 * - 翻页次数受 maxPages 上限保护，防失控。
 */
export async function collectPaged(
  fetchPage: (pageUrl: string) => Promise<{ html: string; pageUrl: string; nextUrl: string }>,
  selectors: SelectorConfig,
  maxPages: number,
): Promise<RawResourceItem[]> {
  const first = await fetchPage('');
  const collected: RawResourceItem[] = [];
  const seen = new Set<string>();

  const merge = (items: RawResourceItem[]) => {
    for (const it of items) {
      if (seen.has(it.sourceUrl)) continue;
      seen.add(it.sourceUrl);
      collected.push(it);
    }
  };

  merge(extractItems(first.html, selectors, first.pageUrl));
  let nextUrl = first.nextUrl;
  let page = 1;
  while (nextUrl && page < maxPages) {
    page++;
    const cur = await fetchPage(nextUrl);
    merge(extractItems(cur.html, selectors, cur.pageUrl));
    nextUrl = cur.nextUrl;
  }
  return collected;
}

/**
 * 从 HTML 提取资源条目。
 * - 配置了 item 选择器：按列表项提取，字段选择器在项内查找；
 * - 未配置：退化为同源 <a> 链接提取（同 origin 去重，上限 200 条）。
 */
export function extractItems(html: string, selectors: SelectorConfig, baseUrl: string): RawResourceItem[] {
  const $ = cheerio.load(html);
  const items: RawResourceItem[] = [];
  const seen = new Set<string>();

  const push = (sourceUrl: string, title: string, extra?: Partial<RawResourceItem>) => {
    if (!sourceUrl || seen.has(sourceUrl) || items.length >= 200) return;
    seen.add(sourceUrl);
    items.push({ sourceUrl, title: title || sourceUrl, ...extra });
  };

  if (selectors.item) {
    $(selectors.item).each((_, el) => {
      const $el = $(el);
      // url：优先项内 url 选择器 / 项内首个 a；item 本身是 a 时取自身 href（卡片型平台）
      const rawUrl =
        selectors.url
          ? $el.find(selectors.url).first().attr('href') ?? ($el.is('a') ? $el.attr('href') : undefined)
          : $el.find('a').first().attr('href') ?? ($el.is('a') ? $el.attr('href') : undefined);
      const url = resolveUrl(rawUrl, baseUrl);
      if (!url) return;
      // title：配置了 title 选择器则取项内文本；item 本身是 a 时取自身文本（模型名/文档名）
      const title = selectors.title
        ? $el.find(selectors.title).first().text().trim()
        : $el.is('a')
          ? $el.text().trim()
          : '';
      const summary = selectors.summary ? $el.find(selectors.summary).first().text().trim() : '';
      const tags = selectors.tags
        ? $el.find(selectors.tags).map((_, t) => $(t).text().trim()).get().filter(Boolean)
        : [];
      const deadlineIso = selectors.deadline ? parseDeadline($el.find(selectors.deadline).first().text()) : '';
      push(url, title, {
        summary: summary || undefined,
        tags: tags.length > 0 ? tags : undefined,
        deadlineIso: deadlineIso || undefined,
        payload: { extractedFrom: 'structured' },
      });
    });
    return items;
  }

  // 退化模式：同源链接提取
  const origin = new URL(baseUrl).origin;
  $('a[href]').each((_, el) => {
    const href = $(el).attr('href');
    if (!href || href.startsWith('javascript:') || href.startsWith('#')) return;
    const abs = resolveUrl(href, baseUrl);
    if (!abs.startsWith(origin)) return;
    push(abs, $(el).text().trim());
  });
  return items;
}
