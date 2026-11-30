-- W5：subscription 幂等订阅支撑
-- 同一用户对同一 plan 仅允许一条 active 订阅（ON CONFLICT 去重依赖唯一索引）
CREATE UNIQUE INDEX idx_subscription_user_plan_active
  ON subscription (user_id, plan)
  WHERE status = 'active';
