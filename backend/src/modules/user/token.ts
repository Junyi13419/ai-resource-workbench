import crypto from 'node:crypto';

/**
 * 访问令牌（W4 用户转化）
 * 与导流 Token 同风格：base64url 载荷 + base64url HMAC-SHA256 签名，
 * timingSafeEqual 防时序攻击。payload: { userId, username, exp }。
 * 一期不引入 JWT 库（拍板 B-3 轻量原则），密钥复用 REDIRECT_SECRET 同源环境变量。
 */
export interface AuthTokenPayload {
  userId: number;
  username: string;
  exp: number;
}

function base64urlEncode(input: Buffer | string): string {
  return Buffer.from(input).toString('base64url');
}

function sign(data: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(data).digest('base64url');
}

export function createAuthToken(payload: AuthTokenPayload, secret: string): string {
  const body = base64urlEncode(JSON.stringify(payload));
  return `${body}.${sign(body, secret)}`;
}

export function verifyAuthToken(token: string, secret: string): AuthTokenPayload {
  const dot = token.lastIndexOf('.');
  if (dot <= 0 || dot === token.length - 1) {
    throw new Error('令牌格式非法');
  }
  const body = token.slice(0, dot);
  const signature = token.slice(dot + 1);
  const expected = sign(body, secret);

  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    throw new Error('令牌签名校验失败');
  }

  let payload: AuthTokenPayload;
  try {
    payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as AuthTokenPayload;
  } catch {
    throw new Error('令牌载荷解析失败');
  }
  if (typeof payload.userId !== 'number' || typeof payload.username !== 'string' || typeof payload.exp !== 'number') {
    throw new Error('令牌载荷字段缺失');
  }
  if (payload.exp < Math.floor(Date.now() / 1000)) {
    throw new Error('令牌已过期');
  }
  return payload;
}

/**
 * 密码哈希（Node 内置 scrypt，无需第三方依赖）
 * 存储格式：scrypt$N$salt$hash
 */
const SCRYPT_N = 16384;
const SCRYPT_KEYLEN = 32;

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, SCRYPT_KEYLEN, { N: SCRYPT_N });
  return `scrypt$${SCRYPT_N}$${salt.toString('hex')}$${hash.toString('hex')}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split('$');
  if (parts.length !== 4 || parts[0] !== 'scrypt') return false;
  const n = Number(parts[1]);
  const salt = Buffer.from(parts[2], 'hex');
  const expected = Buffer.from(parts[3], 'hex');
  const actual = crypto.scryptSync(password, salt, expected.length, { N: n });
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}
