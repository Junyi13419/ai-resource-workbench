# 全网AI资源聚合平台社区•神☯机SHENJI

全形态 MVP：资源工作台 Web 应用 + 数据可视化大屏 + 内嵌智能体。技术底座与全部 28 项决策已定案，现按 8 周排期进入开发。

## 技术栈

| 层 | 选型 |
|---|---|
| 后端 | Fastify + TypeScript（模块化单体：六大模块 + common-kernel） |
| 前端 | Vue3 + Nuxt3（11 个 MVP 页面，大屏 1920×1080 定尺缩放） |
| 数据库 | PostgreSQL 15 + pgvector（text-embedding-3-small 1536 维） |
| 缓存 | Redis 7 |
| 迁移 | node-pg-migrate（版本化 up/down，禁止手工改生产表） |
| 编排 | Docker Compose + Nginx（TLS 终止，生产挂 CDN） |
| CI/CD | GitHub Actions + 阿里云镜像仓库（生产人工审批卡点） |

## 目录结构

```
ai-resource-workbench/
├── backend/                # 后端（Fastify + TS）
│   ├── config/             # 默认 YAML 配置（环境变量优先）
│   ├── scripts/            # 迁移运行器（读取 .env 调 node-pg-migrate）
│   └── src/
│       ├── common/         # common-kernel：指纹去重、重试退避
│       ├── config/         # Config 模块抽象（common-kernel）
│       ├── db/             # 连接池 + 基线迁移脚本
│       └── modules/        # 六大模块：resources/collection/user/agent/screen/redirect
│           └── collection/ # W2：适配器注册 / HTTP 适配器 / 采集器 / 调度器
├── frontend/               # 前端（Nuxt3）
├── infra/                  # docker-compose + Nginx
└── .github/workflows/      # CI 骨架
```

## 快速开始（dev）

```bash
# 1. 启动依赖与服务（postgres15+pgvector / redis / api / web / nginx）
docker compose -f infra/docker-compose.yml up -d

# 2. 初始化数据库（14 张核心表）
cp backend/.env.example backend/.env
npm run migrate

# 3. 开发模式
npm run dev            # 后端 :3000
npm -w frontend run dev  # 前端 :3002
```

## W1 里程碑（基线与地基）

- [x] 架构与数据模型定稿（14 张核心表基线迁移脚本，会话表 chat 按拍板 D-2 二期再建）
- [x] Config 模块抽象（环境变量 + YAML，拍板 B-3）
- [x] 服务骨架（Fastify 启动器 + 六大模块占位路由 + 健康检查）
- [x] 前端骨架（Nuxt3 布局 + 工作台首页占位）
- [x] dev 编排（Docker Compose）与 Nginx 反向代理
- [x] CI 骨架（校验 → 构建 → 测试 → 镜像）
- [ ] dev/test/staging 四层物理隔离环境（staging 接真实上游只读探测，按排期在环境资源就绪后展开）

## W2 里程碑（数据层 + 采集框架）

- [x] 数据层：pg 连接池统一查询入口 + 优雅关闭
- [x] common-kernel：URL 归一化 + SHA256 双指纹（资源指纹去重 / 采集源指纹预留，拍板 A-4）
- [x] 重试退避工具：3 次重试、指数退避 1min/5min/30min（拍板 C-5），耗尽抛错由采集器转告警
- [x] 采集框架：平台适配器接口 + 注册表、通用 HTTP 适配器（L1 接口直采，JSON/HTML 双解析）
- [x] 采集器：任务认领 → 采集 → 指纹去重入库（pending_review，拍板 C-3）→ 日志落账 → T+1 排期（拍板 C-2）
- [x] 失败队列：重试耗尽写 failed 日志 + 告警，任务置 failed 等待人工补采（拍板 C-5）
- [x] 调度器：周期轮询到期任务串行执行，随服务启动/优雅退出联动
- [x] 采集路由：任务入队 / 列表 / 手动触发补采 / 适配器自检
- [x] 单测 24 项全绿（指纹 / 重试 / 适配器 / 采集器 FakeStore）
- [ ] 真实平台适配器接入（W3 按各平台接口实现并注册，替换框架默认适配器）

## W3 里程碑（采集兜底 + 资源服务，已完成）

