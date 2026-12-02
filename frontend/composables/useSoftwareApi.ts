/**
 * 软件大全 API 封装
 * 对齐后端 software 模块（/api/v1/softwares 系列，见 docs/software-board-architecture.md）。
 * 软件大全为公开板块，读接口无需登录、不注入 token。
 */
import { apiGet, toApiError } from './useApi';
import type {
  SoftwareCategory,
  SoftwareListQuery,
  SoftwareListResult,
  SoftwareItem,
  SoftwareOutlink,
} from '~/types/software';

export function useSoftwareApi() {
  /** 软件列表（品类筛选 + 关键词搜索 + 排序 + 分页） */
  async function listSoftwares(query: SoftwareListQuery): Promise<SoftwareListResult> {
    return apiGet<SoftwareListResult>('/api/v1/softwares', query);
  }

  /** 关键词搜索（独立搜索入口，q 必填） */
  async function searchSoftwares(q: string, limit = 20): Promise<{ items: SoftwareItem[]; keyword: string }> {
    return apiGet<{ items: SoftwareItem[]; keyword: string }>('/api/v1/softwares/search', { q, limit });
  }

  /** 品类聚合（筛选栏 Tab 数据源） */
  async function listCategories(limit = 50): Promise<{ categories: SoftwareCategory[] }> {
    return apiGet<{ categories: SoftwareCategory[] }>('/api/v1/softwares/categories', { limit });
  }

  /** 软件详情（非 published 后端按 404 语义） */
  async function getSoftware(id: number | string): Promise<{ software: SoftwareItem }> {
    return apiGet<{ software: SoftwareItem }>(`/api/v1/softwares/${id}`);
  }

  /** 申请官网跳转凭据：后端白名单校验后签发短时效 token + 目标 URL，前端须经跳转端点中转，不裸链 */
  async function getOutlink(id: number | string): Promise<SoftwareOutlink> {
    return apiGet<SoftwareOutlink>(`/api/v1/softwares/${id}/outlink`);
  }

  return {
    listSoftwares,
    searchSoftwares,
    listCategories,
    getSoftware,
    getOutlink,
    toApiError,
  };
}
