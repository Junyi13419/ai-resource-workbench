// 迁移运行器：读取 .env 后调用 node-pg-migrate（拍板 B-1：迁移工具 node-pg-migrate）
// 用法：npm run migrate          → 执行全部未跑迁移（up）
//       npm run migrate:rollback → 回滚最近一批迁移（down，默认回滚 1 个）
//
// 重要：本项目迁移文件为 .up.sql / .down.sql 配对格式，必须启用分组 SQL 加载器
// （migrationLoaderStrategies 指定 loader: 'sql'）。默认的 legacySql 加载器会把
// 每个文件当作独立迁移单元：.down.sql 会被当成另一个 up 迁移记录、.up.sql 的
// down 被禁用（报 "User has disabled down migration"），导致回滚不可用。
// 2026-12-02 迁移演练实际暴露该问题后，改用编程式 API 修复。
import { config } from 'dotenv';
import { runner } from 'node-pg-migrate';

config();

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error('[migrate] 缺少 DATABASE_URL，请先复制 backend/.env.example 为 .env 并填写');
  process.exit(1);
}

const direction = process.argv[2] === 'down' ? 'down' : 'up';

await runner({
  databaseUrl,
  dir: 'src/db/migrations',
  direction,
  migrationsTable: 'pgmigrations',
  // .up.sql / .down.sql 配对文件必须走分组 SQL 加载器，否则回滚被禁用
  migrationLoaderStrategies: [{ extensions: ['.sql'], loader: 'sql' }],
});
