# 神机工作台「软件大全」板块架构设计

> 架构师：梁承宇 ｜ 适用范围：神机工作台新增「软件大全」板块（全品类软件收录：办公、设计、开发、AI 等）
> 依据：需求纪要（用户已确认「新建独立软件数据板块」「收录范围为全品类软件」，本文档不更改该决策）

## 1. 架构总览

### 1.1 系统上下文与板块位置

「软件大全」作为与「资源库」并列的一级板块接入现有系统：前端新增软件大全页面并挂入顶部导航；后端新增独立 software 模块与独立数据表；复用现有 Fastify 模块化单体骨架、PG 连接池、admin 后台框架与采集模块的扩展模式。

```mermaid
flowchart LR
  U[用户浏览器] --> F[Nuxt 3 前端]
  F -->|/softwares 列表/详情| API[Fastify 后端]
  API --> SW[software 模块<br/>backend/src/modules/software/]
  SW --> SWS[SoftwareStore 数据层抽象]
  SWS --> PG[(PostgreSQL<br/>software 主表 + 品类字典表)]
  ADMIN[admin 后台模块<br/>X-Admin-Token 鉴权] --> SWS
  COL[collection 采集模块<br/>adapters 适配器链] -. 预留扩展点 .-> SWS
  F -->|软件外链跳转| RL[导流/跳转中间层<br/>复用 redirect 模块模式]
  RL --> OUT[第三方软件官网/下载页]
```

**关键链路（列表浏览）：**
前端 `pages/softwares/index.vue` 发起 `GET /api/v1/softwares?category=&keyword=&sort=&page=` → 路由层（index.ts）参数校验 → SoftwareStore（store.ts，PG 实现）拼 SQL（品类过滤 + 关键词搜索 + 分页排序）→ 返回 `{items, total, page, pageSize}` → 前端渲染卡片列表。

**关键链路（详情与跳转）：**
详情页 `pages/softwares/[id].vue` 调 `GET /api/v1/softwares/:id` 取详情；点击"访问官网"时，前端申请跳转凭据（`GET /api/v1/softwares/:id/outlink`），后端校验目标域名白名单后签发短时效 token + 目标 URL，前端携带 token 经跳转端点 302 到软件官网；跳转端点落审计、计日额度。

### 1.2 与 resources 模块的边界（软件模块独立于资源模块）

| 维度 | resources（资源库） | software（软件大全） |
|------|-------------------|-------------------|
| 业务语义 | AI 免费额度/活动类资源，面向"领取、兑换、截止时间"场景 | 全品类软件（办公/设计/开发/AI），面向"发现 → 访问官网/下载页"场景 |
| 核心字段 | claim_method、quota_desc、deadline_at、platform_id（活动平台） | category、license、platforms（运行平台）、official_url（官网地址） |
| 状态机 | published/pending_review/rejected/expired（与采集审核流耦合） | published/pending_review/rejected/offline（独立审核流，不依赖活动时效） |
| 数据来源 | 采集器自动采集为主（fingerprint 去重、payload 快照） | 人工录入 + 采集扩展（预留） |
| 跳转方式 | 导流 token（平台同域跳转，redirect 模块） | 异域外链跳转（域名白名单 + 审计，见 4.4） |

**边界原则：** software 模块不引用 resources 模块的任何代码与表；两者仅在前端导航上并列，数据模型、接口路径（`/api/v1/softwares` vs `/api/v1/resources`）、管理入口各自独立。**不做跨模块 join，不做共享表。**

### 1.3 模块清单与职责

