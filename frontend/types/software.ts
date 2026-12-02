/** 软件相关类型（与后端 software 模块返回结构对齐，见 docs/software-board-architecture.md） */

export interface SoftwareItem {
  id: number;
  name: string;
  alias: string | null;
  category: string;
  category_name: string;
  description: string;
  platforms: string[];
  license: string;
  price_desc: string | null;
  official_url: string;
  outlink_domain: string;
  icon_url: string | null;
  tags: string[];
  source: string;
  status: string;
  created_at: string;
  updated_at: string;
}

export interface SoftwareListResult {
  items: SoftwareItem[];
  total: number;
  page: number;
  pageSize: number;
}

export interface SoftwareListQuery {
  category?: string;
  keyword?: string;
  platform?: string;
  license?: string;
  sort?: string;
  page?: number;
  pageSize?: number;
}

/** 品类聚合行（GET /api/v1/softwares/categories） */
export interface SoftwareCategory {
  id: number;
  name: string;
  count: number;
}

/** 官网跳转凭据（GET /api/v1/softwares/:id/outlink） */
export interface SoftwareOutlink {
  url: string;
  token: string;
}

export const LICENSE_LABEL: Record<string, string> = {
  free: '免费',
  freemium: '免费增值',
  paid: '付费',
  open_source: '开源',
  subscription: '订阅制',
};

export const SOFTWARE_SORT_LABEL: Record<string, string> = {
  newest: '最新收录',
  name: '名称排序',
};
