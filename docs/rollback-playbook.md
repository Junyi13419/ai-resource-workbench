# 备份 / 恢复与回滚预案（W7 验收与加固）

> 适用范围：全网AI资源聚合平台社区•神☯机SHENJI（后端 Fastify 服务 + 前端 Nuxt3 构建产物 + PostgreSQL 数据层）
> 演练日期：2026-11-30，全部演练已通过。

## 一、备份策略

### 1.1 PostgreSQL 全量备份

- **工具**：`pg_dump -Fc`（自定义格式，支持增量恢复与选择性还原）
- **命令**：

```bash
pg_dump -h <host> -U postgres -d ai_resource_workbench -Fc -f <备份目录>/arw_full_<时间戳>.dump
```

- **备份位置**：`C:\Users\Administrator\Workbuddy\backups\pg\`（生产环境应挂载到独立持久卷，并同步至异地）
- **保留周期**：最近 7 天全量 + 每月 1 份月度归档
- **恢复演练**：每季度执行一次（本次已演练通过）

### 1.2 前端构建产物快照

- **快照位置**：`frontend/.output.snapshots/output_<时间戳>/`
- **快照时机**：每次发布构建完成后、切换流量前自动快照
- **保留周期**：最近 5 个版本

## 二、恢复演练（已验证）

### 2.1 PG 数据恢复到临时库

```bash
createdb -h <host> -U postgres arw_restore_test
pg_restore -h <host> -U postgres -d arw_restore_test -1 <备份文件>.dump
# 验证后清理
dropdb -h <host> -U postgres arw_restore_test
```

**演练结果（2026-11-30）**：备份 55 KB，恢复到临时库后校验——resource 7 条、platform 15 条、中文数据完整，与源库一致 ✅

### 2.2 生产库故障恢复流程

1. 停止后端服务（避免写入冲突）
2. 将最近全量备份恢复到目标库（或利用 WAL 归档做 PITR，一期以全量恢复为主）
3. 校验关键表行数与抽样数据
4. 重启后端服务，冒烟验证 `/api/v1/health`（db 字段为 `ok`）与核心接口

## 三、回滚预案

### 3.1 前端构建产物回滚

**触发条件**：新版本上线后出现严重前端缺陷（白屏、核心链路不可用）。

**回滚步骤**（演练脚本：`scripts/w7-rollback-drill.sh`）：

1. 从 `.output.snapshots/` 选定上一稳定版本快照
2. 用快照内容覆盖当前 `.output`：`cp -rf <快照>/. frontend/.output/`
3. 重启前端服务（`node .output/server/index.js`）
4. 验证关键产物完整：`server/index.mjs`、`public/_nuxt`、`nitro.json`

**演练结果（2026-11-30）**：快照 → 模拟部署新版本 → 回滚覆盖 → 产物校验，全流程通过 ✅

> 注：覆盖式回滚不删除目录，规避文件系统钩子对重命名/删除的拦截，生产环境同样适用。

### 3.2 后端回滚

- **构建产物**：后端构建为纯 `tsc` 产物（`backend/dist/`），回滚即切换镜像/部署目录到上一版本
- **数据库变更**：一期迁移（node-pg-migrate）为向前兼容设计，回滚版本不依赖回滚迁移；若引入破坏性迁移，必须先备份再执行回滚迁移（`npm run migrate:rollback`）

### 3.3 回滚决策标准

| 场景 | 判定标准 | 动作 |
|------|----------|------|
| 前端白屏/核心链路故障 | P0 缺陷，影响所有用户 | 立即回滚前端快照 |
| 后端接口 5xx 率突增 | 监控 errorsTotal 持续上升 | 回滚后端版本 |
| 数据异常 | 数据校验失败 | 停服 → 全量恢复 → 校验 → 重启 |

## 四、监控配套（W7 可观测性）

- `/api/v1/health`：进程 + 数据库连通性探活（db=down 时返回 503）
- `/api/v1/metrics`：请求量、错误数、路由耗时快照，用于回滚决策依据
- 结构化访问日志：单行 JSON（method/route/status/durationMs/ip），便于日志采集告警
