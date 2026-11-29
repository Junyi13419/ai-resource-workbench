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
│       ├── config/         # Config 模块抽象（common-kernel）
│       ├── db/             # 连接池占位 + 基线迁移脚本
│       └── modules/        # 六大模块：resources/collection/user/agent/screen/redirect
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

## 排期

W1 基线与地基 → W2 数据层+采集框架 → W3 采集兜底+资源服务 → W4 导流+用户转化+前端骨架 → W5 领取/订阅+智能体基础版 → W6 大屏+后台 → W7 验收加固 → W8 灰度上线。详见《AI资源聚合工作台-项目交付方案.md》第 6 章。
