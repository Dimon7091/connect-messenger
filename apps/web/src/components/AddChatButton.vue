<template>
  <Teleport to="#app">
    <!-- Фиксированный контейнер на весь экран, но с pointer-events: none, чтобы клики проходили сквозь фон -->
    <div class="pointer-events-none fixed right-0 bottom-25 left-0 flex justify-center">
      <!-- Центрированный блок с ограничением ширины -->
      <div class="pointer-events-auto relative mx-auto h-0 w-full max-w-5xl">
        <!-- Сама кнопка – абсолютно позиционирована внутри центрированного блока -->
        <button
          @click="goToSearch"
          class="absolute right-6 bottom-6 z-50 flex h-14 w-14 items-center justify-center
            rounded-full bg-[#50a2e9] text-white shadow-xl transition-all active:scale-90"
        >
          <div class="relative flex h-6 w-6 items-center justify-center">
            <span class="absolute block h-0.5 w-full rounded-full bg-white"></span>
            <span class="absolute block h-full w-0.5 rounded-full bg-white"></span>
          </div>
        </button>
      </div>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { useRouter } from 'vue-router';

const router = useRouter();
const goToSearch = () => router.push('/search');
</script>
