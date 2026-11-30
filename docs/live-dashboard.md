# 实时数据大屏说明

## 一、这是什么

按参考站（`ghh4ex.kicp.fun` 智慧基地运营管理系统）的整体框架 1:1 复刻、业务替换为「全网AI资源聚合平台社区•神☯机SHENJI」的数据大屏，并提供**真·实时数据版**。

- 静态框架版：`demo-site/screen.html`（内置真实数据导出快照，无后端依赖）
- **实时数据版**：`demo-site/screen-live.html`（= `frontend/public/screen-live.html`），从真实后端 API 拉取数据，30 秒轮询

## 二、实时数据链路

```
公网浏览器
   │  https://xxx.free.pinggy.net/screen-live.html
   ▼
pinggy 隧道 ──► 前端 Nuxt 3001（同源 /api 代理）
                     │  /api/v1/screen/stats
                     │  /api/v1/resources
                     ▼
              后端 Fastify 3000
                     │  pg 查询
                     ▼
              本机 PostgreSQL（ai_resource_workbench）
```

### 数据来源（全部真实，无写死）

| 板块 | API | 字段 |
|---|---|---|
| 大数字卡 / 8 宫格 KPI | `/api/v1/screen/stats` | `summary.resourceTotal / platformTotal / claimCount / subscriptionCount / redirectCount / favoriteCount` |
| 平台覆盖排行 | `/api/v1/screen/stats` | `platforms[]`（按资源数排序） |
| 领取方式分布 | `/api/v1/screen/stats` | `claimMethods[]` |
| 趋势折线图 | `/api/v1/screen/stats` | `trend[]`（真实日期轴） |
| 收录动态表 / 下钻 | `/api/v1/resources` | `items[]`（标题/平台/领取方式/额度/标签） |

顶部状态栏显示 `● 实时数据` + `更新 HH:MM:SS`；连接失败时变红显示 `● 连接中断` 并每 30s 自动重试。

## 三、如何访问

### 本机（稳定）

生产实例运行时访问：`http://127.0.0.1:3001/screen-live.html`

前置：PG(5432) + 后端(3000) + 前端(3001) 三个进程在跑。

### 公网（临时隧道）

```bash
bash scripts/live-tunnel.sh
```

脚本会先检查 PG/后端/前端就绪，再启动 pinggy 隧道并打印公网 URL，格式：

```
https://xxxx-113-74-187-188.free.pinggy.net/screen-live.html
```

- 浏览器首次访问会看到 pinggy 的 `Caution` 确认页，点 **Enter site** 即可（每个浏览器一次，之后直达）
- 免费隧道 **60 分钟过期**，重新运行脚本会分配新 URL

### 自愈守护（保持大屏长期在线）

```bash
node scripts/screen-keepalive.mjs --interval 20   # 常驻守护，每 20s 巡检
node scripts/screen-keepalive.mjs --status        # 只读巡检，不拉起任何服务
node scripts/screen-keepalive.mjs --once          # 单次巡检并自愈后退出
```

守护脚本负责四链路自愈，任一环节掉线自动拉起：

| 环节 | 探测 | 自愈动作 |
|---|---|---|
| PG(5432) | TCP 连接 | 确认无存活 postgres 进程后清残留 pid，再 `pg_ctl start` |
| 后端(3000) | `/api/v1/health` | 用 `dist/server.js` + 生产环境 detached 拉起 |
| 前端(3001) | `/screen-live.html` | 用 `.output/server/index.mjs` detached 拉起 |
| 公网隧道 | curl 探测 URL 文件地址 | 连续 3 轮（约 60s）不可达才重连，解析新域名回写 `docs/current-live-url.txt` |

- 当前有效公网地址记录在 `docs/current-live-url.txt`，隧道重连后自动更新；访问前读该文件即可
- 探测用 curl 而非 Node fetch（fetch 对 pinggy 偶发返回 0，会误触发重连）
- 单实例锁 `.screen-keepalive.lock` 防止重复守护导致端口冲突
- 巡检日志：`screen-keepalive.log`

## 四、架构约束与长期方案

**为什么公网实时必须走隧道**：WorkBuddy 的站点发布是静态托管，不提供 PostgreSQL；云端运行时没有本机业务数据库。因此在"静态托管"的公网链接里，页面只能读到内置快照数据，无法直连本机 PG。当前唯一能让公网看到"真·实时连库"数据的方式，就是把本机完整应用（前端+后端+PG）通过隧道暴露到公网。

**长期稳定方案（如需）**：把后端与数据库完整云化——
1. 后端改用云数据库（WorkBuddy Cloud Service 提供 Serverless PostgreSQL），或自建云数据库实例
2. 采集/导流/用户等写入链路全部指向云端库
3. 前端与后端一并部署到有数据库运行时环境
4. 大屏从云端 `/api/v1/screen/stats` 拉取，链接固定、不依赖本机

当前云服务环境已激活（复用应用 `wbapp_QXxqNFv3kHeG4CVDxEScS2`），可作为云化基础，但数据同步/写入链路改造属于独立工程，尚未实施。

## 五、验证记录

- 本地链路：`curl 127.0.0.1:3001/api/v1/screen/stats` 返回真实聚合（resourceTotal=7、redirect=26、trend 末日 2026-11-30）
- 公网链路：隧道 URL 返回实时页（HTTP 200，44,791 B）与实时 API（真实数据）
- 公网渲染：Edge 无头（非标准 UA 跳过确认页）截图确认顶部显示 `● 实时数据 更新 23:40:52`，全部板块真实数字
- 运行时交互验证：18/18 通过（下钻、Tab 切换、缩放、浮层）
