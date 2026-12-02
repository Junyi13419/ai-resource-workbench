#!/usr/bin/env node
/**
 * W8 生产启动脚本（灰度上线）
 *
 * 职责：
 *  1. 加载生产环境变量：优先读取 backend/.env.production（不存在时用现有进程环境变量）
 *  2. 生产预检：必填项校验 + 弱密钥检测（占位值/过短密钥直接拒绝启动）
 *  3. 启动后端（node dist/server.js，NODE_ENV=production）与前端（Nuxt SPA 产物）
 *  4. 启动后健康检查：/api/v1/health 探活，失败即非零退出
 *
 * 用法：
 *   node scripts/w8-prod-start.mjs            # 预检 + 启动双端
 *   node scripts/w8-prod-start.mjs --check   # 仅预检，不启动
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

// ---------- 1. 加载 .env.production ----------
const envFile = path.join(ROOT, 'backend', '.env.production');
const loaded = {};
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (!m) continue;
    let value = m[2].trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    loaded[m[1]] = value;
  }
  for (const [k, v] of Object.entries(loaded)) process.env[k] = v;
} else if (!process.env.NODE_ENV) {
  console.error('[w8-prod-start] 缺少 backend/.env.production 且未注入环境变量，拒绝启动');
  process.exit(1);
}

const PORT = process.env.PORT || '3000';
const WEB_PORT = process.env.WEB_PORT || '3001';

// ---------- 2. 生产预检 ----------
const problems = [];
const REQUIRED = ['DATABASE_URL', 'REDIRECT_SECRET', 'ADMIN_TOKEN', 'SOFTWARE_OUTLINK_SECRET'];
for (const key of REQUIRED) {
  if (!process.env[key]) problems.push(`缺少必填环境变量 ${key}`);
}

// 弱密钥检测：占位符 / 过短（<16 位）
const PLACEHOLDER = /^(change-me|replace_with|changeme|dev-only-)/i;
for (const key of ['REDIRECT_SECRET', 'ADMIN_TOKEN', 'SOFTWARE_OUTLINK_SECRET']) {
  const v = process.env[key] || '';
  if (PLACEHOLDER.test(v)) problems.push(`${key} 仍为占位值，请替换为强随机值（openssl rand -hex 32）`);
  else if (v.length < 16) problems.push(`${key} 长度不足（${v.length} 位 < 16 位），拒绝启动`);
}

if (problems.length > 0) {
  console.error('[w8-prod-start] 生产预检未通过：');
  for (const p of problems) console.error('  - ' + p);
  process.exit(1);
}

if (process.argv.includes('--check')) {
  console.log('[w8-prod-start] 生产预检通过 ✅（仅检查模式，未启动服务）');
  process.exit(0);
}

// ---------- 3. 启动双端 ----------
const children = [];

function start(name, command, args, cwd, extraEnv = {}) {
  const child = spawn(command, args, {
    cwd,
    env: { ...process.env, NODE_ENV: 'production', ...extraEnv },
    stdio: 'inherit',
  });
  child.on('exit', (code, signal) => {
    console.error(`[w8-prod-start] ${name} 退出（code=${code} signal=${signal}）`);
    shutdown(code ?? 1);
  });
  children.push(child);
  console.log(`[w8-prod-start] 已启动 ${name}（pid=${child.pid}）`);
}

start('后端', process.execPath, [path.join(ROOT, 'backend', 'dist', 'server.js')], path.join(ROOT, 'backend'));
start(
  '前端',
  process.execPath,
  [path.join(ROOT, 'frontend', '.output', 'server', 'index.mjs')],
  path.join(ROOT, 'frontend'),
  { PORT: String(WEB_PORT), BACKEND_ORIGIN: `http://127.0.0.1:${PORT}` },
);

// ---------- 4. 健康检查 ----------
async function healthCheck() {
  await new Promise((r) => setTimeout(r, 4000));
  try {
    const res = await fetch(`http://127.0.0.1:${PORT}/api/v1/health`, { signal: AbortSignal.timeout(5000) });
    const body = await res.json();
    if (res.ok && body.db === 'ok') {
      console.log(`[w8-prod-start] 健康检查通过 ✅ db=ok（${PORT}）`);
    } else {
      console.error(`[w8-prod-start] 健康检查异常：${res.status} ${JSON.stringify(body)}`);
      shutdown(1);
    }
  } catch (err) {
    console.error(`[w8-prod-start] 健康检查失败：${err instanceof Error ? err.message : String(err)}`);
    shutdown(1);
  }
}

let shuttingDown = false;
function shutdown(code) {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const c of children) {
    try { c.kill('SIGTERM'); } catch { /* 已退出 */ }
  }
  process.exit(code);
}
process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

healthCheck();
