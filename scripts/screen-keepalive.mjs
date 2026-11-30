#!/usr/bin/env node
/**
 * 实时大屏链路自愈守护（screen keepalive）
 *
 * 背景：本机演示链路依赖 4 个进程——PostgreSQL(5432) + 后端(3000) + 前端(3001) + pinggy 隧道。
 *      这些进程会被平台回收 / 隧道 60 分钟过期，导致公网大屏掉线。
 *
 * 职责（每轮巡检，间隔可配）：
 *  1. PG：探测 5432，掉线则清理残留 postmaster.pid（确认无存活进程后）并用 pg_ctl 拉起
 *  2. 后端：探测 /api/v1/health，掉线则用 dist/server.js + 生产环境拉起
 *  3. 前端：探测 /screen-live.html，掉线则用 .output/server/index.mjs 拉起
 *  4. 隧道：探测 docs/current-live-url.txt 里的公网地址，掉线则重连 pinggy 并把新地址回写该文件
 *
 * 关键约束：
 *  - 拉起 PG 前必须先确认没有存活的 postgres.exe，禁止无条件删 postmaster.pid（历史事故）
 *  - 所有子进程 detached + unref，守护脚本自身退出不会带走服务
 *  - 单一实例：用锁文件防止重复守护导致端口冲突
 *
 * 用法：
 *   node scripts/screen-keepalive.mjs                 # 常驻守护，默认 20s 巡检
 *   node scripts/screen-keepalive.mjs --interval 30   # 自定义间隔（秒）
 *   node scripts/screen-keepalive.mjs --once          # 单次巡检并自愈后退出
 *   node scripts/screen-keepalive.mjs --status        # 只读状态，不做任何拉起
 */
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const LOG_FILE = path.join(ROOT, 'screen-keepalive.log');
const LOCK_FILE = path.join(ROOT, '.screen-keepalive.lock');
const URL_FILE = path.join(ROOT, 'docs', 'current-live-url.txt');
const TUNNEL_LOG = path.join(ROOT, 'pinggy-tunnel.log');

const PG_BIN = 'C:/Users/Administrator/Workbuddy/pg-portable/pgsql/bin';
const PG_CTL = `${PG_BIN}/pg_ctl`;
const PG_DATA = 'C:/Users/Administrator/Workbuddy/pg-portable/data';
const PG_LOG = 'C:/Users/Administrator/Workbuddy/pg-portable/pg.log';

// 后端端口：3000 被本机夸克浏览器占用，改用 3300（前端 BACKEND_ORIGIN 同步指向）
const BACKEND_PORT = 3300;
const BACKEND_URL = `http://127.0.0.1:${BACKEND_PORT}`;

const argv = process.argv.slice(2);
const once = argv.includes('--once');
const statusOnly = argv.includes('--status');
const intervalIdx = argv.indexOf('--interval');
const INTERVAL = intervalIdx >= 0 && argv[intervalIdx + 1]
  ? Math.max(5, Number(argv[intervalIdx + 1]) || 20)
  : 20;
// 隧道连续失败多少轮才重连（20s × 3 = 60s 持续不可达才判定掉线）
const TUNNEL_FAIL_THRESHOLD = 3;
let tunnelFailStreak = 0;

function log(msg) {
  const line = `[${new Date().toISOString()}] ${msg}`;
  process.stdout.write(line + '\n');
  try { fs.appendFileSync(LOG_FILE, line + '\n'); } catch { /* 忽略日志写失败 */ }
}

// ---------- 探测原语 ----------
function tcpOpen(port, host = '127.0.0.1', timeout = 2000) {
  return new Promise((resolve) => {
    const sock = net.createConnection({ port, host });
    const finish = (ok) => { try { sock.destroy(); } catch {} resolve(ok); };
    sock.setTimeout(timeout);
    sock.once('connect', () => finish(true));
    sock.once('timeout', () => finish(false));
    sock.once('error', () => finish(false));
  });
}

