import { loadConfig } from '../config/index.js';

/**
 * 数据库连接池占位（common-kernel）
 * W1 仅完成迁移脚本与配置；W2 采集框架与 W3 资源服务接入时启用。
 */
export function getDbConfig(): { url: string } {
  return loadConfig().database;
}

// TODO(W2)：实例化 pg Pool，提供统一查询入口（node-pg-migrate 已先行接入基线表结构）
export const pool = null;
