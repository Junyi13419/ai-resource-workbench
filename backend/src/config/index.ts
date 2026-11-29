import fs from 'node:fs';
import path from 'node:path';
import yaml from 'js-yaml';

/**
 * 配置模块（common-kernel）
 * 拍板 B-3：一期不引入配置中心，采用「环境变量 + YAML 配置文件」轻量方案，
 * 所有配置读取统一走本 Config 模块抽象；多环境多实例规模后再评估引入。
 * 优先级：环境变量 > config/config.yaml > 内置默认值
 */
export interface ServerConfig {
  port: number;
  host: string;
}
export interface DatabaseConfig {
  url: string;
}
export interface RedisConfig {
  url: string;
}
export interface AppConfig {
  server: ServerConfig;
  database: DatabaseConfig;
  redis: RedisConfig;
  logLevel: string;
}

const DEFAULTS: AppConfig = {
  server: { port: 3000, host: '0.0.0.0' },
  database: { url: 'postgres://postgres:postgres@localhost:5432/ai_resource_workbench' },
  redis: { url: 'redis://localhost:6379' },
  logLevel: 'info',
};

type RawFileConfig = Partial<{
  server: Partial<ServerConfig>;
  database: Partial<DatabaseConfig>;
  redis: Partial<RedisConfig>;
  logLevel: string;
}>;

export function loadConfig(): AppConfig {
  const env = process.env;

  let fileCfg: RawFileConfig = {};
  const yamlPath = env.CONFIG_YAML ?? path.join(process.cwd(), 'config', 'config.yaml');
  if (fs.existsSync(yamlPath)) {
    const parsed = yaml.load(fs.readFileSync(yamlPath, 'utf8'));
    if (parsed && typeof parsed === 'object') {
      fileCfg = parsed as RawFileConfig;
    }
  }

  return {
    server: {
      port: Number(env.PORT ?? fileCfg.server?.port ?? DEFAULTS.server.port),
      host: env.HOST ?? fileCfg.server?.host ?? DEFAULTS.server.host,
    },
    database: {
      url: env.DATABASE_URL ?? fileCfg.database?.url ?? DEFAULTS.database.url,
    },
    redis: {
      url: env.REDIS_URL ?? fileCfg.redis?.url ?? DEFAULTS.redis.url,
    },
    logLevel: env.LOG_LEVEL ?? fileCfg.logLevel ?? DEFAULTS.logLevel,
  };
}
