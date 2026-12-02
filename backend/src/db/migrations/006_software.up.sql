-- ============================================================================
-- 006_software.up.sql —— 软件大全板块：software / software_category / software_outlink_audit
-- W6 数据建模（储海量）：与 resources 模块完全独立，不做跨模块 join、不共享表
-- 跳转审计参照 redirect_audit 骨架（token + 日额度 + 审计），独立建表、同构不耦合
-- 软删机制为 status=offline（不设 deleted_at）；状态流转留痕（software_status_log）本期不做
-- ============================================================================

-- 枚举：软件状态机（决策 5：录入即待审，前台只读 published）
CREATE TYPE software_status AS ENUM ('pending_review', 'published', 'rejected', 'offline');
-- 枚举：授权类型
CREATE TYPE software_license AS ENUM ('free', 'freemium', 'paid', 'open_source', 'subscription');
-- 枚举：数据来源（一期人工录入，采集/用户提交为二期扩展预留）
CREATE TYPE software_source AS ENUM ('manual', 'collector', 'submitted');

-- ----------------------------------------------------------------------------
-- 品类字典表（后台可维护：新增/停用/排序；code 为主键，software 直接引用）
-- parent_code 自引用预留层级（一期 8 类均为顶级，parent_code 为 NULL）
-- ----------------------------------------------------------------------------
CREATE TABLE software_category (
  code        VARCHAR(32)  PRIMARY KEY,
  name        VARCHAR(64)  NOT NULL UNIQUE,
  parent_code VARCHAR(32)  REFERENCES software_category(code),
  sort        SMALLINT     NOT NULL DEFAULT 0,
  status      VARCHAR(16)  NOT NULL DEFAULT 'active',  -- active / disabled
  description VARCHAR(255),
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- 首批品类种子（8 类：办公/设计/开发/AI/影音/系统工具/教育/其他）
INSERT INTO software_category (code, name, sort, description) VALUES
  ('office',     '办公',    1, '办公效率类软件'),
  ('design',     '设计',    2, '设计创作类软件'),
  ('dev',        '开发',    3, '开发工具与 IDE'),
  ('ai',         'AI',      4, '人工智能类软件'),
  ('media',      '影音',    5, '音视频与多媒体软件'),
  ('system_tool', '系统工具', 6, '系统维护与实用工具'),
  ('edu',        '教育',    7, '教育学习类软件'),
  ('other',      '其他',    8, '未归类软件')
ON CONFLICT (code) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 软件主表（前台 SoftwareRow 字段；category 外键引用品类字典 code）
-- outlink_domain：入库时归一化域名，跳转端点白名单校验依据
-- 注意：软删机制为 status=offline，不设 deleted_at
-- ----------------------------------------------------------------------------
CREATE TABLE software (
  id             BIGSERIAL PRIMARY KEY,
  name           VARCHAR(128)  NOT NULL UNIQUE,            -- 软件名称（唯一）
  alias          VARCHAR(255),                             -- 别名/英文名
  category       VARCHAR(32)   NOT NULL REFERENCES software_category(code),
  description     TEXT,                                     -- 一句话简介
  platforms       JSONB        NOT NULL DEFAULT '[]'::jsonb,  -- ["Windows","macOS","Web","iOS","Android"]
  license        software_license NOT NULL DEFAULT 'free',
  price_desc     VARCHAR(255),                             -- 价格描述，如 "免费 / ¥98/月"
  official_url   TEXT          NOT NULL,                    -- 官网/下载页地址
  outlink_domain VARCHAR(255)  NOT NULL,                    -- 归一化外链域名（白名单校验依据）
  icon_url       VARCHAR(512),                             -- 图标地址
  tags           JSONB        NOT NULL DEFAULT '[]'::jsonb,
  source         software_source NOT NULL DEFAULT 'manual',
  status         software_status NOT NULL DEFAULT 'pending_review',
  created_at     TIMESTAMPTZ   NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ   NOT NULL DEFAULT now()
);

-- 索引方案
CREATE INDEX idx_software_category_status   ON software (category, status);
CREATE INDEX idx_software_published_created ON software (created_at DESC) WHERE status = 'published';
CREATE INDEX idx_software_name_trgm        ON software USING gin (name gin_trgm_ops);
CREATE INDEX idx_software_alias_trgm       ON software USING gin (alias gin_trgm_ops);
CREATE INDEX idx_software_fts               ON software USING gin (to_tsvector('simple', coalesce(name, '') || ' ' || coalesce(description, '')));
CREATE INDEX idx_software_tags_gin         ON software USING gin (tags);
CREATE INDEX idx_software_platforms_gin    ON software USING gin (platforms jsonb_path_ops);

-- ----------------------------------------------------------------------------
-- 跳转审计表（参照 redirect_audit 骨架：token + 日额度 + 审计；按月分区）
-- 分区表主键必须包含分区键，故 PRIMARY KEY (id, created_at)，与 redirect_audit 一致
-- ----------------------------------------------------------------------------
CREATE TABLE software_outlink_audit (
  id             BIGSERIAL,
  token          VARCHAR(512) NOT NULL,   -- 短时效跳转令牌（与 redirect 同构：payload+签名）
  software_id    BIGINT        REFERENCES software(id),  -- 弱引用不级联：软件下线走 status 软删
  target_url     TEXT          NOT NULL,
  outlink_domain VARCHAR(255)  NOT NULL,  -- 归一化域名（与 software.outlink_domain 一致性校验依据）
  user_id        BIGINT,                 -- 触发用户（匿名 NULL，与 redirect_audit 同构不设 FK）
  client_ip      VARCHAR(45),
  status         VARCHAR(16)  NOT NULL DEFAULT 'success',  -- success / failed
  fail_reason    VARCHAR(255),           -- 失败原因：domain_mismatch/token 失效/daily_limit_exceeded/software_offline
  created_at     TIMESTAMPTZ  NOT NULL DEFAULT now(),
  PRIMARY KEY (id, created_at)
) PARTITION BY RANGE (created_at);

CREATE TABLE software_outlink_audit_202611 PARTITION OF software_outlink_audit
  FOR VALUES FROM ('2026-11-01') TO ('2026-12-01');
CREATE TABLE software_outlink_audit_202612 PARTITION OF software_outlink_audit
  FOR VALUES FROM ('2026-12-01') TO ('2027-01-01');

-- 审计检索索引（分区表索引建在父表，自动传播到各分区）
CREATE INDEX idx_software_outlink_audit_token       ON software_outlink_audit (token);
CREATE INDEX idx_software_outlink_audit_software    ON software_outlink_audit (software_id, created_at DESC);
CREATE INDEX idx_software_outlink_audit_domain_time ON software_outlink_audit (outlink_domain, created_at DESC);
