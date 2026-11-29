// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2025-01-01',
  ssr: true,
  app: {
    head: {
      title: 'AI 资源聚合工作台',
      htmlAttrs: { lang: 'zh-CN' },
    },
  },
  // 开发代理：/api → 后端 3000（W4 联调主链路）
  devServer: {
    proxy: {
      '/api': 'http://localhost:3000',
    },
  },
});
