# 固定域名云端实时大屏

把此前"本机 PG + 免费隧道"的临时实时链路，升级为**固定域名 + 云端数据库**的稳定方案：大屏页面部署在应用固定域名，数据直接读云数据库，不依赖本机端口、不依赖隧道、地址不再过期。

## 一、访问

- 固定域名：<https://ai-resource-workbench.app.workbuddy.host/?sharecode=YKVGS7A2PC>
- 该链接即云端实时大屏入口（`index.html`），30 秒自动刷新，右上角显示"● 实时数据"与更新时间。

## 二、架构

```
[浏览器] --固定域名--> [云端静态站 screen-cloud/index.html]
                              |
                              | WorkBuddy Cloud SDK (CDN)
                              | endpoint + publishableKey（publicConfig）
                              v
                      [云端 PostgreSQL]
                        ├─ screen_snapshot  (整包 stats JSON，单行 id=1)
                        └─ screen_resource  (资源明细)
```

与旧方案的区别：

| 维度 | 旧（live-dashboard） | 新（cloud-live-dashboard） |
|---|---|---|
| 域名 | pinggy 临时域名，60 分钟过期 | 应用固定域名，不过期 |
| 数据源 | 本机 3000 后端 → 本机 PG | 云端数据库 |
| 本机依赖 | 需 PG+后端+前端+隧道常驻 | **无**（纯静态站读云端） |
| 刷新 | 30s | 30s |
| 地址稳定性 | 需守护自动回写 | 固定 |

## 三、云数据库结构

- `screen_snapshot(id int pk check=1, payload jsonb, updated_at timestamptz)`
  - payload 与本机 `/api/v1/screen/stats` 返回结构完全一致：`summary / trend / platforms / claimMethods / tags`，另含 `summary.userTotal`。
- `screen_resource(id bigint pk, platform_id, platform_name, title, claim_method, region, quota_desc, tags jsonb, status, created_at)`
- RLS：两表均 `ENABLE ROW LEVEL SECURITY`，仅 `GRANT SELECT` 给 `authenticated, anon`，策略 `*_read_all USING(true)`——**公开只读，客户端无写入权限**。数据写入只走管理端 `exec_sql`。

## 四、数据同步

本机真实数据变化后，按以下步骤同步到云端：

1. 确保本机后端 3000 在跑（`health db=ok`）。
2. 生成 UPSERT SQL：
   ```bash
   NODE_OPTIONS= ARW_USER_TOTAL=79 node scripts/cloud-sync.mjs
   ```
   产物：`.cloudtmp/sync-snapshot.sql`、`.cloudtmp/sync-resource.sql`、`.cloudtmp/sync-meta.json`。
3. 在会话内用管理通道执行这两条 SQL（`workbuddy_cloudservice_db_exec_sql`，`mode=write`，逐条执行）。
4. 大屏 30 秒内自动显示新数据。

> 设计取舍：云端表保持只读、同步走管理通道，是为了不给公网开放写入权限。若后续需要全自动无人值守同步，可在云端加一个带鉴权的写入函数（RPC）并配置定时触发，属独立增强项。

## 五、初始化记录（2026-12-01）

- 云端应用：`wbapp_QXxqNFv3kHeG4CVDxEScS2`（复用已有应用，未新建、未二次扣费）。
- 建表 2 张、RLS 策略 2 条、只读授权 2 条。
- 迁移本机真实数据：资源 7、平台 15、订阅 57、导流 26、用户 79、领取 3、收藏 2，趋势 8 天。
- 读回验证：`SELECT ... FROM screen_snapshot` 返回 7/15/57/26、trend_days=8；`screen_resource` 7 行全 published。
- 线上验收：固定域名真实浏览器渲染，状态"● 实时数据"、KPI 全部真实值、图表齐全。
- 大屏前端：`demo-site/screen-cloud.html`（并复制为 `demo-site/index.html` 作为固定域名入口）；原演示站归档为 `demo-site/index-demo.html`。

## 六、SDK 接入要点

- CDN：`<script src="https://cdn.jsdelivr.net/npm/@tencent-ai/workbuddy-cloud-sdk@dev/lib/index.global.js">`
- 初始化（endpoint / oauthRelayBaseUrl / publishableKey 均来自 `publicConfig`，非密钥，可随前端发布）：
  ```js
  const cloud = WorkBuddyCloud.createWorkBuddyCloud({
    endpoint: 'https://ai-resource-workbench.app.workbuddy.host',
    oauthRelayBaseUrl: 'https://www.workbuddy.cn/v2/as/genie-baas/oauth',
    publishableKey: 'wbpk_...',
  });
  ```
- 读取：`cloud.database.from('screen_snapshot').select('payload,updated_at').eq('id',1)` 与 `cloud.database.from('screen_resource').select(...)`，均返回 `{data,error}`。
- 复用既有 1:1 复刻大屏的渲染逻辑（地球主视觉、8 KPI、三圆环、条形/折线图、Tab 缓动、下钻浮层），仅替换数据层。