| 模块 | 职责 | 依赖 | 技术栈 |
|------|------|------|--------|
| `frontend/pages/softwares/index.vue` | 软件大全列表页：品类筛选、关键词搜索、排序、分页 | 后端 software API | Nuxt 3 / Vue 3 |
| `frontend/pages/softwares/[id].vue` | 软件详情页：详情展示、外链跳转入口 | 后端 software API、跳转端点 | Nuxt 3 / Vue 3 |
| `frontend/app.vue`（导航改造） | 顶部导航新增「软件大全」一级入口 | 无 | Nuxt 3 |
| `backend/src/modules/software/index.ts` | 路由层：前台读接口、跳转凭据签发、参数校验、错误码 | SoftwareStore 抽象 | Fastify |
| `backend/src/modules/software/store.ts` | 数据层：SoftwareStore 接口定义 + PG 实现（列表/详情/搜索/品类聚合） | `db/pool.js` query 封装 | pg（沿用） |
| `backend/src/modules/software/*.test.ts` | 路由层 FakeStore 单测、数据层 SQL 测试 | vitest（沿用） | vitest |
| `backend/src/modules/admin`（扩展） | 软件条目管理接口（增/改/上下架/审核），复用 adminToken 鉴权 | SoftwareStore 抽象 | Fastify（沿用） |
| `backend/src/modules/collection/adapters`（扩展预留） | 后续软件自动采集的适配器链（复用现有 cheerio/http/playwright 链模式） | 无（一期不实现） | cheerio/playwright（沿用） |

## 2. 技术选型

