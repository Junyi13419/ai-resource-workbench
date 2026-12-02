import { describe, expect, it } from 'vitest';
import { createSoftwareOutlinkToken, verifySoftwareOutlinkToken } from './token.js';

const SECRET = 'test-secret-for-software-outlink-token';

describe('software/token 外链跳转 Token 签发与校验', () => {
  it('签发后可正确验签通过', () => {
    const exp = Math.floor(Date.now() / 1000) + 600;
    const token = createSoftwareOutlinkToken(
      { softwareId: 3, targetUrl: 'https://www.photopea.com', exp },
      SECRET,
    );

    const payload = verifySoftwareOutlinkToken(token, SECRET);
    expect(payload.softwareId).toBe(3);
    expect(payload.targetUrl).toBe('https://www.photopea.com');
    expect(payload.exp).toBe(exp);
  });

  it('Token 结构为 base64url(payload).base64url(签名)', () => {
    const token = createSoftwareOutlinkToken(
      { softwareId: 1, targetUrl: 'https://a.example.com', exp: Math.floor(Date.now() / 1000) + 60 },
      SECRET,
    );
    expect(token).toMatch(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
    const [payloadPart, sigPart] = token.split('.');
    expect(payloadPart.length).toBeGreaterThan(0);
    expect(sigPart.length).toBeGreaterThan(0);
  });

  it('签名被篡改时拒绝', () => {
    const exp = Math.floor(Date.now() / 1000) + 600;
    const token = createSoftwareOutlinkToken({ softwareId: 3, targetUrl: 'https://a.example.com', exp }, SECRET);
    const dot = token.lastIndexOf('.');
    const tamperedSig = token.slice(0, dot + 1) + (token.slice(dot + 1) === 'AAAA' ? 'BBBB' : 'AAAA');

    expect(() => verifySoftwareOutlinkToken(tamperedSig, SECRET)).toThrow();
  });

  it('payload 被篡改时拒绝（签名对不上）', () => {
    const exp = Math.floor(Date.now() / 1000) + 600;
    const token = createSoftwareOutlinkToken({ softwareId: 3, targetUrl: 'https://a.example.com', exp }, SECRET);
    const dot = token.lastIndexOf('.');
    const other = createSoftwareOutlinkToken({ softwareId: 9, targetUrl: 'https://evil.example.com', exp }, SECRET);
    const tamperedPayload = other.slice(0, dot) + token.slice(dot);

    expect(() => verifySoftwareOutlinkToken(tamperedPayload, SECRET)).toThrow();
  });

  it('密钥不匹配时拒绝', () => {
    const exp = Math.floor(Date.now() / 1000) + 600;
    const token = createSoftwareOutlinkToken({ softwareId: 3, targetUrl: 'https://a.example.com', exp }, SECRET);
    expect(() => verifySoftwareOutlinkToken(token, 'wrong-secret')).toThrow();
  });

  it('已过期的 Token 拒绝（短时效约 10 分钟口径）', () => {
    const exp = Math.floor(Date.now() / 1000) - 10;
    const token = createSoftwareOutlinkToken({ softwareId: 3, targetUrl: 'https://a.example.com', exp }, SECRET);
    expect(() => verifySoftwareOutlinkToken(token, SECRET)).toThrow(/过期/);
  });

  it('格式非法（无分隔符/空串）拒绝', () => {
    expect(() => verifySoftwareOutlinkToken('no-dot-token', SECRET)).toThrow();
    expect(() => verifySoftwareOutlinkToken('', SECRET)).toThrow();
    expect(() => verifySoftwareOutlinkToken('.sig', SECRET)).toThrow();
  });
});
