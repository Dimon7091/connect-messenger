<template>
  <section class="flex flex-col rounded-xl border border-[#8295ff]/35 p-3 shadow-lg">
    <div class="flex items-center gap-2">
      <!-- Иконка онлайн -->
      <svg
        class="h-6 w-6 shrink-0 text-green-500"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <circle cx="9" cy="7" r="2" fill="currentColor" />
      </svg>
      <h3 class="text-lg font-semibold text-gray-800">Пользователей онлайн</h3>
    </div>

    <div class="mt-2 flex justify-center">
      <!-- Скелетон при загрузке -->
      <div v-if="statisticsStore.isLoading" class="h-8 w-16 animate-pulse rounded-md bg-gray-200" />
      <span v-else-if="statisticsStore.error" class="pt-2 text-center text-sm text-red-500">
        Ошибка: {{ statisticsStore.error }}
      </span>
      <span v-else class="text-2xl font-bold text-green-500 tabular-nums">
        {{ statisticsStore.onlineUsers }}
      </span>
    </div>
  </section>
</template>

<script setup lang="ts">
import { onMounted } from 'vue';
import { useStatisticsStore } from '@/stores/usersStatisticStore';

const statisticsStore = useStatisticsStore();

// Загружаем статистику при загрузке приложения
onMounted(() => {
  // Проверяем, есть ли токен (пользователь авторизован)
  const token = localStorage.getItem('token');
  if (token) {
    statisticsStore.init();
  }
});
</script>
