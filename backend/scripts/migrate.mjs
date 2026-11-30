// 迁移运行器：读取 .env 后调用 node-pg-migrate（拍板 B-1：迁移工具 node-pg-migrate）
// 用法：npm run migrate          → 执行全部未跑迁移（up）
//       npm run migrate:rollback → 回滚最近一批迁移（down）
import { config } from 'dotenv';
import { spawn } from 'node:child_process';

config();

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error('[migrate] 缺少 DATABASE_URL，请先复制 backend/.env.example 为 .env 并填写');
  process.exit(1);
}

const direction = process.argv[2] === 'down' ? ['down'] : [];

const child = spawn(
  'node-pg-migrate',
  [direction[0] ?? 'up', '-m', 'src/db/migrations', ...direction.slice(1)],
  { stdio: 'inherit', shell: true }
);

child.on('close', (code) => {
  process.exit(code ?? 1);
});
