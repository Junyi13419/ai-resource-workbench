// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2025-01-01',
  ssr: true,
  app: {
    head: {
      title: '全网AI资源聚合平台社区•神☯机SHENJI',
      htmlAttrs: { lang: 'zh-CN' },
    },
  },
  // 开发代理：/api → 后端 3000（W4 联调主链路）；用 127.0.0.1 避免 localhost 解析到 IPv6 导致代理失败
  devServer: {
    proxy: {
      '/api': 'http://127.0.0.1:3000',
    },
  },
});
