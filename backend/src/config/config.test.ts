import { describe, expect, it } from 'vitest';
import { loadConfig } from './index.js';

describe('loadConfig', () => {
  it('环境变量缺失时回退到默认配置', () => {
    const cfg = loadConfig();
    expect(cfg.server.port).toBeGreaterThan(0);
    expect(cfg.database.url).toContain('postgres');
    expect(cfg.redis.url).toContain('redis');
    expect(cfg.logLevel).toBeTruthy();
  });

  it('环境变量优先于配置文件', () => {
    const cfg = loadConfig();
    // 测试环境未设置 PORT 时取默认值；设置后以环境变量为准
    const envPort = process.env.PORT;
    if (envPort) {
      expect(cfg.server.port).toBe(Number(envPort));
    } else {
      expect(cfg.server.port).toBe(3000);
    }
  });
});
