<template>
  <div class="layout">
    <header class="header">
      <div class="header-inner">
        <NuxtLink to="/" class="brand">
          <span class="brand-mark">神</span>
          <span class="brand-text">全网AI资源聚合平台社区•神☯机SHENJI</span>
        </NuxtLink>
        <nav class="nav">
          <NuxtLink to="/" class="nav-link">首页</NuxtLink>
          <NuxtLink to="/resources" class="nav-link">资源库</NuxtLink>
          <NuxtLink to="/softwares" class="nav-link">软件大全</NuxtLink>
          <NuxtLink to="/agent" class="nav-link">智能体</NuxtLink>
          <NuxtLink to="/user" class="nav-link">用户中心</NuxtLink>
        </nav>
        <div class="header-right">
          <template v-if="isLoggedIn">
            <span class="user-chip">{{ user?.username }}</span>
            <button class="btn btn-ghost" @click="onLogout">退出</button>
          </template>
          <template v-else>
            <button class="btn btn-ghost" @click="goLogin">登录</button>
            <button class="btn btn-primary" @click="goRegister">注册</button>
          </template>
        </div>
      </div>
    </header>
    <main class="main">
      <NuxtPage />
    </main>
    <footer class="footer">
      <span>全网AI资源聚合平台社区•神☯机SHENJI · MVP</span>
    </footer>
  </div>
</template>

<script setup lang="ts">
const { user, isLoggedIn, logout, restore } = useAuth();

// 应用启动时恢复本地会话（localStorage 中的令牌 → /auth/me 校验）
onMounted(() => {
  restore();
});

function onLogout() {
  logout().then(() => navigateTo('/'));
}
function goLogin() {
  navigateTo('/auth/login');
}
function goRegister() {
  navigateTo('/auth/register');
}
</script>

<style scoped>
.layout {
  min-height: 100vh;
  margin: 0;
  display: flex;
  flex-direction: column;
}
.header {
  background: #16283c;
  color: #fff;
  position: sticky;
  top: 0;
  z-index: 10;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.18);
}
.header-inner {
  max-width: 1080px;
  margin: 0 auto;
  padding: 0 20px;
  height: 56px;
  display: flex;
  align-items: center;
  gap: 24px;
}
.brand {
  display: flex;
  align-items: center;
  gap: 8px;
  color: #fff;
  text-decoration: none;
  font-weight: 600;
  white-space: nowrap;
}
.brand-mark {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: 8px;
  background: linear-gradient(135deg, #f0b429, #e07b39);
  color: #16283c;
  font-size: 12px;
  font-weight: 800;
}
.nav {
  display: flex;
  gap: 4px;
  flex: 1;
}
.nav-link {
  color: #c8d3de;
  text-decoration: none;
  padding: 6px 12px;
  border-radius: 8px;
  font-size: 14px;
}
.nav-link:hover {
  background: rgba(255, 255, 255, 0.08);
  color: #fff;
}
.nav-link.router-link-active {
  background: rgba(240, 180, 41, 0.16);
  color: #f0b429;
}
.header-right {
  display: flex;
  align-items: center;
  gap: 8px;
}
.user-chip {
  font-size: 13px;
  color: #c8d3de;
  max-width: 120px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.main {
  flex: 1;
  width: 100%;
  max-width: 1080px;
  margin: 0 auto;
  padding: 24px 20px 48px;
}
.footer {
  text-align: center;
  padding: 16px;
  color: #8a94a0;
  font-size: 12px;
  border-top: 1px solid #e8eaed;
}
.btn {
  border: none;
  border-radius: 8px;
  padding: 7px 14px;
  font-size: 13px;
  cursor: pointer;
  transition: opacity 0.15s;
}
.btn:hover {
  opacity: 0.85;
}
.btn-ghost {
  background: transparent;
  color: #c8d3de;
  border: 1px solid rgba(255, 255, 255, 0.25);
}
.btn-primary {
  background: #f0b429;
  color: #16283c;
  font-weight: 600;
}
@media (max-width: 640px) {
  .header-inner {
    gap: 12px;
  }
  .brand-text {
    display: none;
  }
  .nav-link {
    padding: 6px 8px;
    font-size: 13px;
  }
}
</style>