async function httpStatus(url, timeout = 5000) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(timeout), redirect: 'follow' });
    return res.status;
  } catch {
    return 0;
  }
}

function aliveProcesses(imageName) {
  const r = spawnSync('tasklist', ['/FI', `IMAGENAME eq ${imageName}`, '/NH'], { encoding: 'utf8' });
  const out = r.stdout || '';
  return out.toLowerCase().includes(imageName.toLowerCase());
}

// 隧道探测用 curl（跟随跳转 + 非标准 UA 跳过 pinggy 确认页），与人工实测口径一致。
// Node fetch 对 pinggy 会出现偶发 0，直接用于判定会误触发重连。
function curlStatus(url, timeout = 12) {
  try {
    const r = spawnSync('curl', [
      '-sL', '-o', '/dev/null', '-w', '%{http_code}',
      '--max-time', String(timeout),
      '-A', 'screen-keepalive/1.0',
      url,
    ], { encoding: 'utf8', timeout: (timeout + 3) * 1000 });
    const code = Number((r.stdout || '').trim());
    return Number.isInteger(code) ? code : 0;
  } catch {
    return 0;
  }
}

// ---------- 拉起动作 ----------
function detached(command, args, opts = {}) {
  const child = spawn(command, args, {
    cwd: opts.cwd || ROOT,
    env: { ...process.env, ...(opts.env || {}) },
    detached: true,
    stdio: 'ignore',
    shell: false,
  });
  child.unref();
  return child.pid;
}

function loadProdEnv() {
  const env = {};
  const file = path.join(ROOT, 'backend', '.env.production');
  if (fs.existsSync(file)) {
    for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
      if (!m) continue;
      let v = m[2].trim();
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
      env[m[1]] = v;
    }
  }
  return env;
}

function startPg() {
  // 安全护栏：若已有 postgres 进程，说明 pid 文件可能是活跃的，绝不删除
  if (aliveProcesses('postgres.exe')) {
    log('  PG 有存活进程但端口不通，先尝试 pg_ctl status 确认');
  }
  const pidFile = path.join(PG_DATA, 'postmaster.pid');
  if (fs.existsSync(pidFile) && !aliveProcesses('postgres.exe')) {
    fs.unlinkSync(pidFile);
    log('  已清理无主 postmaster.pid');
  }
  const r = spawnSync(PG_CTL, ['-D', PG_DATA, '-l', PG_LOG, '-w', 'start'], { encoding: 'utf8', timeout: 30000 });
  const ok = r.status === 0;
  log(`  pg_ctl start ${ok ? '成功' : '失败'}：${(r.stdout || r.stderr || '').trim().slice(0, 200)}`);
  return ok;
}

function startBackend() {
  const env = loadProdEnv();
  env.NODE_ENV = 'production';
  env.PORT = String(BACKEND_PORT);
  const pid = detached(process.execPath, [path.join(ROOT, 'backend', 'dist', 'server.js')], {
    cwd: path.join(ROOT, 'backend'), env,
  });
  log(`  后端已拉起 pid=${pid}（端口 ${BACKEND_PORT}）`);
}

function startFrontend() {
  const pid = detached(process.execPath, [path.join(ROOT, 'frontend', '.output', 'server', 'index.mjs')], {
    cwd: path.join(ROOT, 'frontend'),
    env: { NITRO_PORT: '3001', BACKEND_ORIGIN: BACKEND_URL },
  });
  log(`  前端已拉起 pid=${pid}`);
}

function readLiveUrl() {
  try { return fs.readFileSync(URL_FILE, 'utf8').trim(); } catch { return ''; }
}

let tunnelProcPid = null;
function startTunnel() {
  // 防重复：若上一轮拉起的隧道脚本仍存活，不再重复拉起
  if (tunnelProcPid) {
    try { process.kill(tunnelProcPid, 0); log(`  隧道脚本 ${tunnelProcPid} 仍在运行，跳过重复拉起`); return; }
    catch { tunnelProcPid = null; }
  }
  // 复用既有脚本（自带前置检查与日志），detached 跑
  const pid = detached('bash', [path.join(ROOT, 'scripts', 'live-tunnel.sh')]);
  tunnelProcPid = pid;
  log(`  隧道脚本已拉起 pid=${pid}`);
}

