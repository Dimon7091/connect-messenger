<template>
  <div class="flex min-h-screen items-center justify-center bg-gray-100">
    <div class="text-center">
      <div class="text-9xl font-bold text-red-500">403</div>
      <h1 class="mt-4 text-3xl font-bold text-gray-800">Доступ запрещен</h1>
      <p class="mt-2 text-gray-600">У вас недостаточно прав для просмотра этой страницы</p>
      <button
        @click="logout"
        class="mt-6 rounded-lg bg-blue-600 px-6 py-2 text-white hover:bg-blue-700"
      >
        Выйти из системы
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useRouter } from 'vue-router';

const router = useRouter();

const logout = () => {
  localStorage.removeItem('token');
  router.push('/login');
};
</script>