- [x] 三级兜底链架构：L1 接口直采 → L2 cheerio 结构化解析 → L3 Playwright 渲染兜底
- [x] L1 收紧：HTTP 适配器仅接受 JSON 接口响应，非 JSON 抛错转交 L2/L3 兜底
- [x] L2 cheerio 适配器：选择器驱动结构化解析（item/title/url/summary/tags/deadline），支持链接退化模式与标题缺失兜底
- [x] L3 Playwright 适配器：懒加载浏览器渲染兜底，`domcontentloaded` + `networkidle` 等待，进程退出前清理浏览器实例
- [x] 提取工具 extract：content-type 校验、截止日期归一化（直接拼装避免时区偏移）、单页上限 200 条
- [x] FallbackAdapter 降级策略：按链顺序失败或空结果降级，全败聚合报错
- [x] 注册表升级为链注册：显式注册链优先、默认链按 platform.config.collect（listUrl/selectors）构建
- [x] 采集器接入兜底链：未传覆盖时按注册表链执行，未配置采集链时明确报错
- [x] 适配器自检路由扩展：返回已注册链 + 默认三级链描述
- [x] **采集分页（W3）**：next 模式（nextSelector 翻页）/ url 模式（{page} 模板翻页），maxPages 上限保护，跨页按 sourceUrl 去重；L1/L2/L3 全链路支持
- [x] **真实平台接入（W3）**：一期 15 家平台种子（LLM Token 8 + 生图 3 + 语音 2 + 3D/综合 2），TS 种子与 DB 种子迁移同源，启动即注册三级采集链（`/api/v1/collect/adapters` 可见）
- [x] **资源服务（W3）**：resources 模块——列表（平台/标签/领取方式/地区多维筛选 + 排序 + 分页）、详情、关键词搜索（tsvector+trgm）、标签聚合、语义检索接口契约（一期 embedding 未写入降级提示）
- [x] 平台种子迁移：`002_seed_platforms`（up/down，ON CONFLICT 幂等）
- [x] 单测 73 项全绿（13 个测试文件：分页工具/适配器/default-chain/platforms 种子/resources 路由与 Store）
- [x] **真实平台选择器校准（W4 完成）**：15 家平台选择器按实际页面 DOM 校准（迁移 003 幂等同步），详见 W4 里程碑

## W4 里程碑（导流 + 平台校准 + 本机数据库，已完成）

- [x] **导流模块**：`POST /api/v1/redirect/tokens` 签发 HMAC-SHA256 签名 Token（base64url 载荷 + base64url 签名，`timingSafeEqual` 防时序攻击，payload 含 platformId/targetUrl/exp）；`GET /api/v1/redirect/:token` 验签 → 日额度校验 → 302 跳转；`GET /api/v1/redirect/audit` 审计列表
- [x] **导流安全**：targetUrl 同域校验（origin 必须等于 platform.base_url origin，防开放重定向）；日额度按 user_id（登录）或 client_ip（免登录）计数，当日 0 点起 20 次/日（拍板 A-5），超限 429 + failed 审计落账
- [x] **审计**：redirect_audit 月分区表（PARTITION BY RANGE created_at），成功/失败均落账
- [x] **15 家平台选择器 DOM 校准**：探测脚本 `scripts/probe-platforms.mjs` 批量抓取真实页面，按 DOM 类型分类——
  - SSR 文档站侧边栏（deepseek / kimi / zhipu / minimax / minimax_voice / baidu / aliyun / volcengine）：按文档导航选择器提取
  - SSR 卡片（siliconflow `a.motion_card` / nvidia 站内链接卡片）：卡片型提取（item 本身为 `<a>` 时取自身 href 与文本）
  - 纯 JS 壳（baichuan / xiaomi_llm / gitee_ai / liblibai / modelscope）：selectors 留空，退化同源链接，交 L3 Playwright 兜底
  - 修正 4 家失效 URL（deepseek→pricing、xiaomi→mimo.mi.com/docs、liblibai→liblib.art、minimax_voice→speech-t2a-http）
