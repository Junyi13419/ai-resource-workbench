import { createHash } from 'node:crypto';

/**
 * 指纹工具（common-kernel，W2 采集框架配套）
 * - resource.fingerprint：SHA256(平台 | 归一化URL [| 截止日])，全局唯一去重；
 *   拍板 A-4：跨平台同源资源一期不合并、按平台独立入库，故平台编码入指纹。
 * - resource.source_fingerprint：采集源指纹（归一化URL + 内容哈希），独立保留，为跨平台合并预留。
 */

/** 归一化时剔除的跟踪类查询参数（避免同一资源因跟踪参数不同被误判为新资源） */
const TRACKING_PARAMS = new Set([
  'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content',
  'fbclid', 'gclid', 'spm', 'ref', 'from', 'share_token',
]);

/**
 * 归一化 URL：小写 scheme/host、去默认端口、去 fragment、剔除跟踪参数、
 * 查询参数排序、去路径末尾斜杠。非法 URL 原样返回（由上层校验兜底）。
 */
export function normalizeUrl(raw: string): string {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return raw.trim();
  }

  url.hash = '';
  url.protocol = url.protocol.toLowerCase();
  url.hostname = url.hostname.toLowerCase();
  if ((url.protocol === 'http:' && url.port === '80') || (url.protocol === 'https:' && url.port === '443')) {
    url.port = '';
  }

  const kept: string[] = [];
  for (const [key, value] of url.searchParams) {
    if (TRACKING_PARAMS.has(key.toLowerCase())) continue;
    kept.push(`${key}=${value}`);
  }
  kept.sort();
  url.search = kept.length > 0 ? `?${kept.join('&')}` : '';

  let pathname = url.pathname;
  if (pathname.length > 1 && pathname.endsWith('/')) {
    pathname = pathname.replace(/\/+$/, '');
  }
  url.pathname = pathname;

  return url.toString();
}

/** 内容哈希（可空，空串返回空） */
export function contentHash(content: string): string {
  if (!content) return '';
  return createHash('sha256').update(content).digest('hex');
}

/**
 * 采集源指纹：归一化URL + 内容哈希 → SHA256(64 位 hex)
 * 对应 resource.source_fingerprint（拍板 A-4 保留字段）。
 */
export function computeSourceFingerprint(sourceUrl: string, content = ''): string {
  return createHash('sha256')
    .update(`${normalizeUrl(sourceUrl)}\n${content ? contentHash(content) : ''}`)
    .digest('hex');
}

/**
 * 资源指纹：平台编码 | 归一化URL [| 截止日] → SHA256(64 位 hex)
 * 对应 resource.fingerprint 唯一约束，作为采集入库的去重键。
 */
export function computeResourceFingerprint(platformCode: string, sourceUrl: string, deadlineIso = ''): string {
  return createHash('sha256')
    .update(`${platformCode.toLowerCase()}|${normalizeUrl(sourceUrl)}|${deadlineIso}`)
    .digest('hex');
}