function refreshTunnelUrl() {
  // 隧道重连会分配新域名，从日志解析并回写 URL 文件
  try {
    const text = fs.readFileSync(TUNNEL_LOG, 'utf8');
    const matches = [...text.matchAll(/https:\/\/([a-z0-9-]+\.(?:free\.pinggy\.net|run\.pinggy-free\.link))/gi)];
    const host = matches.length ? matches[matches.length - 1][1] : null;
    if (!host) return false;
    const url = `https://${host}/screen-live.html`;
    if (url !== readLiveUrl()) {
      fs.writeFileSync(URL_FILE, url + '\n');
      log(`  新隧道地址已写入：${url}`);
    }
    return true;
  } catch {
    return false;
  }
}

// ---------- 单轮巡检 ----------
async function round() {
  const report = {};

  // 1. PG
  report.pg = await tcpOpen(5432);
  if (!report.pg && !statusOnly) {
    log('[PG] 5432 不通，尝试拉起…');
    startPg();
  }

  // 2. 后端
  const health = await httpStatus(`${BACKEND_URL}/api/v1/health`);
  report.backend = health === 200;
  if (!report.backend && !statusOnly) {
    log(`[后端] health=${health}，尝试拉起…`);
    startBackend();
  }

  // 3. 前端（依赖后端已起，若本轮刚拉后端则跳过本轮前端探测）
  const web = await httpStatus('http://127.0.0.1:3001/screen-live.html');
  report.frontend = web === 200;
  if (!report.frontend && !statusOnly) {
    log(`[前端] screen-live.html=${web}，尝试拉起…`);
    startFrontend();
  }

  // 4. 公网隧道（curl 口径；连续 N 轮失败才重连，避免抖动误判）
  const liveUrl = readLiveUrl();
  if (liveUrl) {
    const t = curlStatus(liveUrl);
    report.tunnel = t > 0 && t < 500;
    if (!report.tunnel) {
      tunnelFailStreak += 1;
      if (!statusOnly && tunnelFailStreak >= TUNNEL_FAIL_THRESHOLD) {
        log(`[隧道] 连续 ${tunnelFailStreak} 轮不可达（${t}），尝试重连…`);
        startTunnel();
        // 给隧道脚本一点时间写日志，随后解析新地址
        setTimeout(refreshTunnelUrl, 8000);
        tunnelFailStreak = 0;
      }
    } else {
      tunnelFailStreak = 0;
    }
  } else {
    report.tunnel = false;
  }

  return report;
}

// ---------- 单实例锁 ----------
function acquireLock() {
  try {
    if (fs.existsSync(LOCK_FILE)) {
      const pid = Number(fs.readFileSync(LOCK_FILE, 'utf8').trim());
      if (pid && Number.isInteger(pid)) {
        try { process.kill(pid, 0); return false; } catch { /* 进程已不存在 */ }
      }
    }
    fs.writeFileSync(LOCK_FILE, String(process.pid));
    return true;
  } catch {
    return true; // 锁异常时放行，避免守护永久失效
  }
}

async function main() {
  if (!statusOnly && !acquireLock()) {
    log('已有守护实例在运行，退出。');
    process.exit(0);
  }
  if (once || statusOnly) {
    const r = await round();
    log(`巡检结果：${JSON.stringify(r)}`);
    process.exit(0);
  }
  log(`自愈守护启动，巡检间隔 ${INTERVAL}s，pid=${process.pid}`);
  const tick = async () => {
    try {
      const r = await round();
      if (!Object.values(r).every(Boolean)) log(`巡检：${JSON.stringify(r)}`);
    } catch (err) {
      log(`巡检异常：${err instanceof Error ? err.message : String(err)}`);
    }
  };
  await tick();
  setInterval(tick, INTERVAL * 1000);
}

main();