- [x] **提取工具增强（卡片型平台）**：item 为 `<a>` 时取自身 href 与文本；url 优先项内 url 选择器/项内首个 a；相对链接 resolveUrl 绝对化
- [x] **本机数据库就绪**：本机无 PG，部署 EnterpriseDB PG16.4 便携版 + pgvector 0.8.2（PG16 Windows 二进制），initdb（trust）→ 建库 `ai_resource_workbench` → `CREATE EXTENSION vector` → 迁移 001-004 全部跑通（16 张表 + 15 家平台落库）
- [x] **迁移脚本**：`003_sync_platform_selectors`（选择器校准同步，幂等）、`004_redirect_token_len`（redirect_audit.token 扩容 VARCHAR(64)→512，仅 ALTER 父表自动传播分区）
- [x] **迁移脚本修正**：node-pg-migrate 需位置参数 `up`（移除不存在的 `-u`），DATABASE_URL 由环境变量读取
- [x] **Fastify 5 兼容**：导流 Token 作路径参数超默认 100 上限，经 `routerOptions: { maxParamLength: 256 }` 传入
- [x] 单测 95 项全绿（16 个测试文件：导流 token/store/路由 21 项 + 既有 73 项 + 提取工具卡片型用例）
- [x] **真实 PG 冒烟通过**：采集链注册 15 条、资源列表真实查询 200、导流签发/302 跳转/审计落账、日额度用尽 429、跨域签发 400 拦截
- [x] **前端骨架（W4）**：Nuxt3 页面——工作台首页（平台/资源/标签统计）、资源库列表页（平台/领取方式/地区/排序筛选 + 搜索 + 分页）、资源详情页（信息展示 + **导流跳转**：先签发 Token 再 302）、登录/注册页、用户中心页；PC/移动自适应
- [x] **用户转化（W4）**：注册/登录/当前用户鉴权（Node 内置 scrypt 密码哈希 + HMAC 签名访问令牌，零新增依赖）；导流额度按登录 user_id / 免登录 client_ip 双维度（拍板 A-5）；用户中心展示当日剩余额度与重置时间
- [x] **平台列表接口**：`GET /api/v1/platforms`（启用平台精简列表，供前端筛选下拉）
- [x] **导流额度接口**：`GET /api/v1/redirect/quota`（登录按 user、免登录按 ip 维度返回已用/剩余/重置时间）

## W5 里程碑（领取/订阅 + 智能体基础版，已完成）

- [x] **领取（幂等）**：`POST /api/v1/resources/:id/claim`——领取记录落 resource 表内嵌字段组（claim_user_id/claim_at/claim_status，拍板 A-1 不建独立历史表），已领本人重复领取返回 `{ ok:true, alreadyClaimed:true }` 不更新；领取记录分页查询 `GET /api/v1/claims`
- [x] **收藏（幂等）**：`POST /api/v1/resources/:id/favorite`（ON CONFLICT DO NOTHING）、`DELETE /api/v1/resources/:id/favorite`、`GET /api/v1/favorites`
- [x] **订阅（幂等）**：`POST /api/v1/subscriptions`（target 校验 `platform:x|tag:x` 正则，非法 400；active 订阅部分唯一索引去重，重复返回 `duplicated:true`）、`GET /api/v1/subscriptions`、`DELETE /api/v1/subscriptions/:id`；迁移 005 建 subscription 表（effective_at 显式写入）
- [x] **用户转化 Store 修复**：claim 存在性判断、订阅删除键匹配、INSERT 补 effective_at
- [x] **智能体基础版**（拍板 D-2 一期单轮+工具调用）：简化 LangGraph 风格状态图——意图识别（领取/推荐/搜索/兜底）→ 工具规划 → 参数校验 → 工具执行 → 结果组织 → SSE 输出，MAX_TOOL_ROUNDS=3
- [x] **白名单工具**（只读）：search_resources / filter_resources / recommend_by_purpose（内置用途规则：免费/积分/兑换码/会员/地区/品类）/ get_claim_guide；白名单外工具返回 null
- [x] **SSE 流式输出**：`POST /api/v1/agent/chat` 事件序列 meta → delta* → resources → done|error；message 校验（必填、≤500）
- [x] **一期降级**：无模型接入恒走工具直查降级（`X-Degrade: tool-direct` 响应头 + meta 事件 degrade 字段）；Prompt 约束：禁止编造、风险原样转述、防注入、不代执行写操作
- [x] **前端页面**：领取记录页（claims.vue）、订阅管理页（subscriptions.vue）、智能体对话页（agent.vue，fetch+ReadableStream 消费 SSE，流式打字光标）；资源详情页新增领取/收藏操作卡片（幂等提示）；用户中心新增三列入口，导航加入智能体
- [x] **前端 /api 转发兜底路由**：Nuxt 3.21 devServer.proxy 未生效（请求被路由捕获 404），新增 `server/api/[...path].ts` catch-all 直转后端 3000（node req/res 原始流读取 + 流式回写，兼容 SSE），dev 与 build 后均生效
- [x] 单测 160 项全绿（22 个测试文件：user 模块领取/收藏/订阅 18 项 + agent 模块工具/编排/SSE 28 项 + 既有 114 项）
- [x] **全量验证**：后端 typecheck ✅、前端生产构建 ✅、真实 PG 冒烟——领取首次/幂等/不存在 404、收藏增/幂等/列表/删、订阅增/幂等/列表/删/非法 400、智能体 SSE 推荐/无结果不编造/X-Degrade 降级、未登录 401、经前端代理端到端注册→领取→记录全链路

