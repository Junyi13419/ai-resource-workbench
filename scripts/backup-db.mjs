#!/usr/bin/env node
// 生产库全量备份脚本：pg_dump -Fc 物理备份 + 保留策略
//
// 背景：上线检查单要求"生产库全量备份完成（pg_dump -Fc），备份可恢复性抽查通过"，
//      本脚本是 rollback-playbook 备份动作的封装，输出带时间戳的备份文件。
//
// 用法：
//   node scripts/backup-db.mjs                    # 备份到 scripts/backups/，保留最近 7 份
//   node scripts/backup-db.mjs --retention=14     # 自定义保留份数
//   node scripts/backup-db.mjs --dir=E:\backups   # 自定义备份目录
//   DATABASE_URL=... node scripts/backup-db.mjs   # 显式指定连接（优先级最高）
//
// 连接来源优先级：显式环境变量 DATABASE_URL > backend/.env.production
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config as loadEnv } from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

loadEnv({ path: path.join(ROOT, 'backend', '.env.production'), quiet: true });

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error('[backup-db] 缺少 DATABASE_URL，请显式传入或配置 backend/.env.production');
  process.exit(1);
}

// 解析 --retention=N（默认 7）与 --dir=PATH（默认 scripts/backups）
function parseArgs() {
  const retentionArg = process.argv.find((a) => a.startsWith('--retention='));
  const dirArg = process.argv.find((a) => a.startsWith('--dir='));
  let retention = 7;
  if (retentionArg) {
    retention = Number(retentionArg.slice('--retention='.length));
    if (!Number.isInteger(retention) || retention < 1) {
      console.error('[backup-db] --retention 必须为正整数');
      process.exit(1);
    }
  }
  return {
    retention,
    backupDir: dirArg ? dirArg.slice('--dir='.length) : path.join(__dirname, 'backups'),
  };
}

const { retention, backupDir } = parseArgs();

// 解析 postgres://user:pass@host:port/db
let parsed;
try {
  parsed = new URL(databaseUrl);
} catch {
  console.error('[backup-db] DATABASE_URL 格式非法：' + databaseUrl.replace(/:\/\/[^@]*@/, '://***@'));
  process.exit(1);
}
const dbName = parsed.pathname.replace(/^\//, '');
if (!dbName) {
  console.error('[backup-db] DATABASE_URL 缺少数据库名');
  process.exit(1);
}

const ts = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
const outFile = path.join(backupDir, `arw_full_${ts}.dump`);

fs.mkdirSync(backupDir, { recursive: true });

// 密码通过 PGPASSWORD 环境变量传递，避免进入命令行参数
const childEnv = { ...process.env };
if (parsed.password) childEnv.PGPASSWORD = decodeURIComponent(parsed.password);

const args = [
  '-Fc', // 自定义格式（可恢复性抽查用 pg_restore 验证）
  '-h', parsed.hostname || '127.0.0.1',
  '-p', parsed.port || '5432',
  '-U', parsed.username || 'postgres',
  '-d', dbName,
  '-f', outFile,
];

console.log(`[backup-db] 开始全量备份：${parsed.hostname || '127.0.0.1'}:${parsed.port || '5432'}/${dbName} → ${outFile}`);

// pg_dump 可执行文件：优先使用 PG_DUMP_PATH 显式指定（便携版 PG 不在 PATH 时使用），否则按 PATH 查找
const pgDumpBin = process.env.PG_DUMP_PATH || 'pg_dump';
const child = spawn(pgDumpBin, args, { stdio: 'inherit', env: childEnv });

child.on('close', (code) => {
  if (code !== 0) {
    console.error(`[backup-db] 备份失败（pg_dump 退出码 ${code}）`);
    process.exit(code ?? 1);
  }

  // 保留策略：按时间排序，仅保留最近 retention 份
  const files = fs
    .readdirSync(backupDir)
    .filter((f) => f.startsWith('arw_full_') && f.endsWith('.dump'))
    .sort();
  const toRemove = files.slice(0, files.length - retention);
  for (const f of toRemove) {
    try {
      fs.unlinkSync(path.join(backupDir, f));
      console.log(`[backup-db] 清理旧备份：${f}`);
    } catch (err) {
      console.error(`[backup-db] 清理旧备份失败 ${f}：${err instanceof Error ? err.message : String(err)}`);
    }
  }

  const size = fs.statSync(outFile).size;
  console.log(`[backup-db] 备份完成 ✅ ${outFile}（${size} 字节），当前保留 ${files.length - toRemove.length} 份（上限 ${retention}）`);
});
