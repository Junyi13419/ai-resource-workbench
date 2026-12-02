import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * 软件外链跳转 Token（软件大全）
 * 结构：base64url(payload).base64url(HMAC-SHA256(payload, secret))
 * payload：{ s: 软件 id, u: 目标跳转地址, exp: 过期时间戳(秒) }
 * 与 redirect 导流 Token 同构：验签用 timingSafeEqual 防时序攻击，
 * 短时效（约 10 分钟，配置 software.outlinkTokenTtlMinutes），任何篡改/过期直接拒绝。
 */

export interface SoftwareOutlinkTokenPayload {
  /** 目标软件 id（跳转时核对路径 :id 与库中记录） */
  softwareId: number;
  /** 目标跳转地址（签发时校验与软件 outlink_domain 一致） */
  targetUrl: string;
  /** 过期时间（Unix 秒） */
  exp: number;
}

const b64url = (buf: Buffer | string): string =>
  Buffer.from(buf).toString('base64url');

const unb64url = (s: string): string => Buffer.from(s, 'base64url').toString('utf8');

function sign(payloadB64: string, secret: string): string {
  return createHmac('sha256', secret).update(payloadB64).digest('base64url');
}

/** 签发软件外链跳转 Token */
export function createSoftwareOutlinkToken(
  payload: SoftwareOutlinkTokenPayload,
  secret: string,
): string {
  const payloadB64 = b64url(JSON.stringify(payload));
  return `${payloadB64}.${sign(payloadB64, secret)}`;
}

/** 校验软件外链跳转 Token：签名不符抛错、过期抛错，通过则返回 payload */
export function verifySoftwareOutlinkToken(token: string, secret: string): SoftwareOutlinkTokenPayload {
  const dot = token.lastIndexOf('.');
  if (dot <= 0) {
    throw new Error('Token 格式非法');
  }
  const payloadB64 = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  const expected = sign(payloadB64, secret);

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  // 长度不一致直接拒绝（timingSafeEqual 要求等长）
  if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
    throw new Error('Token 签名校验失败');
  }

  let payload: SoftwareOutlinkTokenPayload;
  try {
    payload = JSON.parse(unb64url(payloadB64));
  } catch {
    throw new Error('Token 载荷解析失败');
  }
  if (!payload || typeof payload.softwareId !== 'number' || typeof payload.targetUrl !== 'string') {
    throw new Error('Token 载荷字段缺失');
  }
  if (typeof payload.exp !== 'number' || payload.exp <= Math.floor(Date.now() / 1000)) {
    throw new Error('Token 已过期');
  }
  return payload;
}
