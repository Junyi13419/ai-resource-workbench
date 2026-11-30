/**
 * 平台页面 DOM 探针（W4 选择器校准辅助工具）
 * 抓取 15 家平台 listUrl，输出：HTTP 状态、候选列表容器、卡片结构特征，
 * 供校准 platforms.ts 的 selectors 使用。
 * 用法：npx tsx scripts/probe-platforms.mjs [platformCode]
 */
import { PLATFORM_SEEDS } from '../src/modules/collection/adapters/platforms.js';
import * as cheerio from 'cheerio';

const only = process.argv[2];
const targets = PLATFORM_SEEDS.filter((s) => !only || s.code === only);

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

async function fetchPage(url) {
  const res = await fetch(url, {
    headers: { 'User-Agent': UA, Accept: 'text/html,application/xhtml+xml' },
    redirect: 'follow',
    signal: AbortSignal.timeout(25000),
  });
  const html = await res.text();
  return { status: res.status, finalUrl: res.url, html };
}

/** 找出页面里「链接密度最高」的容器，推测列表容器（返回元素本身） */
function probeContainers($) {
  const out = [];
  $('div,ul,ol,section,main,article').each((_, el) => {
    const $el = $(el);
    const links = $el.find('a[href]').length;
    if (links >= 4) {
      out.push({ el, tag: el.tagName, cls: ($el.attr('class') || '').slice(0, 80), id: ($el.attr('id') || '').slice(0, 40), links, textLen: ($el.text() || '').length });
    }
  });
  return out.sort((a, b) => b.links - a.links).slice(0, 5);
}

/** 输出 body 下前 8 个链接的结构特征（父级/祖父级标签与类名），辅助推断卡片选择器 */
function probeLinks($) {
  const links = $('a[href]').toArray().slice(0, 8).map((a) => {
    const $a = $(a);
    return {
      href: ($a.attr('href') || '').slice(0, 90),
      text: ($a.text() || '').trim().slice(0, 50),
      parent: `${$a.parent().prop('tagName')}.${($a.parent().attr('class') || '').slice(0, 50)}`,
      gp: `${$a.parent().parent().prop('tagName')}.${($a.parent().parent().attr('class') || '').slice(0, 50)}`,
    };
  });
  return links;
}

/** 单卡深度探针：输出候选容器内第一个链接卡片的完整祖先链与内部文本块结构 */
function probeFirstCard($, containerEl) {
  const $c = $(containerEl);
  const $a = $c.find('a[href]').first();
  if (!$a.length) return;
  // 祖先链
  const chain = [];
  let cur = $a.get(0);
  for (let i = 0; i < 6 && cur; i++) {
    cur = cur.parentElement;
    if (!cur) break;
    const $el = $(cur);
    chain.push(`${cur.tagName}.${($el.attr('class') || '').slice(0, 50)}`);
  }
  console.log('    card anchor ancestors:', chain.join(' > '));
  // 卡片根：从最远的含 class 的祖先中，取链接数为 1~3 且文本适中的层
  const cardRoot = $a.closest('article, li, [class*="card"], [class*="item"], [class*="model"]').first();
  if (cardRoot.length) {
    console.log(`    cardRoot: <${cardRoot.prop('tagName')} class="${(cardRoot.attr('class') || '').slice(0, 60)}">`);
    cardRoot.children().each((_, ch) => {
      const $ch = $(ch);
      const t = ($ch.text() || '').trim().replace(/\s+/g, ' ');
      if (t) console.log(`      block <${ch.tagName} class="${($ch.attr('class') || '').slice(0, 50)}" text="${t.slice(0, 60)}"`);
    });
  }
}

for (const seed of targets) {
  console.log(`\n===== ${seed.code}: ${seed.collect.listUrl}`);
  try {
    const { status, finalUrl, html } = await fetchPage(seed.collect.listUrl);
    console.log(`HTTP ${status} | final: ${finalUrl.slice(0, 110)} | html: ${html.length} chars`);
    const $ = cheerio.load(html);
    const scripts = $('script').length;
    const pag = $('a.next, li.next a, .pagination a, [class*="pagination"], [class*="page-"]').length;
    console.log(`scripts: ${scripts} | pagination-ish: ${pag}`);
    const containers = probeContainers($);
    for (const c of containers) {
      console.log(`  container <${c.tag} class="${c.cls}" id="${c.id}"> links=${c.links} textLen=${c.textLen}`);
    }
    // 探测两个关键容器：链接最多的 与 文本最长的（分别代表导航区与内容区）
    const byLinks = containers[0];
    const byText = [...containers].sort((a, b) => b.textLen - a.textLen)[0];
    for (const c of [byLinks, byText]) {
      if (c) {
        console.log(`  -- probe children of <${c.tag} class="${c.cls.slice(0, 50)}" links=${c.links} textLen=${c.textLen}>`);
        probeFirstCard($, c.el);
      }
    }
    for (const l of probeLinks($)) {
      console.log(`  link "${l.text}" -> ${l.href} | p=${l.parent} | gp=${l.gp}`);
    }
  } catch (err) {
    console.log(`FAIL: ${err.message}`);
  }
}
