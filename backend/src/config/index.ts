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
export interface CollectConfig {
  /** 采集重试次数（拍板 C-5：3 次） */
  retryTimes: number;
  /** 指数退避间隔毫秒（拍板 C-5：1min/5min/30min） */
  backoffDelaysMs: number[];
  /** 单次采集请求超时（毫秒） */
  requestTimeoutMs: number;
  /** 调度器轮询间隔（毫秒） */
  schedulerIntervalMs: number;
}
export interface RedirectConfig {
  /** HMAC 签名密钥（env 注入，不落库不落 YAML 默认值） */
  secret: string;
  /** 单用户/单 IP 日导流额度（拍板 A-5：20 次/日） */
  dailyLimit: number;
  /** 导流 Token 有效期（天） */
  tokenTtlDays: number;
}
export interface AdminConfig {
  /** 后台管理令牌（env 注入，一期简化：X-Admin-Token 头比对） */
  token: string;
}
export interface SoftwareConfig {
  /** 软件外链跳转 HMAC 签名密钥（env 注入，不落库不落 YAML 默认值） */
  outlinkSecret: string;
  /** 单用户/单 IP 日跳转额度（与导流模块同口径，默认 20 次/日） */
  outlinkDailyLimit: number;
  /** 跳转凭据有效期（分钟，短时效约 10 分钟） */
  outlinkTokenTtlMinutes: number;
}
export interface AppConfig {
  server: ServerConfig;
  database: DatabaseConfig;
  redis: RedisConfig;
  collect: CollectConfig;
  redirect: RedirectConfig;
  admin: AdminConfig;
  software: SoftwareConfig;
  logLevel: string;
}

const DEFAULTS: AppConfig = {
  server: { port: 3000, host: '0.0.0.0' },
  database: { url: 'postgres://postgres:postgres@localhost:5432/ai_resource_workbench' },
  redis: { url: 'redis://localhost:6379' },
  collect: {
    retryTimes: 3,
    backoffDelaysMs: [60_000, 300_000, 1_800_000],
    requestTimeoutMs: 30_000,
    schedulerIntervalMs: 60_000,
  },
  redirect: {
    secret: '',
    dailyLimit: 20,
    tokenTtlDays: 7,
  },
  admin: {
    token: '',
  },
  software: {
    outlinkSecret: '',
    outlinkDailyLimit: 20,
    outlinkTokenTtlMinutes: 10,
  },
  logLevel: 'info',
};

type RawFileConfig = Partial<{
  server: Partial<ServerConfig>;
  database: Partial<DatabaseConfig>;
  redis: Partial<RedisConfig>;
  collect: Partial<CollectConfig>;
  redirect: Partial<RedirectConfig>;
  admin: Partial<AdminConfig>;
  software: Partial<SoftwareConfig>;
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
    collect: {
      retryTimes: Number(env.COLLECT_RETRY_TIMES ?? fileCfg.collect?.retryTimes ?? DEFAULTS.collect.retryTimes),
      backoffDelaysMs: (
        env.COLLECT_BACKOFF_MS
          ? env.COLLECT_BACKOFF_MS.split(',').map((v) => Number(v))
          : fileCfg.collect?.backoffDelaysMs ?? DEFAULTS.collect.backoffDelaysMs
      ),
      requestTimeoutMs: Number(
        env.COLLECT_REQUEST_TIMEOUT_MS ?? fileCfg.collect?.requestTimeoutMs ?? DEFAULTS.collect.requestTimeoutMs,
      ),
      schedulerIntervalMs: Number(
        env.COLLECT_SCHEDULER_INTERVAL_MS ?? fileCfg.collect?.schedulerIntervalMs ?? DEFAULTS.collect.schedulerIntervalMs,
      ),
    },
    redirect: {
      secret: env.REDIRECT_SECRET ?? fileCfg.redirect?.secret ?? DEFAULTS.redirect.secret,
      dailyLimit: Number(env.REDIRECT_DAILY_LIMIT ?? fileCfg.redirect?.dailyLimit ?? DEFAULTS.redirect.dailyLimit),
      tokenTtlDays: Number(
        env.REDIRECT_TOKEN_TTL_DAYS ?? fileCfg.redirect?.tokenTtlDays ?? DEFAULTS.redirect.tokenTtlDays,
      ),
    },
    admin: {
      token: env.ADMIN_TOKEN ?? fileCfg.admin?.token ?? DEFAULTS.admin.token,
    },
    software: {
      outlinkSecret: env.SOFTWARE_OUTLINK_SECRET ?? fileCfg.software?.outlinkSecret ?? DEFAULTS.software.outlinkSecret,
      outlinkDailyLimit: Number(
        env.SOFTWARE_OUTLINK_DAILY_LIMIT ?? fileCfg.software?.outlinkDailyLimit ?? DEFAULTS.software.outlinkDailyLimit,
      ),
      outlinkTokenTtlMinutes: Number(
        env.SOFTWARE_OUTLINK_TTL_MINUTES ?? fileCfg.software?.outlinkTokenTtlMinutes ?? DEFAULTS.software.outlinkTokenTtlMinutes,
      ),
    },
    logLevel: env.LOG_LEVEL ?? fileCfg.logLevel ?? DEFAULTS.logLevel,
  };
}
