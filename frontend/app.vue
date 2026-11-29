<template>
  <div class="layout">
    <header class="header">
      <h1>AI 资源聚合工作台</h1>
    </header>
    <main class="main">
      <NuxtPage />
    </main>
  </div>
</template>

<style scoped>
.layout {
  min-height: 100vh;
  margin: 0;
}
.header {
  padding: 16px 24px;
  background: #1f4e79;
  color: #fff;
}
.header h1 {
  margin: 0;
  font-size: 18px;
}
.main {
  padding: 24px;
}
</style>
