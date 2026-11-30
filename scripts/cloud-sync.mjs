#!/usr/bin/env node
/**
 * 云端数据同步器：把本机 API 的真实数据转成云端 UPSERT SQL。
 *
 * 用法：
 *   NODE_OPTIONS= node scripts/cloud-sync.mjs            # 打印 SQL 到 stdout
 *   NODE_OPTIONS= node scripts/cloud-sync.mjs --out sql  # 写到 .cloudtmp/sync.sql
 *
 * 云端表为公开只读（大屏展示），本脚本生成的 SQL 需由会话内管理通道执行
 * （workbuddy_cloudservice_db_exec_sql，mode=write）。这样避免给公网开放写入权限。
 *
 * 数据源：本机 3000 后端 /api/v1/screen/stats + /api/v1/resources
 * 目标表：screen_snapshot(id=1,payload)、screen_resource(id,...)
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const API = (process.env.ARW_API_BASE || 'http://127.0.0.1:3000').replace(/\/$/, '');
const OUT_DIR = path.join(ROOT, '.cloudtmp');

const q = (v) => {
  if (v === null || v === undefined) return 'NULL';
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  if (typeof v === 'number') return String(v);
  return `'${String(v).replace(/'/g, "''")}'`;
};

async function getJSON(url) {
  const r = await fetch(url, { cache: 'no-store' });
  if (!r.ok) throw new Error(`GET ${url} -> ${r.status}`);
  return r.json();
}

async function main() {
  const [stats, resources] = await Promise.all([
    getJSON(`${API}/api/v1/screen/stats?days=7`),
    getJSON(`${API}/api/v1/resources?limit=100`),
  ]);
  if (!stats || !stats.summary) throw new Error('stats 数据格式异常');

  // 用户总数：本机 user 表不在 screen API 中，沿用云端已有值或环境变量覆盖
  if (process.env.ARW_USER_TOTAL) {
    stats.summary.userTotal = Number(process.env.ARW_USER_TOTAL);
  }

  const payload = JSON.stringify(stats).replace(/'/g, "''");
  const sqlSnap = `INSERT INTO screen_snapshot (id,payload) VALUES (1,'${payload}') ` +
    `ON CONFLICT (id) DO UPDATE SET payload=EXCLUDED.payload, updated_at=now()`;

  const rows = (resources.items || []).map((r) => {
    const tags = JSON.stringify(Array.isArray(r.tags) ? r.tags : []).replace(/'/g, "''");
    return `(${[
      q(r.id), q(r.platform_id), q(r.platform_name), q(r.title), q(r.claim_method),
      q(r.region), q(r.quota_desc), `'${tags}'::jsonb`, q(r.status),
    ].join(',')})`;
  });
  const sqlRes = rows.length
    ? `INSERT INTO screen_resource (id,platform_id,platform_name,title,claim_method,region,quota_desc,tags,status) VALUES ` +
      rows.join(',') + ` ON CONFLICT (id) DO UPDATE SET platform_name=EXCLUDED.platform_name,title=EXCLUDED.title,` +
      `claim_method=EXCLUDED.claim_method,region=EXCLUDED.region,quota_desc=EXCLUDED.quota_desc,` +
      `tags=EXCLUDED.tags,status=EXCLUDED.status`
    : '';

  const bundle = { snapshot: sqlSnap, resource: sqlRes, stats: stats.summary, rows: rows.length };
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(path.join(OUT_DIR, 'sync-snapshot.sql'), sqlSnap, 'utf8');
  if (sqlRes) fs.writeFileSync(path.join(OUT_DIR, 'sync-resource.sql'), sqlRes, 'utf8');
  fs.writeFileSync(path.join(OUT_DIR, 'sync-meta.json'), JSON.stringify({ stats: stats.summary, rows: rows.length, at: new Date().toISOString() }, null, 2), 'utf8');

  console.log(JSON.stringify({ ok: true, ...bundle.stats, rows: rows.length, files: ['.cloudtmp/sync-snapshot.sql', '.cloudtmp/sync-resource.sql'] }, null, 2));
}

main().catch((e) => { console.error('[cloud-sync] failed:', e.message); process.exit(1); });