| 领域 | 主选方案 | 备选（被否决） | 否决原因 | 适用前提 |
|------|---------|--------------|---------|---------|
| 前端框架 | **沿用 Nuxt 3 + Vue 3**（新增 pages/softwares/*.vue，天然符合文件路由） | 新建独立前端工程 / 改用 Nuxt 4 | 团队已熟练、路由与布局（app.vue 导航）现成，独立工程徒增构建与部署成本；Nuxt 4 无刚需且升级迁移有风险 | 现有工程结构稳定，无跨端诉求 |
| 后端框架 | **沿用 Fastify + TypeScript 模块化单体**（新增 software 模块注册到 modules/index.ts） | 拆分微服务（software 独立服务）/ 迁移 NestJS | 当前规模（单库单服务）下微服务收益为零，徒增运维、部署与联调成本；NestJS 对现有 store.ts 手写 SQL 风格无增益，重写成本高 | 模块间共享连接池与配置，团队规模小、运维能力以单体为基线 |
| 数据访问 | **沿用 pg 连接池 + 手写 SQL + Store 接口抽象**（参照 resources/store.ts 模式） | 引入 ORM（Prisma / TypeORM / Drizzle） | 现有六大模块已统一 store.ts 模式且测试完善；ORM 对本数据量级收益低，引入后需全模块迁移、增加学习与 SQL 失控风险（复杂筛选/排序需退回原生 SQL） | 团队对 SQL 可控性要求高，查询以多条件筛选+排序为主，ORM 无优势 |
| 缓存 | **一期不引入 Redis**（直接读 PG + 索引；品类聚合等轻量热点可在应用层做进程内短 TTL 缓存） | 引入 Redis / ioredis 做列表与聚合缓存 | 软件条目为千级~万级低变更数据，PG 索引即可达标；引入 Redis 新增基础设施、一致性与运维面，与"不过度设计"原则冲突 | 【待确认】是否已有 Redis 基建/运维能力；若后续列表 QPS 上升再评估 |
| 关键词搜索 | **沿用 PG tsvector + trgm 方案**（复用 resources 的分词匹配思路，建议抽取 `common/search.ts` 公共分词工具） | 引入 Elasticsearch / MeiliSearch | 数据量级远未到全文检索引擎门槛；引入即新增集群运维、同步链路与成本 | 搜索为标题/简介子串与全文匹配，PG 方案已验证 |
| 外链跳转 | **复用 redirect 导流模块的"token + 日额度 + 审计"骨架，新增异域外链模式（域名白名单校验）** | 前端直接裸链接跳转（`<a href="official_url" target="_blank">`）/ 完全复用 redirect 同域校验 | 裸链接存在开放重定向与钓鱼风险（URL 可被后台配置者或篡改注入恶意地址），且无法审计与限流；redirect 的同域校验只允许平台主站，无法覆盖第三方软件官网，需新增异域白名单模式 | 外链为第三方异域域名，必须可审计、可限流、可阻断 |
| 品类体系 | **品类字典表 software_category（含层级与排序）** | 枚举字段 category（VARCHAR）/ 纯标签 tags | 全品类软件分类需运营维护（新增品类、调整层级），枚举写死在代码或字段里扩展需改表+改代码；字典表可支撑筛选下拉与聚合统计 | 品类需后台可维护，分类维度会随运营调整【待确认：是否接受字典表维护成本】 |

## 3. 模块划分

### 3.1 后端 software 模块（参照 resources 组织方式）

```
backend/src/modules/software/
├── index.ts        # 路由层：createSoftwarePlugin(store) 工厂，注入 SoftwareStore，便于 FakeStore 单测
│                   #   - 前台读接口：列表 / 详情 / 搜索 / 品类聚合
│                   #   - 跳转凭据：GET /api/v1/softwares/:id/outlink（白名单校验后签发 token+url）
├── store.ts        # 数据层：SoftwareStore 接口 + createPgSoftwareStore() PG 实现
│                   #   - listSoftwares / getSoftware / searchSoftwares / listCategories
├── index.test.ts   # 路由层单测（FakeStore 注入，参数校验/错误码/状态过滤）
└── store.test.ts   # 数据层测试（PG 实现的 SQL 行为，参照 resources 测试风格）
```

**分层约定：** 路由层只做参数校验、枚举校验、状态过滤（前台仅 `published`）与错误码映射，不写 SQL；数据层只做 SQL 拼装与行映射，不感知 HTTP。与 resources 完全一致的工厂注入模式，保证测试可注入、存储可替换。

**公共工具抽取（可选，建议）：** resources 中的 `splitSearchSegments` 分词逻辑建议抽取到 `backend/src/common/search.ts`，供 software 复用，避免分词规则两份维护。

### 3.2 管理面归属

软件条目的增/改/审核/上下架接口**放在 admin 模块**（新增 `/api/v1/admin/softwares` 系列，复用现有 `X-Admin-Token` 鉴权 guard），与 resources 的后台管理组织方式一致，避免在 software 模块内再开一套鉴权。管理界面入口【待确认：并入现有 admin.vue 还是新建软件管理页】。

### 3.3 前端模块划分

```
frontend/
├── app.vue                    # 顶部导航新增「软件大全」链接（与首页/资源库/智能体/用户中心并列）
├── pages/softwares/
│   ├── index.vue              # 列表页：品类筛选栏 + 关键词搜索框 + 排序 + 分页卡片
│   └── [id].vue               # 详情页：软件信息 + 访问官网/下载跳转按钮
└── composables/
    └── useSoftwareApi.ts      # API 封装（列表/详情/搜索/品类/跳转凭据），参照现有 composables 风格
```

## 4. 接口契约

> 统一响应结构；错误码沿用现有风格（400 参数/枚举非法、401 未授权、403 无权限、404 不存在、409 状态流转冲突、503 未配置/不可用）。

| API | 方法 | 入参 | 出参 | 同步/异步 | 错误码 |
|-----|------|------|------|----------|--------|
| `/api/v1/softwares` | GET | Query：`category`（品类 id/编码）、`keyword`（可选，非空走搜索逻辑）、`platform`（运行平台过滤，可选）、`license`（授权类型过滤，可选）、`sort`（newest/hot/name，默认 newest）、`page`（默认 1）、`pageSize`（默认 20，上限 50） | `{ items: SoftwareRow[], total, page, pageSize }` | 同步 | 400（sort/license 等枚举非法、pageSize 超限）、500 |
| `/api/v1/softwares/search` | GET | Query：`q`（关键词，必填）、`limit`（默认 20，上限 50） | `{ items: SoftwareRow[], keyword }` | 同步 | 400（q 缺失）、500 |
| `/api/v1/softwares/categories` | GET | Query：`limit`（默认 50，上限 100） | `{ categories: [{ id, name, count }] }`（品类聚合 Top N，供筛选栏） | 同步 | 500 |
| `/api/v1/softwares/:id` | GET | Params：`id`（正整数） | `{ software: SoftwareRow }`；非 published 按 404 语义 | 同步 | 400（id 非法）、404（不存在/未发布） |
| `/api/v1/softwares/:id/outlink` | GET | Params：`id`；校验软件 published 且 official_url 域名在白名单内 | `{ url, token }`（短时效跳转凭据，建议 10 分钟有效） | 同步 | 400、404、403（域名不在白名单/软件已下架） |
| `/api/v1/softwares/:id/outlink/go` | GET | Params：`token`（校验签名、时效、日额度） | 302 跳转到目标 URL，并落审计 | 同步 | 400（token 非法）、403（超出日额度）、404 |
| `/api/v1/admin/softwares` | GET/POST | Query：`status/keyword/page/pageSize`（列表，管理端可见全量状态）/ Body：软件条目字段 | `{ items,total,page,pageSize }` / `{ software }` | 同步 | 401（adminToken 缺失/错误）、409（如重名等业务冲突） |
| `/api/v1/admin/softwares/:id` | PUT/DELETE | Body：更新字段 / 删除（建议软删） | `{ software }` / `{ ok: true }` | 同步 | 401、404、409（状态不允许该操作） |
| `/api/v1/admin/softwares/:id/review` | POST | Body：`action`（approve/reject，reject 带 `reason`）/ `online`/`offline` | 状态流转结果 | 同步 | 401、409（状态机不允许流转） |

**SoftwareRow 字段草案（前台）：**

```
{
  id: number,                 // 主键
  name: string,               // 软件名称（唯一）
  alias: string | null,       // 别名/英文名
  category: string,           // 品类编码（关联 software_category.code）
  category_name: string,      // 品类展示名（联表回填）
  description: string,        // 一句话简介
  platforms: string[],        // 运行平台：["Windows","macOS","Web","iOS","Android"]，jsonb
  license: string,            // 授权：free/freemium/paid/open_source/subscription
  price_desc: string | null,  // 价格描述，如 "免费 / ¥98/月"
  official_url: string,       // 官网/下载页地址
  outlink_domain: string,     // 外链域名（白名单校验依据，入库时归一化）
  icon_url: string | null,    // 图标
  tags: string[],             // 标签，jsonb
  source: string,             // 来源：manual（人工录入）/collector（采集）/submitted（用户提交）【待确认：一期是否开用户提交】
  status: string,             // published/pending_review/rejected/offline
  created_at: string,         // ISO 时间
  updated_at: string
}
```

**排序字段映射（`sort`）：** `newest` → `created_at DESC`；`hot` → 热度字段 DESC（一期建议以 `updated_at`/最后维护时间近似，独立热度统计【待确认】）；`name` → `name COLLATE` 升序。

## 5. 非功能性设计

| 维度 | 目标 | 实现手段 | 验证方式 |
|------|------|---------|---------|
| 性能 | 列表接口 P95 < 200ms；搜索接口 P95 < 300ms（数据量 ≤ 1 万条规模）；列表分页上限 50、详情单查 | 品类/状态复合索引；`name` 建 trgm 索引支持模糊；tsvector 全文索引（如延用 resources 方案）；分页参数强约束（pageSize ≤ 50）；搜索 SQL 限制 limit ≤ 50 | 压测脚本 + 慢查询日志（现有 observability 模块可加 SQL 耗时埋点）；上线后监控 P95 |
| 可用性 | 前台读接口可用性与现有系统一致（读路径不依赖缓存与外部服务，单点故障面小）；采集/审核失败不影响前台展示 | 数据层仅依赖 PG；前台只读 published；跳转端点失败时前端降级为提示"跳转异常，请复制链接访问"；无缓存意味着无缓存击穿/雪崩问题 | 健康检查 `/api/v1/health` 扩展 DB 连通（已存在）；故障演练：模拟 PG 抖动观察降级表现 |
| 安全 | 防开放重定向/钓鱼外链；后台管理接口强鉴权；SQL 注入零风险；前端 XSS 防护 | 外链域名白名单（入库归一化域名 + 跳转端点二次校验）+ token 短时效（10 分钟）+ 日额度限流 + 审计落账（复用 redirect 模块模式）；admin 接口沿用 `X-Admin-Token` timingSafeEqual 鉴权；SQL 全部参数化（现有 query 封装已保证）；前端不渲染第三方内容，链接仅经跳转端点中转 | 安全用例：白名单外域名、伪造 token、超日额度、非法 adminToken 逐一回归；外链地址校验单测 |
| 成本 | 不新增基础设施依赖（无 Redis/ES），开发与运维成本可控 | 复用现有 Fastify/pg/admin/采集骨架；新增仅 software 模块 + 2 张表 + 索引 + 迁移脚本 | 依赖清单对比（不新增 runtime 依赖）；迁移与部署流程复用现有脚本 |

## 6. 数据流转与存储概要

> 详细建模交由数据建模工程师，此处仅给分工与选型方向。

- **`software` 主表**：软件条目全量字段（含上文 SoftwareRow），`tags`/`platforms` 用 jsonb，`name` 唯一约束（防重复收录），`official_url` 存储并归一化 `outlink_domain` 字段用于白名单校验。
- **`software_category` 品类字典表**：`code / name / sort / status`，后台可维护，支撑筛选栏与聚合统计（避免品类枚举写死）。
- **`software_outlink_audit` 跳转审计表**：token、目标 URL、用户标识、时间、结果，用于追溯与风控（与 redirect 模块的审计表同构，可独立建表不耦合）。
- **采集相关**（二期扩展预留）：若接入自动采集，软件条目沿用 `source/collector` 标记 + 指纹去重思路，可复用 collection 模块的采集日志表结构，具体【待确认：采集日志是否复用 collection 表还是新建 software_collect_log】。
- **迁移**：沿用 `node-pg-migrate`（`npm run migrate`），新增迁移脚本建表 + 索引；上线走现有迁移/回滚流程。

## 7. 演进路径与风险

| 触发条件 | 演进动作 | 成本估计 |
|----------|---------|---------|
| 软件条目 > 1 万，或列表/搜索 P95 超出预算 | 引入应用层进程内短 TTL 缓存（品类聚合、详情），再评估 Redis；搜索升级 pgvector 语义检索（复用 resources/semantic 的降级→启用模式） | 低→中；不改接口契约 |
| 软件自动采集需求明确（二期） | software 模块接入 collection 适配器链：新增软件平台适配器（复用 cheerio/http/playwright 三级兜底链与指纹去重），落库走 `source=collector` + 审核流 | 中；主要是平台适配器开发 |
| 用户提交/推荐软件（UGC）需求明确 | 新增提交表单 + submitted 状态审核流，管理端加审核队列视图 | 中；需补用户侧接口与防刷 |
| 管理复杂度上升（多运营角色、权限细分） | admin 模块从单一 adminToken 演进为角色权限体系；software 管理面可独立为 admin/software 子模块 | 中；触及 admin 模块 |
| 整体业务规模显著扩张 | 模块化单体按域拆分微服务，software 可独立为服务（本文档 API 契约即其服务边界），共享 PG 或独立库 | 高；需先有服务治理与可观测性基础 |

### 架构风险与待确认

1. **【待确认】品类体系形态**：推荐字典表，但若运营接受固定枚举，可退化为 `category` 字段以简化（影响管理端维护功能与聚合查询设计）。
2. **【待确认】外链跳转策略**：白名单由运营后台维护还是先宽松校验（http/https + 域名归一化）？跳转 token 与 redirect 模块是否合并复用还是 software 自建同构表，涉及与 redirect 模块的耦合度。
3. **【待确认】热度排序数据来源**：一期用维护时间近似，还是需要独立的浏览/点击统计（后者需埋点与统计表）。
4. **【待确认】用户提交入口**：一期仅人工录入 + 采集扩展，还是需要开放用户提交与推荐。
5. **【待确认】管理界面形态**：软件管理并入现有 admin.vue 还是新建独立管理页。
6. **【待确认】与资源库的收录边界**：资源库可能已含"软件类资源"，需在产品侧明确两板块的收录口径（建议软件大全聚焦"软件本体"、资源库聚焦"额度/活动"），并在详情页做互链，避免用户心智混淆与重复维护。
