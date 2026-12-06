#!/usr/bin/env node
/**
 * InstaBox 服务器一键部署/同步脚本
 *
 * 用途：把本机真实数据（API）导出为 data.json，推送到 InstaBox 机器上的大屏目录。
 * 用法：
 *   NODE_OPTIONS= node scripts/instabox-deploy.mjs
 * 环境变量：
 *   ARW_USER_TOTAL        注册用户数（screen API 不返回，默认 79）
 *   INSTABOX_MACHINE      机器名（默认 chen-clan）
 *   INSTABOX_REMOTE_DIR   远端目录（默认 /data/shenji-site）
 *   ARW_API_BASE          本机后端地址（默认 http://127.0.0.1:3300，3000 被本机夸克浏览器占用）
 *
 * 前置：本机后端 + PostgreSQL 正常运行；instabox CLI 已登录（~/.config/instabox/credentials.json）。
 * Windows/Git Bash 下需设置 MSYS_NO_PATHCONV=1 MSYS2_ARG_CONV_EXCL='*' 避免路径转换。
 */
import { execFileSync } from 'node:child_process';
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const MACHINE = process.env.INSTABOX_MACHINE || 'chen-clan';
const REMOTE_DIR = process.env.INSTABOX_REMOTE_DIR || '/data/shenji-site';
const API = (process.env.ARW_API_BASE || 'http://127.0.0.1:3300').replace(/\/$/, '');
const USER_TOTAL = Number(process.env.ARW_USER_TOTAL || 79);
const TMP = join(ROOT, '.cloudtmp');
const DEPLOY = join(ROOT, 'deploy-instabox');
const IS_WIN = process.platform === 'win32';
const NPX = IS_WIN ? 'npx.cmd' : 'npx';

function run(cmd, args, opts = {}) {
  return execFileSync(cmd, args, {
    cwd: ROOT,
    encoding: 'utf8',
    shell: IS_WIN, // Windows 下 .cmd 需 shell 解析
    env: {
      ...process.env,
      INSTABOX_NO_TELEMETRY: '1',
      MSYS_NO_PATHCONV: '1',
      MSYS2_ARG_CONV_EXCL: '*',
    },
    ...opts,
  });
}

function ib(args) {
  return run(NPX, ['-y', 'instabox@latest', ...args]);
}

async function pullJson(path) {
  const res = await fetch(API + path, { cache: 'no-store' });
  if (!res.ok) throw new Error(`${path} -> HTTP ${res.status}`);
  return res.json();
}

/** 分页拉全软件列表（前台仅返回 published，pageSize 上限 50） */
async function fetchAllSoftwares() {
  const all = [];
  for (let page = 1; page <= 10; page++) {
    const data = await pullJson(`/api/v1/softwares?page=${page}&pageSize=50&sort=newest`);
    const items = data.items || [];
    all.push(...items);
    if (items.length < 50 || all.length >= Number(data.total || 0)) break;
  }
  return all;
}

async function main() {
  mkdirSync(TMP, { recursive: true });
  mkdirSync(DEPLOY, { recursive: true });

  console.log(`[1/4] 拉取本机真实数据 (${API}) ...`);
  const [stats, resources, softwares, softwareCategories] = await Promise.all([
    pullJson('/api/v1/screen/stats?days=7'),
    pullJson('/api/v1/resources?limit=100'),
    fetchAllSoftwares(),
    pullJson('/api/v1/softwares/categories?limit=50'),
  ]);
  stats.summary.userTotal = USER_TOTAL;

  const items = (resources.items || []).map((r) => ({
    id: r.id,
    platform_name: r.platform_name,
    title: r.title,
    claim_method: r.claim_method,
    region: r.region,
    quota_desc: r.quota_desc,
    tags: r.tags || [],
    status: r.status,
  }));

  /* 软件大全：清洗字符串 "null" 残留，仅保留前台展示所需字段 */
  const swItems = (softwares || []).map((s) => ({
    id: Number(s.id),
    name: s.name,
    alias: s.alias && s.alias !== 'null' ? s.alias : null,
    category: s.category,
    category_name: s.category_name || '',
    description: s.description,
    platforms: Array.isArray(s.platforms) ? s.platforms : [],
    license: s.license,
    price_desc: s.price_desc && s.price_desc !== 'null' ? s.price_desc : null,
    official_url: s.official_url,
    icon_url: s.icon_url && s.icon_url !== 'null' ? s.icon_url : null,
    tags: Array.isArray(s.tags) ? s.tags : [],
    source: s.source,
  }));
  const swCategories = softwareCategories.categories || [];

  const payload = {
    stats,
    resources: items,
    softwares: swItems,
    softwareCategories: swCategories,
    syncedAt: new Date().toISOString(),
  };
  const dataPath = join(DEPLOY, 'data.json');
  writeFileSync(dataPath, JSON.stringify(payload, null, 0), 'utf8');
  console.log(`      summary=${JSON.stringify(stats.summary)}`);
  console.log(`      resources=${items.length}, softwares=${swItems.length}, categories=${swCategories.length}, trend=${(stats.trend || []).length} days`);

  console.log(`[2/4] 推送到 InstaBox ${MACHINE}:${REMOTE_DIR} ...`);
  const out = ib(['push', '-p', MACHINE, 'deploy-instabox/', REMOTE_DIR, '--all', '--json']);
  const s = out.indexOf('{'), e = out.lastIndexOf('}');
  const result = s >= 0 && e > s ? JSON.parse(out.slice(s, e + 1)) : {};
  console.log(`      files=${result.files ?? '?'}, compressed=${result.compressedBytes ?? '?'}B`);

  console.log('[3/4] 验证远端端点 ...');
  const check = ib(['exec', MACHINE, '--', `curl -s -o /dev/null -w "index=%{http_code} data=%{http_code}" http://127.0.0.1:8080/`]);
  console.log('      ' + check.trim().split('\n').slice(-1)[0]);

  console.log('[4/4] 完成。同步时间 ' + payload.syncedAt);
}

main().catch((err) => {
  console.error('部署失败：', err.message);
  process.exit(1);
});
