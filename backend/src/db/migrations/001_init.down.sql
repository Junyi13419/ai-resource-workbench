-- ============================================================================
-- 001_init.down.sql —— 回滚：按依赖逆序删除全部基线表与枚举
-- ============================================================================

DROP TABLE IF EXISTS screen_stat;
DROP TABLE IF EXISTS embedding_versions;
DROP TABLE IF EXISTS resource_vector;
DROP TABLE IF EXISTS redirect_audit CASCADE;
DROP TABLE IF EXISTS favorite;
DROP TABLE IF EXISTS subscription;
DROP TABLE IF EXISTS "user";
DROP TABLE IF EXISTS resource_status_log;
DROP TABLE IF EXISTS collect_log;
DROP TABLE IF EXISTS collect_task;
DROP TABLE IF EXISTS resource;
DROP TABLE IF EXISTS activity;
DROP TABLE IF EXISTS platform;

DROP TYPE IF EXISTS resource_status;
DROP TYPE IF EXISTS data_status;
DROP TYPE IF EXISTS region_enum;
DROP TYPE IF EXISTS claim_method_enum;

DROP EXTENSION IF EXISTS vector;
DROP EXTENSION IF EXISTS pg_trgm;
DROP EXTENSION IF EXISTS btree_gin;
