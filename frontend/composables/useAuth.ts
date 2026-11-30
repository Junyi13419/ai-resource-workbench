/**
 * 认证状态管理（前端）
 * 令牌为 HMAC-SHA256 签名的访问令牌（payload: { userId, username, exp }），
 * 存 localStorage，由后端 /api/v1/auth/* 签发与校验。
 */
import { apiGet, apiPost, toApiError } from './useApi';

export interface AuthUser {
  userId: number;
  username: string;
}

const TOKEN_KEY = 'arw_token';

export function useAuth() {
  const token = useState<string | null>('arw_token', () => null);
  const user = useState<AuthUser | null>('arw_user', () => null);
  const isLoggedIn = computed(() => !!token.value);

  function setSession(t: string | null, u: AuthUser | null) {
    token.value = t;
    user.value = u;
    if (import.meta.client) {
      if (t) localStorage.setItem(TOKEN_KEY, t);
      else localStorage.removeItem(TOKEN_KEY);
    }
  }

  /** 页面加载时恢复本地会话 */
  async function restore() {
    if (import.meta.client) {
      const t = localStorage.getItem(TOKEN_KEY);
      if (!t) return;
      try {
        const data = await apiGet<{ user: AuthUser }>('/api/v1/auth/me', undefined, { token: t });
        setSession(t, data.user);
      } catch {
        setSession(null, null);
      }
    }
  }

  async function login(username: string, password: string) {
    const data = await apiPost<{ token: string; user: AuthUser }>('/api/v1/auth/login', { username, password });
    setSession(data.token, data.user);
    return data.user;
  }

  async function register(username: string, password: string) {
    const data = await apiPost<{ token: string; user: AuthUser }>('/api/v1/auth/register', { username, password });
    setSession(data.token, data.user);
    return data.user;
  }

  async function logout() {
    setSession(null, null);
  }

  return { token, user, isLoggedIn, restore, login, register, logout };
}
