<template>
  <form @submit.prevent="handleLogin" class="space-y-5" novalidate>
    <!-- Поле "Имя пользователя" -->
    <div class="space-y-1">
      <label for="username" class="text-ls block font-medium text-gray-700 dark:text-gray-300">
        Имя пользователя
      </label>
      <div class="relative">
        <input
          id="username"
          v-model="form.userName"
          type="text"
          placeholder="ivan123"
          class="peer w-full rounded-md border px-3 py-2 transition-colors focus:ring-2
            focus:ring-blue-500 focus:outline-none dark:bg-gray-700 dark:text-white"
          :class="[
            errors.userName
              ? 'border-red-500 focus:ring-red-500'
              : 'border-gray-300 focus:border-blue-500 dark:border-gray-600',
          ]"
        />
      </div>
      <span v-if="errors.userName" class="block text-sm text-red-500">{{ errors.userName }}</span>
    </div>

    <!-- Поле "Пароль" -->
    <div class="space-y-1">
      <label for="password" class="text-ls block font-medium text-gray-700 dark:text-gray-300">
        Пароль
      </label>
      <div class="relative">
        <input
          id="password"
          v-model="form.password"
          type="password"
          placeholder="******"
          class="peer w-full rounded-md border px-3 py-2 transition-colors focus:ring-2
            focus:ring-blue-500 focus:outline-none dark:bg-gray-700 dark:text-white"
          :class="[
            errors.password
              ? 'border-red-500 focus:ring-red-500'
              : 'border-gray-300 focus:border-blue-500 dark:border-gray-600',
          ]"
        />
      </div>
      <span v-if="errors.password" class="block text-sm text-red-500">{{ errors.password }}</span>
    </div>

    <button
      type="submit"
      :disabled="isLoading"
      class="w-full rounded-md bg-blue-600 py-2 text-lg font-medium text-white transition-colors
        hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-blue-400"
    >
      {{ isLoading ? 'Вход...' : 'Войти' }}
    </button>

    <!-- Плавное появление ошибки (только Tailwind) -->
    <Transition
      enter-active-class="transition-all duration-400 ease-out"
      enter-from-class="opacity-0 -translate-y-2"
      enter-to-class="opacity-100 translate-y-0"
      leave-active-class="transition-all duration-300 ease-in"
      leave-from-class="opacity-100 translate-y-0"
      leave-to-class="opacity-0 -translate-y-2"
      mode="out-in"
    >
      <div
        v-if="submitError"
        class="rounded-md border border-red-200 bg-red-50 p-3 text-center text-sm text-red-600
          dark:border-red-800 dark:bg-red-900/20 dark:text-red-400"
      >
        {{ submitError }}
      </div>
    </Transition>
  </form>
</template>

<script setup lang="ts">
import { reactive, ref, onMounted } from 'vue';
import { useRouter, useRoute } from 'vue-router';
import { useUserStore } from '@/stores/userStore';
import type { AuthRequestDto } from '@messenger/shared-schema';

const router = useRouter();
const route = useRoute();
const userStore = useUserStore();

const form = reactive({ userName: '', password: '' });
const errors = reactive({ userName: '', password: '' });
const isLoading = ref(false);
const submitError = ref('');

onMounted(() => {
  const errorParam = route.query.error;
  if (errorParam && typeof errorParam === 'string') {
    submitError.value = decodeURIComponent(errorParam);
    router.replace({ query: {} });
  }
});

const validate = () => {
  let isValid = true;
  errors.userName = '';
  errors.password = '';

  if (!form.userName) {
    errors.userName = 'Имя пользователя обязательно';
    isValid = false;
  } else if (form.userName.length < 3) {
    errors.userName = 'Имя пользователя должно быть не менее 3 символов';
    isValid = false;
  }

  if (!form.password) {
    errors.password = 'Пароль обязателен';
    isValid = false;
  } else if (form.password.length < 4) {
    errors.password = 'Пароль должен быть не менее 4 символов';
    isValid = false;
  }

  return isValid;
};

const handleLogin = async () => {
  submitError.value = '';
  if (!validate()) return;

  isLoading.value = true;
  try {
    const loginData: AuthRequestDto = {
      userName: form.userName,
      password: form.password,
    };
    await userStore.login(loginData);
    router.push('/');
  } catch (error: any) {
    submitError.value = error.message || 'Ошибка входа';
  } finally {
    isLoading.value = false;
  }
};
</script>
