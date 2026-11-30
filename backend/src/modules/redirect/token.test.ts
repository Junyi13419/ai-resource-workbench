import { describe, expect, it } from 'vitest';
import { createRedirectToken, verifyRedirectToken } from './token.js';

const SECRET = 'test-secret-for-redirect-token';

describe('redirect/token 导流 Token 签发与校验', () => {
  it('签发后可正确验签通过', () => {
    const exp = Math.floor(Date.now() / 1000) + 86400;
    const token = createRedirectToken({ platformId: 3, targetUrl: 'https://platform.example.com/a', exp }, SECRET);

    const payload = verifyRedirectToken(token, SECRET);
    expect(payload.platformId).toBe(3);
    expect(payload.targetUrl).toBe('https://platform.example.com/a');
    expect(payload.exp).toBe(exp);
  });

  it('Token 结构为 base64url(payload).base64url(签名)', () => {
    const token = createRedirectToken(
      { platformId: 1, targetUrl: 'https://a.example.com', exp: Math.floor(Date.now() / 1000) + 60 },
      SECRET,
    );
    expect(token).toMatch(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
    const [payloadPart, sigPart] = token.split('.');
    expect(payloadPart.length).toBeGreaterThan(0);
    expect(sigPart.length).toBeGreaterThan(0);
  });

  it('签名被篡改时拒绝', () => {
    const exp = Math.floor(Date.now() / 1000) + 86400;
    const token = createRedirectToken({ platformId: 3, targetUrl: 'https://platform.example.com/a', exp }, SECRET);
    const dot = token.lastIndexOf('.');
    const tamperedSig = token.slice(0, dot + 1) + (token.slice(dot + 1) === 'AAAA' ? 'BBBB' : 'AAAA');

    expect(() => verifyRedirectToken(tamperedSig, SECRET)).toThrow();
  });

  it('payload 被篡改时拒绝（签名对不上）', () => {
    const exp = Math.floor(Date.now() / 1000) + 86400;
    const token = createRedirectToken({ platformId: 3, targetUrl: 'https://platform.example.com/a', exp }, SECRET);
    const dot = token.lastIndexOf('.');
    const other = createRedirectToken({ platformId: 9, targetUrl: 'https://evil.example.com', exp }, SECRET);
    const tamperedPayload = other.slice(0, dot) + token.slice(dot);

    expect(() => verifyRedirectToken(tamperedPayload, SECRET)).toThrow();
  });

  it('密钥不匹配时拒绝', () => {
    const exp = Math.floor(Date.now() / 1000) + 86400;
    const token = createRedirectToken({ platformId: 3, targetUrl: 'https://platform.example.com/a', exp }, SECRET);
    expect(() => verifyRedirectToken(token, 'wrong-secret')).toThrow();
  });

  it('已过期的 Token 拒绝', () => {
    const exp = Math.floor(Date.now() / 1000) - 10;
    const token = createRedirectToken({ platformId: 3, targetUrl: 'https://platform.example.com/a', exp }, SECRET);
    expect(() => verifyRedirectToken(token, SECRET)).toThrow(/过期/);
  });

  it('格式非法（无分隔符/空串）拒绝', () => {
    expect(() => verifyRedirectToken('no-dot-token', SECRET)).toThrow();
    expect(() => verifyRedirectToken('', SECRET)).toThrow();
    expect(() => verifyRedirectToken('.sig', SECRET)).toThrow();
  });
});
