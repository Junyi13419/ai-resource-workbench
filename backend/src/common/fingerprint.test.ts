import { describe, expect, it } from 'vitest';
import {
  computeResourceFingerprint,
  computeSourceFingerprint,
  contentHash,
  normalizeUrl,
} from './fingerprint.js';

describe('normalizeUrl', () => {
  it('小写 scheme/host、去默认端口、去 fragment', () => {
    expect(normalizeUrl('HTTPS://Example.COM:443/Path#frag')).toBe('https://example.com/Path');
  });

  it('剔除跟踪参数并对剩余查询参数排序', () => {
    const out = normalizeUrl('https://a.com/x?utm_source=ad&b=2&a=1#top');
    expect(out).toBe('https://a.com/x?a=1&b=2');
  });

  it('去除路径末尾斜杠（根路径除外）', () => {
    expect(normalizeUrl('https://a.com/list/')).toBe('https://a.com/list');
    expect(normalizeUrl('https://a.com/')).toBe('https://a.com/');
  });

  it('非法 URL 原样返回', () => {
    expect(normalizeUrl('不是链接')).toBe('不是链接');
  });
});

describe('computeSourceFingerprint', () => {
  it('同 URL 指纹稳定，跟踪参数不影响结果', () => {
    const a = computeSourceFingerprint('https://a.com/x?utm_source=ad');
    const b = computeSourceFingerprint('https://a.com/x');
    expect(a).toBe(b);
    expect(a).toMatch(/^[0-9a-f]{64}$/);
  });

  it('携带内容时指纹随内容变化', () => {
    const noContent = computeSourceFingerprint('https://a.com/x');
    const withContent = computeSourceFingerprint('https://a.com/x', 'hello');
    expect(withContent).not.toBe(noContent);
    expect(contentHash('hello')).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe('computeResourceFingerprint', () => {
  it('同平台同 URL 指纹一致', () => {
    const a = computeResourceFingerprint('LLM_TOKEN', 'https://a.com/x');
    const b = computeResourceFingerprint('llm_token', 'https://a.com/x');
    expect(a).toBe(b);
  });

  it('不同平台指纹不同（拍板 A-4：跨平台独立入库不合并）', () => {
    const a = computeResourceFingerprint('llm_a', 'https://same.com/x');
    const b = computeResourceFingerprint('llm_b', 'https://same.com/x');
    expect(a).not.toBe(b);
  });

  it('截止日参与指纹计算', () => {
    const a = computeResourceFingerprint('p', 'https://a.com/x', '2026-12-01T00:00:00Z');
    const b = computeResourceFingerprint('p', 'https://a.com/x', '2026-12-02T00:00:00Z');
    expect(a).not.toBe(b);
  });
});