## W6 里程碑（大屏 + 后台管理，已完成）

- [x] **大屏统计接口**（screen 模块）：`GET /api/v1/screen/stats?days=7` 五段聚合——summary（resource/platform/claim/favorite/subscription/redirect 9 项核心指标）、trend（近 N 天资源/导流/领取按天趋势，generate_series + to_char 日期格式化）、platforms（published 资源平台分布）、claimMethods（领取方式分布）、tags（标签频次 Top）；days 收敛 1-30，非法 400
- [x] **后台管理 API**（admin 模块，一期简化鉴权）：`X-Admin-Token` 头与 env `ADMIN_TOKEN` 比对（timingSafeEqual，未配置整体 503、错误令牌 401）
  - 资源审核：`GET /admin/resources`（默认 pending_review，status=all 看全量，分页）、`POST /admin/resources/:id/approve`（pending_review→published，写 resource_status_log）、`POST /admin/resources/:id/reject`（→rejected 带原因）、`POST /admin/resources/:id/online|offline`（状态守卫，非法流转 409）
  - 平台管理：`GET /admin/platforms`（全量含禁用）、`GET /admin/platforms/:id`、`POST /admin/platforms/:id/enable|disable`
  - 采集任务：`GET /admin/collect/tasks`、`POST /admin/collect/tasks/:id/run`（复用采集器）
  - 导流审计：`GET /admin/redirect/audit`
- [x] **大屏前端页面**（screen.vue）：1920×1080 定尺缩放（`transform: scale(min(100vw/1920, 100vh/1080))`）适配任意分辨率；深蓝渐变背景；4 张核心指标卡（资源总量/平台数/领取数/导流数）；自绘 SVG 图表——趋势折线（三序列+网格+图例）、平台分布横向条形（Top 8）、领取方式环形图、标签云（字号随频次）；30s 轮询刷新，loading/error 态
- [x] **后台前端页面**（admin.vue）：四 Tab——资源审核（状态筛选+分页+通过/驳回内联原因/上架/下架）、平台管理（全量列表+启用/停用）、采集任务（列表+立即采集执行态）、导流审计（时间/平台/目标/用户/IP/状态）；管理令牌 localStorage 存储；admin 接口独立封装 `adminApiGet/adminApiPost` 携带 `X-Admin-Token` 头（与用户体系 Authorization Bearer 分离）；SSR 环境 localStorage 用 `import.meta.client` 守卫
- [x] 单测 190 项全绿（26 个测试文件：screen 模块 7 项 + admin 模块 23 项 + 既有 160 项）
- [x] **全量验证**：后端 typecheck ✅、前端生产构建 ✅（2.48MB）、真实 PG 冒烟——大屏 stats 五段聚合（9 指标/8 趋势点/4 平台/2 领取方式/5 标签）、days=40 返回 400；后台无令牌 401/错误令牌 401/正确令牌 200、审核流转（通过→已发布、重复审核 409、下架→上架、驳回带原因→rejected 状态守卫）、平台停用/启用、采集任务列表、导流审计；经前端代理端到端验证，页面 SSR 正常

## W7 里程碑（验收与加固，已完成）

