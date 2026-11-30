/**
 * 转化操作封装（W5：领取 / 收藏 / 订阅）
 * 所有操作需登录（后端 401 时统一跳登录页），token 由 useAuth 注入。
 */
import { apiDelete, apiGet, apiPost, toApiError } from './useApi';
import type {
  ClaimListResult,
  FavoriteRow,
  SubscriptionRow,
} from '~/types/resource';

export interface ClaimResult {
  ok: boolean;
  alreadyClaimed: boolean;
  resourceId: number;
}

export function useConversion() {
  const { token, isLoggedIn } = useAuth();

  /** 需要登录时返回提示，否则返回 null（调用方据此跳转登录） */
  function requireAuth(): string | null {
    if (!isLoggedIn.value || !token.value) {
      return '请先登录后操作';
    }
    return null;
  }

  /** 一键领取（幂等） */
  async function claim(resourceId: number): Promise<ClaimResult> {
    return apiPost<ClaimResult>(`/api/v1/resources/${resourceId}/claim`, {}, { token: token.value ?? undefined });
  }

  /** 我的领取记录 */
  async function listClaims(page = 1, pageSize = 20): Promise<ClaimListResult> {
    return apiGet<ClaimListResult>('/api/v1/claims', { page, pageSize }, { token: token.value ?? undefined });
  }

  /** 收藏 */
  async function addFavorite(resourceId: number): Promise<{ ok: boolean; favorited: boolean; added: boolean }> {
    return apiPost(`/api/v1/resources/${resourceId}/favorite`, {}, { token: token.value ?? undefined });
  }

  /** 取消收藏 */
  async function removeFavorite(resourceId: number): Promise<{ ok: boolean; favorited: boolean; removed: boolean }> {
    return apiDelete(`/api/v1/resources/${resourceId}/favorite`, { token: token.value ?? undefined });
  }

  /** 我的收藏 */
  async function listFavorites(): Promise<{ items: FavoriteRow[] }> {
    return apiGet('/api/v1/favorites', undefined, { token: token.value ?? undefined });
  }

  /** 创建订阅（幂等） */
  async function addSubscription(target: string): Promise<{ ok: boolean; duplicated: boolean; subscription: SubscriptionRow | null }> {
    return apiPost('/api/v1/subscriptions', { target }, { token: token.value ?? undefined });
  }

  /** 我的订阅 */
  async function listSubscriptions(): Promise<{ items: SubscriptionRow[] }> {
    return apiGet('/api/v1/subscriptions', undefined, { token: token.value ?? undefined });
  }

  /** 取消订阅 */
  async function removeSubscription(id: string): Promise<{ ok: boolean; removed: boolean }> {
    return apiDelete(`/api/v1/subscriptions/${id}`, { token: token.value ?? undefined });
  }

  return {
    requireAuth,
    claim,
    listClaims,
    addFavorite,
    removeFavorite,
    listFavorites,
    addSubscription,
    listSubscriptions,
    removeSubscription,
    toApiError,
  };
}
