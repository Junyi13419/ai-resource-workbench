-- W4 导流模块：redirect_audit.token 字段扩容。
-- 导流 Token = base64url(payload).base64url(HMAC-SHA256)，长度超过初始定义的 VARCHAR(64)。
-- 分区表只 ALTER 父表：PG 会自动将列变更传播到所有分区（无需逐分区 ALTER，逐分区会因继承列报错）。
ALTER TABLE redirect_audit ALTER COLUMN token TYPE VARCHAR(512);
