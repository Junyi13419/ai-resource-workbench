# AI 资源聚合工作台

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

## W3 里程碑（采集兜底 + 资源服务，本轮完成采集兜底部分）

- [x] 三级兜底链架构：L1 接口直采 → L2 cheerio 结构化解析 → L3 Playwright 渲染兜底
- [x] L1 收紧：HTTP 适配器仅接受 JSON 接口响应，非 JSON 抛错转交 L2/L3 兜底
- [x] L2 cheerio 适配器：选择器驱动结构化解析（item/title/url/summary/tags/deadline），支持链接退化模式与标题缺失兜底
- [x] L3 Playwright 适配器：懒加载浏览器渲染兜底，`domcontentloaded` + `networkidle` 等待，进程退出前清理浏览器实例
- [x] 提取工具 extract：content-type 校验、截止日期归一化（直接拼装避免时区偏移）、单页上限 200 条
- [x] FallbackAdapter 降级策略：按链顺序失败或空结果降级，全败聚合报错
- [x] 注册表升级为链注册：显式注册链优先、默认链按 platform.config.collect（listUrl/selectors）构建
- [x] 采集器接入兜底链：未传覆盖时按注册表链执行，未配置采集链时明确报错
- [x] 适配器自检路由扩展：返回已注册链 + 默认三级链描述
- [x] 单测 46 项全绿（10 个测试文件：含 extract / fallback / default-chain / playwright-adapter 新增用例）
- [ ] 真实平台适配器接入（按各平台 config.collect 配置链）
- [ ] 资源服务（resources 模块：列表/详情/搜索/标签）

## 排期

W1 基线与地基 → W2 数据层+采集框架 → W3 采集兜底+资源服务 → W4 导流+用户转化+前端骨架 → W5 领取/订阅+智能体基础版 → W6 大屏+后台 → W7 验收加固 → W8 灰度上线。详见《AI资源聚合工作台-项目交付方案.md》第 6 章。
