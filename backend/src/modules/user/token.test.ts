import { describe, expect, it } from 'vitest';
import { createAuthToken, verifyAuthToken, hashPassword, verifyPassword } from './token.js';

const SECRET = 'user-token-secret';

describe('用户令牌（W4 用户转化）', () => {
  it('签发后可正常验签', () => {
    const exp = Math.floor(Date.now() / 1000) + 3600;
    const token = createAuthToken({ userId: 1, username: 'alice', exp }, SECRET);
    const payload = verifyAuthToken(token, SECRET);
    expect(payload.userId).toBe(1);
    expect(payload.username).toBe('alice');
  });

  it('Token 结构为 base64url 载荷.签名', () => {
    const token = createAuthToken({ userId: 2, username: 'bob', exp: Math.floor(Date.now() / 1000) + 60 }, SECRET);
    expect(token).toMatch(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
  });

  it('签名被篡改时拒绝', () => {
    const token = createAuthToken({ userId: 3, username: 'carol', exp: Math.floor(Date.now() / 1000) + 60 }, SECRET);
    const tampered = token.slice(0, -2) + (token.endsWith('AA') ? 'BB' : 'AA');
    expect(() => verifyAuthToken(tampered, SECRET)).toThrow();
  });

  it('密钥不匹配时拒绝', () => {
    const token = createAuthToken({ userId: 4, username: 'dave', exp: Math.floor(Date.now() / 1000) + 60 }, SECRET);
    expect(() => verifyAuthToken(token, 'other-secret')).toThrow();
  });

  it('过期令牌拒绝', () => {
    const token = createAuthToken({ userId: 5, username: 'eve', exp: Math.floor(Date.now() / 1000) - 1 }, SECRET);
    expect(() => verifyAuthToken(token, SECRET)).toThrow(/过期/);
  });

  it('格式非法时拒绝', () => {
    expect(() => verifyAuthToken('not-a-token', SECRET)).toThrow();
    expect(() => verifyAuthToken('noseparator', SECRET)).toThrow();
  });
});

describe('密码哈希（scrypt）', () => {
  it('哈希后可验证正确密码', () => {
    const hash = hashPassword('secret123');
    expect(hash.startsWith('scrypt$')).toBe(true);
    expect(verifyPassword('secret123', hash)).toBe(true);
  });

  it('错误密码验证失败', () => {
    const hash = hashPassword('secret123');
    expect(verifyPassword('wrongpass', hash)).toBe(false);
  });

  it('相同密码两次哈希结果不同（随机盐）', () => {
    expect(hashPassword('secret123')).not.toBe(hashPassword('secret123'));
  });
});
