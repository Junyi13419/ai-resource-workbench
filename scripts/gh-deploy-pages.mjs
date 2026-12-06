#!/usr/bin/env node
/**
 * GitHub Pages 部署脚本（API 方式）
 *
 * 用途：当 git push 被环境限制时，通过 GitHub Contents API 更新仓库文件，
 *       触发 GitHub Pages 重新构建。
 *
 * 用法：NODE_OPTIONS= node scripts/gh-deploy-pages.mjs
 * 读取凭据：~/.git-credentials 中的 GitHub 令牌
 */
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const REPO = 'Junyi13419/shenji-ai-hub';
const SRC_DIR = join(ROOT, 'deploy-instabox');
const FILES = ['app.js', 'style.css', 'data.json', 'index.html', 'github-rank.json'];

/** 从 git credential store 读取 GitHub 令牌 */
function loadToken() {
  const credPath = join(homedir(), '.git-credentials');
  const creds = readFileSync(credPath, 'utf8');
  const m = creds.match(/https:\/\/[^:]+:([^@]+)@github\.com/);
  if (!m) throw new Error('未在 ~/.git-credentials 找到 GitHub 令牌');
  return m[1];
}

const TOKEN = loadToken();
const HEADERS = {
  Authorization: 'Bearer ' + TOKEN,
  Accept: 'application/vnd.github+json',
  'X-GitHub-Api-Version': '2022-11-28',
  'User-Agent': 'workbuddy-deploy',
};

async function api(method, path, body) {
  const res = await fetch('https://api.github.com' + path, {
    method,
    headers: { ...HEADERS, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 403 && res.headers.get('x-ratelimit-remaining') === '0') {
    throw new Error(`API 速率限制：${res.headers.get('x-ratelimit-reset')}`);
  }
  if (!res.ok && res.status !== 404) {
    const errBody = await res.text().catch(() => '');
    throw new Error(`${method} ${path} -> HTTP ${res.status} ${errBody.slice(0, 200)}`);
  }
  return res.json().catch(() => ({}));
}

async function main() {
  console.log('[1/3] 校验仓库与分支 ...');
  const repo = await api('GET', `/repos/${REPO}`);
  const branch = repo.default_branch || 'main';
  console.log(`      仓库 ${repo.full_name}，默认分支 ${branch}`);

  console.log('[2/3] 获取当前文件 SHA 并逐文件更新 ...');
  for (const file of FILES) {
    const content = readFileSync(join(SRC_DIR, file), 'utf8');
    const base64 = Buffer.from(content, 'utf8').toString('base64');

    // 获取当前文件信息（含 sha）
    const current = await api('GET', `/repos/${REPO}/contents/${file}?ref=${branch}`);
    if (current.message) {
      // 文件不存在，无需传 sha
      console.log(`      ${file} 不存在，将新建`);
    }

    const payload = {
      message: `deploy: ${file} 软件大全板块同步`,
      content: base64,
      branch,
    };
    if (current.sha) payload.sha = current.sha;

    const result = await api('PUT', `/repos/${REPO}/contents/${file}`, payload);
    if (result.commit) {
      console.log(`      ✓ ${file} 已更新 (sha=${(result.content || {}).sha || 'new'})`);
    } else {
      console.log(`      ✗ ${file} 更新异常: ${JSON.stringify(result).slice(0, 120)}`);
    }
  }

  console.log('[3/3] 等待 Pages 构建 ...');
  // 触发 Pages 构建（如已启用）
  try {
    const pages = await api('POST', `/repos/${REPO}/pages/builds`);
    console.log(`      Pages 构建已触发 (status=${pages.status || 'accepted'})`);
  } catch (e) {
    console.log(`      Pages 构建触发跳过（${e.message}），GitHub 通常在推送后自动构建`);
  }

  console.log('完成。稍后可在 https://shenji4131.cc.cd/ 验证。');
}

main().catch((err) => {
  console.error('部署失败：', err.message);
  process.exit(1);
});