- [x] **QA 功能验收**（`scripts/w7-qa-acceptance.mts`）：34 条 P0 用例覆盖账号转化/浏览筛选/详情领取/收藏订阅/导流/采集治理/大屏/后台/智能体，经前端代理端到端，34/34 全绿
- [x] **安全测试**（`scripts/w7-security-test.mts`）：25 条用例覆盖越权/Token 篡改/重放/SQL 注入/XSS/admin 时序比对/未登录/伪造签名，25/25 全绿；**修复真实漏洞**：agent chat 接口补充 Bearer 鉴权守卫（未登录 401），单测同步补充 2 项鉴权用例
- [x] **性能压测**（`scripts/w7-perf-test.mts`）：固定并发压测列表/搜索/标签云/大屏/后台/agent SSE，所有接口 P99 ≤ 404ms，远优于 ≤10s 门禁；RPS 最高 588
- [x] **智能体评测**（`scripts/w7-agent-eval.mts`）：30 条标准问答（推荐/搜索/领取/兜底四类意图），**30/30 全绿——工具调用 100%、空结果合规 100%、关键词命中 100%、禁词合规 100%、幻觉率 0%**；期间修复两处真实缺陷：`searchResources` 自然语言整句分词（plainto_tsquery + 分词 ILIKE OR 三级匹配）、空结果回复回显关键词 + 卡片区域标签
- [x] **CI/CD 全链路 + 可观测性**：CI 流水线（typecheck + 单测 + 双端构建 + 镜像）本地全链路验证通过；可观测性模块（`backend/src/common/observability.ts`）——结构化访问日志（单行 JSON：method/route/status/durationMs/ip）、onError 统一错误日志、内存指标聚合；`/api/v1/metrics` 指标快照端点；`/api/v1/health` 升级为进程 + 数据库连通性探活（db=down 返回 503）；单测 3 项全绿
- [x] **备份/恢复与回滚演练**（`docs/rollback-playbook.md`）：PG 全量备份（pg_dump -Fc）+ 恢复到临时库演练通过（7 资源/15 平台数据完整）；前端构建产物快照与回滚切换演练通过（`scripts/w7-rollback-drill.sh`）
- [x] 单测 195 项全绿（27 个测试文件，新增 observability 3 项 + agent 鉴权 2 项 + 搜索分词相关）
- [x] **全量验证**：后端 typecheck ✅、全量单测 ✅、双端构建 ✅、真实 PG 端到端冒烟——health（db=ok）、列表/搜索、大屏 stats、后台未授权 503、agent 未登录 401、metrics 聚合，全部通过

## W8 里程碑（灰度上线，已完成）

- [x] **生产发布准备**：生产构建（后端 `dist/server.js` + 前端 Nuxt SPA 产物 2.48MB）；生产配置模板 `backend/.env.production.example`（含 REDIRECT_SECRET/ADMIN_TOKEN 强随机密钥要求）；生产启动脚本 `scripts/w8-prod-start.mjs`——加载 .env.production、必填项校验、**弱密钥预检（占位值/过短拒绝启动，负向验证通过）**、双端启动 + 健康检查；`.gitignore` 补充 `.env.production`；前端代理后端地址支持 `BACKEND_ORIGIN` 环境变量注入（生产加固）
- [x] **生产模式验证**：生产实例双端启动（后端 3000 + 前端 SPA 3001），health（db=ok）、SSR 页面（首页/资源库/智能体/大屏/后台 200）、代理转发、鉴权（后台无令牌 401、agent 未登录 401）全链路通过
- [x] **灰度观测体系**（`scripts/w8-gray-observe.mts`）：四大观测面——转化漏斗（注册→领取→导流→周活跃转化占比）、AI 指标（agent 调用/错误率）、采集成功率三口径（目标≥95%/灰度观察<90%/告警<80%）、导流审计（成功/失败分布 + 平台 Top）；支持单次采集与 `--watch` 持续观测，JSON 快照落盘 `docs/gray-observation/`
- [x] **灰度流量模拟与监控观察**（`scripts/w8-traffic-sim.mts`）：55 轮真实用户行为序列（注册→登录→浏览→搜索→领取→收藏→订阅→导流→agent 对话）全部成功；首日观测报告 `docs/gray-observation-report.md`——周活跃转化用户占比 5.1%（北极星基线 4% 达标）、agent 错误率 0%、导流 429 限流行为符合设计
- [x] **修复可观测性错误率口径缺陷**：`errorsTotal` 原把 4xx 客户端错误计入，改为按最终状态码口径——5xx 计 `errorsTotal`、4xx 单列 `clientErrorsTotal`（onError 触发时状态码未定稿，计数移至 onResponse）；新增 4xx 计数用例，单测 4/4 通过
- [x] **放量决策与回滚判定**（`scripts/w8-release-decision.mts` + `docs/gray-observation/rollback-criteria.md`）：交付方案 7.4 的 16 项回滚触发条件逐项落地为可执行判定；当前决策 **GO（可放量）**——技术硬指标全部达标（服务错误率 0%、接口耗时远低于阈值、安全 25/25、无 P0/P1），建议按 10%→30%→100% 梯度放量、每档复判
- [x] 单测 196 项全绿（27 个测试文件，新增 observability 4xx 口径用例）
- [x] **全量验证**：typecheck ✅、全量单测 ✅、双端构建 ✅、生产实例端到端冒烟（health/列表/搜索/metrics/SSR 页面）✅

