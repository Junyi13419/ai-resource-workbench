/** 资源相关类型（与后端 resources 模块返回结构对齐） */

export interface ResourceItem {
  id: number;
  platform_id: number;
  platform_name: string;
  activity_id: number | null;
  title: string;
  activity_title: string | null;
  quota_desc: string | null;
  frequency_desc: string | null;
  region: 'domestic' | 'overseas' | null;
  claim_method: 'free' | 'points' | 'code' | 'vip' | null;
  deadline_at: string | null;
  risk_note: string | null;
  risk_level: string | null;
  status: string;
  data_status: string;
  source_url: string;
  tags: string[];
  first_seen_at: string;
  last_seen_at: string;
  created_at: string;
}

export interface ResourceListResult {
  items: ResourceItem[];
  total: number;
  page: number;
  pageSize: number;
}

export interface ResourceListQuery {
  platform?: string;
  tag?: string;
  claimMethod?: string;
  region?: string;
  status?: string;
  sort?: string;
  page?: number;
  pageSize?: number;
}

export interface TagAgg {
  tag: string;
  count: number;
}

export const CLAIM_METHOD_LABEL: Record<string, string> = {
  free: '免费',
  points: '积分',
  code: '兑换码',
  vip: '会员',
};

export const REGION_LABEL: Record<string, string> = {
  domestic: '国内',
  overseas: '海外',
};

export const SORT_LABEL: Record<string, string> = {
  newest: '最新收录',
  deadline: '截止临近',
  hot: '最近活跃',
};

/** 领取记录行（拍板 A-1：领取记录落 resource 表内嵌字段组） */
export interface ClaimRow {
  id: string;
  platform_id: string;
  platform_name: string | null;
  title: string;
  claim_method: string;
  claim_status: string;
  claim_at: string;
  deadline_at: string | null;
}

export interface ClaimListResult {
  items: ClaimRow[];
  total: number;
}

/** 收藏行 */
export interface FavoriteRow {
  resource_id: string;
  title: string;
  platform_name: string | null;
  claim_method: string;
  created_at: string;
}

/** 订阅行 */
export interface SubscriptionRow {
  id: string;
  user_id: string;
  plan: string;
  status: string;
  created_at: string;
}
