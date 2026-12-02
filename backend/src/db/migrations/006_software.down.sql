-- 回滚 W6 软件大全板块建表：先审计（含分区）→ 软件 → 品类字典 → 枚举类型
-- 顺序要求：software_outlink_audit 含 software_id 外键，必须先于 software 删除
DROP TABLE IF EXISTS software_outlink_audit;  -- 自动级联删除 202611/202612 分区
DROP TABLE IF EXISTS software;
DROP TABLE IF EXISTS software_category;
DROP TYPE IF EXISTS software_status;
DROP TYPE IF EXISTS software_license;
DROP TYPE IF EXISTS software_source;
