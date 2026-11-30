-- ============================================================================
-- 001_init.up.sql —— 全网AI资源聚合平台社区•神☯机SHENJI 基线迁移（W1）
-- 数据建模定稿版（15 实体，一期落 14 张核心表）
-- 会话表 chat 按拍板 D-2 一期不纳入，二期再建
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS btree_gin;

-- 枚举：业务状态（双维度解耦：业务状态 + 数据新鲜度）
CREATE TYPE resource_status AS ENUM ('pending_review', 'published', 'rejected', 'expired', 'offline', 'archived');
CREATE TYPE data_status AS ENUM ('fresh', 'delayed', 'stale');
-- 拍板 A-2：地区国内/海外两档
CREATE TYPE region_enum AS ENUM ('domestic', 'overseas');
-- 拍板 A-1：领取方式 4 种取值
CREATE TYPE claim_method_enum AS ENUM ('free', 'points', 'code', 'vip');

-- ----------------------------------------------------------------------------
-- 平台（一期 15 家基线：llm_token 8 / image 3 / voice 2 / 3d 2）
-- ----------------------------------------------------------------------------
CREATE TABLE platform (
  id           BIGSERIAL PRIMARY KEY,
  name         VARCHAR(64)  NOT NULL UNIQUE,
  kind         VARCHAR(32)  NOT NULL, -- llm_token / image / voice / 3d
  base_url     VARCHAR(255),
  api_key_ref  VARCHAR(128),          -- 密钥托管引用，不存明文
  enabled      BOOLEAN      NOT NULL DEFAULT TRUE,
  config       JSONB        NOT NULL DEFAULT '{}'::jsonb,
  created_at   TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 活动（拍板 A-3：可选绑定，activity_id 可空）
-- ----------------------------------------------------------------------------
CREATE TABLE activity (
  id          BIGSERIAL PRIMARY KEY,
  title       VARCHAR(255) NOT NULL,
  platform_id BIGINT REFERENCES platform(id),
  start_at    TIMESTAMPTZ,
  end_at      TIMESTAMPTZ,
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 资源核心表（字段与资源卡片一一对应；fingerprint 唯一去重）
-- ----------------------------------------------------------------------------
CREATE TABLE resource (
  id             BIGSERIAL PRIMARY KEY,
  fingerprint    CHAR(64)     NOT NULL UNIQUE, -- SHA256(平台|活动/URL|截止日归一化)
  platform_id    BIGINT       NOT NULL REFERENCES platform(id),
  activity_id    BIGINT       REFERENCES activity(id), -- 可选绑定
  title          VARCHAR(255) NOT NULL,
  activity_title VARCHAR(255),
  quota_desc     TEXT,
  frequency_desc VARCHAR(255),
  region         region_enum  NOT NULL DEFAULT 'domestic',
  claim_method   claim_method_enum NOT NULL DEFAULT 'free',
  deadline_at    TIMESTAMPTZ,
  risk_note      TEXT,
  risk_level     SMALLINT     NOT NULL DEFAULT 0,
  status         resource_status NOT NULL DEFAULT 'pending_review',
  data_status    data_status  NOT NULL DEFAULT 'fresh',
  source_url     TEXT,
  source_fingerprint CHAR(64),                -- 采集源指纹（拍板 A-4 保留）
  alias          VARCHAR(255),                -- 跨平台合并预留（拍板 A-4）
  tags           JSONB        NOT NULL DEFAULT '[]'::jsonb,
  payload        JSONB        NOT NULL DEFAULT '{}'::jsonb,
  -- 领取字段组（拍板 A-1：一期不建独立领取历史表，领取记录落资源实例表）
  claim_user_id  BIGINT,
  claim_at       TIMESTAMPTZ,
  claim_status   VARCHAR(32),                 -- claimed / released / expired
  first_seen_at  TIMESTAMPTZ  NOT NULL DEFAULT now(),
  last_seen_at   TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ  NOT NULL DEFAULT now(),
  created_at     TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- 索引方案：多维筛选前导索引（status 固定最左前缀）+ 部分索引 + 三元组/标签 GIN
CREATE INDEX idx_resource_status_platform   ON resource (status, platform_id);
CREATE INDEX idx_resource_platform_region  ON resource (platform_id, region);
CREATE INDEX idx_resource_deadline_pub     ON resource (deadline_at) WHERE status = 'published';
CREATE INDEX idx_resource_title_trgm       ON resource USING gin (title gin_trgm_ops);
CREATE INDEX idx_resource_tags_gin         ON resource USING gin (tags);
CREATE INDEX idx_resource_claim_user       ON resource (claim_user_id) WHERE claim_user_id IS NOT NULL;

-- ----------------------------------------------------------------------------
-- 采集任务
-- ----------------------------------------------------------------------------
CREATE TABLE collect_task (
  id          BIGSERIAL PRIMARY KEY,
  platform_id BIGINT       NOT NULL REFERENCES platform(id),
  task_type   VARCHAR(32)  NOT NULL DEFAULT 'full', -- full / increment
  status      VARCHAR(32)  NOT NULL DEFAULT 'idle',  -- idle / running / success / failed
  config      JSONB        NOT NULL DEFAULT '{}'::jsonb,
  last_run_at TIMESTAMPTZ,
  next_run_at TIMESTAMPTZ,
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 采集日志（拍板 C-5：重试 3 次、指数退避）
-- ----------------------------------------------------------------------------
CREATE TABLE collect_log (
  id          BIGSERIAL PRIMARY KEY,
  task_id     BIGINT       REFERENCES collect_task(id),
  platform_id BIGINT       REFERENCES platform(id),
  status      VARCHAR(16)  NOT NULL,          -- success / failed
  attempt     SMALLINT     NOT NULL DEFAULT 1,
  message     TEXT,
  payload     JSONB        NOT NULL DEFAULT '{}'::jsonb,
  started_at  TIMESTAMPTZ,
  finished_at TIMESTAMPTZ,
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX idx_collect_log_task_created ON collect_log (task_id, created_at DESC);

-- ----------------------------------------------------------------------------
-- 资源状态流转日志（过期自动流转、待审核流转留痕）
-- ----------------------------------------------------------------------------
CREATE TABLE resource_status_log (
  id          BIGSERIAL PRIMARY KEY,
  resource_id BIGINT       NOT NULL REFERENCES resource(id) ON DELETE CASCADE,
  from_status resource_status,
  to_status   resource_status NOT NULL,
  reason      VARCHAR(255),
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX idx_status_log_resource ON resource_status_log (resource_id, created_at DESC);

-- ----------------------------------------------------------------------------
-- 用户（JWT 双 Token，密码仅存哈希）
-- ----------------------------------------------------------------------------
CREATE TABLE "user" (
  id            BIGSERIAL PRIMARY KEY,
  username      VARCHAR(64)  NOT NULL UNIQUE,
  email         VARCHAR(128) UNIQUE,
  password_hash VARCHAR(128),
  role          VARCHAR(16)  NOT NULL DEFAULT 'user', -- user / admin
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 订阅（拍板 A-6：事件驱动回写，落事件流水；权益整月粒度同步，T+1 对账）
-- ----------------------------------------------------------------------------
CREATE TABLE subscription (
  id              BIGSERIAL PRIMARY KEY,
  user_id         BIGINT       NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  plan            VARCHAR(32)  NOT NULL,
  status          VARCHAR(16)  NOT NULL DEFAULT 'active',
  effective_at    TIMESTAMPTZ  NOT NULL,
  expires_at      TIMESTAMPTZ,
  source_event_id VARCHAR(128), -- 会员系统事件 ID，T+1 对账用
  created_at      TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX idx_subscription_user ON subscription (user_id, status);

-- ----------------------------------------------------------------------------
-- 收藏
-- ----------------------------------------------------------------------------
CREATE TABLE favorite (
  id          BIGSERIAL PRIMARY KEY,
  user_id     BIGINT      NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  resource_id BIGINT      NOT NULL REFERENCES resource(id) ON DELETE CASCADE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, resource_id)
);

-- ----------------------------------------------------------------------------
-- 导流审计（按月分区，容量预案）
-- ----------------------------------------------------------------------------
CREATE TABLE redirect_audit (
  id          BIGSERIAL,
  token       VARCHAR(64) NOT NULL,
  user_id     BIGINT,
  client_ip   VARCHAR(45),
  target_url  TEXT        NOT NULL,
  platform_id BIGINT      REFERENCES platform(id),
  status      VARCHAR(16) NOT NULL DEFAULT 'success',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (id, created_at)
) PARTITION BY RANGE (created_at);

CREATE TABLE redirect_audit_202611 PARTITION OF redirect_audit
  FOR VALUES FROM ('2026-11-01') TO ('2026-12-01');
CREATE TABLE redirect_audit_202612 PARTITION OF redirect_audit
  FOR VALUES FROM ('2026-12-01') TO ('2027-01-01');

-- ----------------------------------------------------------------------------
-- 资源向量（text-embedding-3-small 1536 维，pgvector HNSW）
-- ----------------------------------------------------------------------------
CREATE TABLE resource_vector (
  id          BIGSERIAL PRIMARY KEY,
  resource_id BIGINT       NOT NULL REFERENCES resource(id) ON DELETE CASCADE,
  embedding   vector(1536) NOT NULL,
  model       VARCHAR(64)  NOT NULL DEFAULT 'text-embedding-3-small',
  version     INT          NOT NULL DEFAULT 1,
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT now(),
  UNIQUE (resource_id, version)
);
CREATE INDEX idx_resource_vector_hnsw ON resource_vector
  USING hnsw (embedding vector_cosine_ops);

-- ----------------------------------------------------------------------------
-- embedding 版本（双版本并存与灰度切换）
-- ----------------------------------------------------------------------------
CREATE TABLE embedding_versions (
  id           BIGSERIAL PRIMARY KEY,
  model        VARCHAR(64) NOT NULL,
  dim          INT         NOT NULL,
  status       VARCHAR(16) NOT NULL DEFAULT 'pending', -- pending / active / retired
  note         TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  activated_at TIMESTAMPTZ
);

-- ----------------------------------------------------------------------------
-- 大屏统计预聚合
-- ----------------------------------------------------------------------------
CREATE TABLE screen_stat (
  id           BIGSERIAL PRIMARY KEY,
  stat_date    DATE         NOT NULL,
  metric_key   VARCHAR(64)  NOT NULL,
  metric_value NUMERIC(18,4) NOT NULL DEFAULT 0,
  created_at   TIMESTAMPTZ  NOT NULL DEFAULT now(),
  UNIQUE (stat_date, metric_key)
);
