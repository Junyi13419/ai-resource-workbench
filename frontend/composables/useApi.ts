/**
 * API 请求封装（前端统一出口）
 * 开发态经 nuxt devServer 代理 /api → 后端 :3000；
 * 生产态由 Nginx 反向代理同路径。
 * 可选 token：登录后注入 Authorization 头。
 */
export interface ApiError {
  status: number;
  message: string;
}

export async function apiGet<T>(url: string, query?: Record<string, string | number | undefined>, opts?: { token?: string }): Promise<T> {
  const qs = query
    ? '?' +
      new URLSearchParams(
        Object.fromEntries(Object.entries(query).filter(([, v]) => v !== undefined && v !== '')),
      ).toString()
    : '';
  return $fetch<T>(url + qs, { ignoreResponseError: true, headers: authHeaders(opts?.token) });
}

export async function apiPost<T>(url: string, body: Record<string, unknown>, opts?: { token?: string }): Promise<T> {
  return $fetch<T>(url, {
    method: 'POST',
    body,
    ignoreResponseError: true,
    headers: authHeaders(opts?.token),
  });
}

export async function apiDelete<T>(url: string, opts?: { token?: string }): Promise<T> {
  return $fetch<T>(url, { method: 'DELETE', ignoreResponseError: true, headers: authHeaders(opts?.token) });
}

function authHeaders(token?: string): Record<string, string> {
  return token ? { Authorization: `Bearer ${token}` } : {};
}

/** 将后端错误响应统一转成可读消息 */
export function toApiError(err: unknown): ApiError {
  const e = err as { status?: number; data?: { error?: string }; message?: string };
  const status = e?.status ?? 500;
  const message = e?.data?.error ?? e?.message ?? '请求失败';
  return { status, message };
}
