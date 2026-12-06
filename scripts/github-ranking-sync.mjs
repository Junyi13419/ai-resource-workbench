#!/usr/bin/env node
/**
 * GitHub 排行榜同步脚本
 *
 * 用途：调用 GitHub Search API（官方公开接口）拉取热门开源仓库，
 *       多主题查询合并去重后生成 deploy-instabox/github-rank.json，
 *       并同步推送到 InstaBox 服务器与 GitHub Pages 仓库，
 *       供静态站「GitHub 排行」页面与可视化大屏共同读取。
 *
 * 用法：NODE_OPTIONS= node scripts/github-ranking-sync.mjs
 * 环境变量：
 *   INSTABOX_MACHINE      机器名（默认 chen-clan）
 *   INSTABOX_REMOTE_DIR   远端目录（默认 /data/shenji-site）
 *   GH_PAGES_REPO         Pages 仓库（默认 Junyi13419/shenji-ai-hub）
 *   GH_PAGES_DISABLE      设为 1 时跳过 Pages 部署（仅生成+推送 InstaBox）
 *
 * 幂等：每次运行重新拉取并覆盖 github-rank.json，可安全重复执行。
 * 凭据：GitHub 令牌从 ~/.git-credentials 读取（Search API 需认证以避免低限流）。
 */