## 实时数据大屏（真·连库）

按参考站智慧运营框架 1:1 复刻的大屏，已提供**实时数据版** `demo-site/screen-live.html`（同步部署于 `frontend/public/screen-live.html`）：

- **数据源**：从真实后端 API 拉取——`/api/v1/screen/stats`（PostgreSQL 预聚合）+ `/api/v1/resources`（资源明细），**30s 自动轮询**，顶部显示 `● 实时数据` 与更新时间戳
- **全部板块实时驱动**：大数字卡、平台覆盖排行、收录动态表、8 宫格 KPI、底部 3 圆环卡、活跃用户、资源运营、领取方式分布、趋势折线（真实日期轴）——无写死数字
- **本地访问**：生产实例 `http://127.0.0.1:3001/screen-live.html`（前端同源 `/api` 代理到后端 3000 → 本机 PG）
- **公网临时访问**：当前有效地址见 `docs/current-live-url.txt`；`bash scripts/live-tunnel.sh` 可手动启动 pinggy 隧道（免费版 60 分钟过期，浏览器首次访问点 "Enter site"）
- **自愈守护**：`node scripts/screen-keepalive.mjs --interval 20` 常驻，自动巡检并拉起掉线的 PG / 后端 / 前端 / 隧道（隧道重连后自动回写新地址到 `docs/current-live-url.txt`）；`--status` 只读巡检

> 架构说明：静态托管不提供数据库，公网"真·实时连本机 PG"只能通过隧道暴露本机应用实现；长期稳定公网实时服务需完整云化（后端+数据库上云）。详见 `docs/live-dashboard.md`。

### 固定域名云端实时大屏（推荐，已上线）

本地图方案更进一步——数据上云、固定域名、不依赖本机：

- **访问**：<https://ai-resource-workbench.app.workbuddy.host/?sharecode=YKVGS7A2PC>（固定域名，不过期，打开即云端实时大屏）
- **架构**：静态站 + WorkBuddy Cloud SDK 直读云数据库（`screen_snapshot` / `screen_resource` 两表，公开只读），30s 轮询，无本机依赖
- **数据同步**：本机数据变化后运行 `NODE_OPTIONS= ARW_USER_TOTAL=79 node scripts/cloud-sync.mjs` 生成 UPSERT SQL，经会话管理通道执行写回云端；详见 `docs/cloud-live-dashboard.md`
- 原静态演示站归档为 `demo-site/index-demo.html`；云端大屏源码 `demo-site/screen-cloud.html`

## 排期

W1 基线与地基 → W2 数据层+采集框架 → W3 采集兜底+资源服务 → W4 导流+用户转化+前端骨架 → W5 领取/订阅+智能体基础版 → W6 大屏+后台 → W7 验收加固 → W8 灰度上线。详见《AI资源聚合工作台-项目交付方案.md》第 6 章。**W1-W8 八周排期全部完成**。

## 交付总结

八周全量交付总结见 **`docs/delivery-summary.md`**（里程碑回顾、核心能力清单、质量门禁达成、遗留与后续、交付物索引）。
