-- 回滚：token 字段恢复为初始 VARCHAR(64)（仅 ALTER 父表，自动传播到分区）。
ALTER TABLE redirect_audit ALTER COLUMN token TYPE VARCHAR(64);
