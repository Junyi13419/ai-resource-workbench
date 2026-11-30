<template>
  <section class="auth">
    <div class="auth-card">
      <h2>{{ isLogin ? '登录' : '注册' }}</h2>
      <p class="sub">{{ isLogin ? '登录后导流额度按账号维度统计（拍板 A-5）' : '注册账号，导流额度按账号维度统计' }}</p>

      <form class="form" @submit.prevent="onSubmit">
        <label class="field">
          <span class="label">用户名</span>
          <input v-model="username" class="input" placeholder="3-32 个字符" autocomplete="username" />
        </label>
        <label class="field">
          <span class="label">密码</span>
          <input
            v-model="password"
            type="password"
            class="input"
            placeholder="至少 6 位"
            :autocomplete="isLogin ? 'current-password' : 'new-password'"
          />
        </label>
        <label v-if="!isLogin" class="field">
          <span class="label">邮箱（选填）</span>
          <input v-model="email" class="input" type="email" placeholder="name@example.com" />
        </label>

        <p v-if="errorMsg" class="error">{{ errorMsg }}</p>
        <button type="submit" class="btn btn-primary btn-block" :disabled="submitting">
          {{ submitting ? '提交中…' : isLogin ? '登录' : '注册' }}
        </button>
      </form>

      <p class="switch">
        {{ isLogin ? '还没有账号？' : '已有账号？' }}
        <a href="#" @click.prevent="toggle">{{ isLogin ? '去注册' : '去登录' }}</a>
      </p>
    </div>
  </section>
</template>

<script setup lang="ts">
import { toApiError } from '~/composables/useApi';

const route = useRoute();
const router = useRouter();
const { login, register } = useAuth();

// 仅允许 login / register，其余 action 重定向回登录
const action = computed(() => route.params.action as string);
if (action.value !== 'login' && action.value !== 'register') {
  router.replace('/auth/login');
}

const isLogin = computed(() => action.value === 'login');
const username = ref('');
const password = ref('');
const email = ref('');
const errorMsg = ref('');
const submitting = ref(false);

function toggle() {
  router.push(isLogin.value ? '/auth/register' : '/auth/login');
}

async function onSubmit() {
  errorMsg.value = '';
  submitting.value = true;
  try {
    if (isLogin.value) {
      await login(username.value, password.value);
    } else {
      await register(username.value, password.value);
    }
    router.push('/user');
  } catch (err) {
    errorMsg.value = toApiError(err).message;
  } finally {
    submitting.value = false;
  }
}
</script>

<style scoped>
.auth {
  display: flex;
  justify-content: center;
  padding-top: 40px;
}
.auth-card {
  width: 100%;
  max-width: 380px;
  background: #fff;
  border: 1px solid #e8eaed;
  border-radius: 14px;
  padding: 28px;
}
.auth-card h2 {
  margin: 0 0 6px;
}
.sub {
  margin: 0 0 20px;
  color: #8a94a0;
  font-size: 12px;
}
.form {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.label {
  font-size: 13px;
  color: #5a6472;
}
.input {
  border: 1px solid #d5dbe2;
  border-radius: 8px;
  padding: 9px 12px;
  font-size: 14px;
  outline: none;
}
.input:focus {
  border-color: #1f4e79;
}
.error {
  margin: 0;
  color: #c62828;
  font-size: 13px;
}
.btn {
  border: none;
  border-radius: 8px;
  cursor: pointer;
}
.btn-primary {
  background: #f0b429;
  color: #16283c;
  font-weight: 600;
}
.btn-block {
  width: 100%;
  padding: 11px;
  font-size: 14px;
}
.btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}
.switch {
  margin: 18px 0 0;
  text-align: center;
  font-size: 13px;
  color: #5a6472;
}
.switch a {
  color: #1f4e79;
  text-decoration: none;
}
</style>