import { execFileSync } from 'node:child_process';
import { writeFileSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const DEPLOY = join(ROOT, 'deploy-instabox');
const MACHINE = process.env.INSTABOX_MACHINE || 'chen-clan';
const REMOTE_DIR = process.env.INSTABOX_REMOTE_DIR || '/data/shenji-site';
const PAGE_REPO = process.env.GH_PAGES_REPO || 'Junyi13419/shenji-ai-hub';
const IS_WIN = process.platform === 'win32';
const NPX = IS_WIN ? 'npx.cmd' : 'npx';
const TOP_N = 30;

/* 主题查询：面向 AI 资源平台定位，多主题合并去重 */
const QUERIES = [
  { key: 'ai', q: 'topic:ai stars:>300', label: 'AI 综合' },
  { key: 'llm', q: 'topic:llm stars:>300', label: '大模型' },
  { key: 'agent', q: 'topic:agent stars:>200', label: 'AI 智能体' },
  { key: 'devtools', q: 'topic:developer-tools stars:>1000', label: '开发工具' },
];

function run(cmd, args) {
  return execFileSync(cmd, args, {
    cwd: ROOT,
    encoding: 'utf8',
    shell: IS_WIN,
    env: { ...process.env, INSTABOX_NO_TELEMETRY: '1', MSYS_NO_PATHCONV: '1', MSYS2_ARG_CONV_EXCL: '*' },
  });
}

function loadToken() {
  const m = readFileSync(join(homedir(), '.git-credentials'), 'utf8').match(/https:\/\/[^:]+:([^@]+)@github\.com/);
  if (!m) throw new Error('未在 ~/.git-credentials 找到 GitHub 令牌');
  return m[1];
}

const TOKEN = loadToken();
const HEADERS = {
  Authorization: 'Bearer ' + TOKEN,
  Accept: 'application/vnd.github+json',
  'User-Agent': 'workbuddy-ranking-sync',
  'X-GitHub-Api-Version': '2022-11-28',
};

function cleanDesc(s) {
  if (!s) return '';
  // GitHub description 可能含 HTML 实体与换行，做基础清理
  return s.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim().slice(0, 160);
}

async function searchRepos(query) {
  const url = 'https://api.github.com/search/repositories?q=' + encodeURIComponent(query) +
    '&sort=stars&order=desc&per_page=15';
  const res = await fetch(url, { headers: HEADERS });
  if (res.status === 403 && res.headers.get('x-ratelimit-remaining') === '0') {
    throw new Error(`Search API 速率限制：${res.headers.get('x-ratelimit-reset')}`);
  }
  if (!res.ok) throw new Error(`搜索 "${query}" -> HTTP ${res.status}`);
  return res.json();
}

async function main() {
  console.log(`[1/5] 拉取 GitHub 热门仓库（${QUERIES.length} 个主题）...`);
  const byName = new Map();
  for (const tq of QUERIES) {
    try {
      const data = await searchRepos(tq.q);
      for (const r of data.items || []) {
        const prev = byName.get(r.full_name);
        if (prev) {
          prev.categories.push(tq.key);
        } else {
          byName.set(r.full_name, {
            full_name: r.full_name,
            url: r.html_url,
            description: cleanDesc(r.description),
            stars: r.stargazers_count,
            forks: r.forks_count,
            language: r.language || '-',
            license: r.license ? r.license.spdx_id : '',
            topics: Array.isArray(r.topics) ? r.topics.slice(0, 6) : [],
            categories: [tq.key],
          });
        }
      }
      console.log(`      ${tq.label}: ${(data.items || []).length} 条`);
    } catch (e) {
      console.warn(`      ${tq.label} 拉取失败（跳过）：${e.message}`);
    }
  }

  const all = [...byName.values()].sort((a, b) => b.stars - a.stars).slice(0, TOP_N);
  all.forEach((r, i) => { r.rank = i + 1; });
  if (!all.length) throw new Error('未拉取到任何仓库数据，请检查网络或令牌');

  const payload = {
    updatedAt: new Date().toISOString(),
    source: 'GitHub Search API',
    total: all.length,
    repos: all,
  };
  const outPath = join(DEPLOY, 'github-rank.json');
  writeFileSync(outPath, JSON.stringify(payload, null, 0), 'utf8');
  console.log(`[2/5] 已生成 ${outPath}：${all.length} 条（榜首 ${all[0].full_name} ${all[0].stars}★）`);

  /* ---- 推送 InstaBox ---- */
  console.log(`[3/5] 推送到 InstaBox ${MACHINE} ...`);
  try {
    const out = run(NPX, ['-y', 'instabox@latest', 'push', '-p', MACHINE,
      'deploy-instabox/github-rank.json', `${REMOTE_DIR}/github-rank.json`]);
    console.log('      ' + out.trim().split('\n').slice(-1)[0]);
  } catch (e) {
    console.warn(`      InstaBox 推送失败（继续）：${e.message}`);
  }

  /* ---- 部署 GitHub Pages ---- */
  if (process.env.GH_PAGES_DISABLE === '1') {
    console.log('[4/5] 已按 GH_PAGES_DISABLE=1 跳过 Pages 部署');
  } else {
    console.log(`[4/5] 部署到 GitHub Pages ${PAGE_REPO} ...`);
    try {
      const content = readFileSync(outPath, 'utf8');
      const base64 = Buffer.from(content, 'utf8').toString('base64');
      const api = async (method, path, body) => {
        const res = await fetch('https://api.github.com' + path, {
          method,
          headers: { ...HEADERS, 'Content-Type': 'application/json' },
          body: body ? JSON.stringify(body) : undefined,
        });
        if (!res.ok && res.status !== 404) throw new Error(`${method} ${path} -> HTTP ${res.status}`);
        return res.json().catch(() => ({}));
      };
      const branchRes = await api('GET', `/repos/${PAGE_REPO}`);
      const branch = branchRes.default_branch || 'main';
      const current = await api('GET', `/repos/${PAGE_REPO}/contents/github-rank.json?ref=${branch}`);
      const payloadApi = { message: 'deploy: github-rank.json 排行榜同步', content: base64, branch };
      if (current.sha) payloadApi.sha = current.sha;
      await api('PUT', `/repos/${PAGE_REPO}/contents/github-rank.json`, payloadApi);
      console.log('      github-rank.json 已更新到仓库');
      try { await api('POST', `/repos/${PAGE_REPO}/pages/builds`); } catch { /* Pages 构建通常自动触发 */ }
    } catch (e) {
      console.warn(`      Pages 部署失败（继续）：${e.message}`);
    }
  }

  console.log(`[5/5] 完成。更新时间 ${payload.updatedAt}`);
}

main().catch((err) => {
  console.error('同步失败：', err.message);
  process.exit(1);
});
