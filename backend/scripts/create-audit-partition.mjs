// 审计分区预建脚本：为 software_outlink_audit 预建下月（或指定月份）分区
//
// 背景：006 迁移只预建了 202611 / 202612 两个分区，node-pg-migrate 不负责建分区。
//      运维巡检要求：下月分区需提前 7 天创建（2027-01 分区需在 2026-12-25 前建）。
//
// 用法：
//   node scripts/create-audit-partition.mjs                 # 预建下月分区
//   node scripts/create-audit-partition.mjs --month=2027-01  # 预建指定月份分区
//   DATABASE_URL=... node scripts/create-audit-partition.mjs  # 显式指定连接（优先级最高）
//
// 连接来源优先级：显式环境变量 DATABASE_URL > backend/.env.production > backend/.env
import { config as loadEnv } from 'dotenv';
import { Client } from 'pg';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// 本脚本位于 backend/scripts/，ROOT 为项目根目录
const ROOT = path.resolve(__dirname, '..', '..');

// 连接来源：显式环境变量 > .env.production > .env（dotenv 默认不覆盖已有变量）
loadEnv({ path: path.join(ROOT, 'backend', '.env.production'), quiet: true });
loadEnv({ path: path.join(ROOT, 'backend', '.env'), quiet: true });

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error('[create-audit-partition] 缺少 DATABASE_URL，请显式传入或配置 backend/.env(.production)');
  process.exit(1);
}

// 解析 --month=YYYY-MM
function resolveTargetMonth() {
  const arg = process.argv.find((a) => a.startsWith('--month='));
  if (arg) {
    const m = arg.slice('--month='.length).match(/^(\d{4})-(\d{2})$/);
    if (!m) {
      console.error('[create-audit-partition] --month 格式应为 YYYY-MM，例如 2027-01');
      process.exit(1);
    }
    const year = Number(m[1]);
    const month = Number(m[2]);
    if (month < 1 || month > 12) {
      console.error('[create-audit-partition] --month 月份超出 1-12');
      process.exit(1);
    }
    return { year, month };
  }
  // 默认：下个月（每月运行即为下月分区）
  const now = new Date();
  return {
    year: now.getFullYear() + (now.getMonth() === 11 ? 1 : 0),
    month: ((now.getMonth() + 1) % 12) + 1,
  };
}

const { year, month } = resolveTargetMonth();
const ym = String(year * 100 + month); // 分区后缀，如 202701
const partitionName = `software_outlink_audit_${ym}`;
const startDate = `${year}-${String(month).padStart(2, '0')}-01`;
const nextMonthDate = new Date(year, month, 1);
const endDate = `${nextMonthDate.getFullYear()}-${String(nextMonthDate.getMonth() + 1).padStart(2, '0')}-01`;

const client = new Client({ connectionString: databaseUrl });

try {
  await client.connect();

  // 幂等检查：分区是否已存在
  const exist = await client.query('SELECT 1 FROM pg_class WHERE relname = $1', [partitionName]);
  if (exist.rowCount > 0) {
    console.log(`[create-audit-partition] 分区 ${partitionName} 已存在，跳过（幂等）`);
    await client.end();
    process.exit(0);
  }

  await client.query(
    `CREATE TABLE ${partitionName} PARTITION OF software_outlink_audit
       FOR VALUES FROM ('${startDate}') TO ('${endDate}')`
  );
  console.log(`[create-audit-partition] 分区创建成功 ✅ ${partitionName}（${startDate} ~ ${endDate}）`);
} catch (err) {
  console.error(`[create-audit-partition] 分区创建失败：${err instanceof Error ? err.message : String(err)}`);
  process.exitCode = 1;
} finally {
  await client.end().catch(() => { /* 连接关闭失败不掩盖主错误 */ });
}
