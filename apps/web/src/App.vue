<template>
  <div
    id="app"
    class="relative mx-auto h-[100dvh] max-w-5xl
      shadow-[15px_0_15px_-5px_rgba(0,0,0,0.15),-15px_0_15px_-5px_rgba(0,0,0,0.15)]"
  >
    <div id="modal-root"></div>
    <router-view />
    <GalleryModal />
  </div>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, watch } from 'vue';
import { useWebSocketStore } from '@/stores/webSocketStore';
import { useUserStore } from '@/stores/userStore';
import { useSettingsStore } from '@/stores/settings';
import GalleryModal from '@/components/GalleryModal.vue';

const wsStore = useWebSocketStore();
const userStore = useUserStore();

// Реагируем и на первоначальную загрузку (immediate: true), и на вход/выход без перезагрузки страницы
watch(
  () => [userStore.isAuthenticated, userStore.token] as const,
  ([isAuth, token]) => {
    if (isAuth && token) {
      wsStore.init();
    } else {
      wsStore.disconnect();
    }
  },
  { immediate: true }
);

onMounted(() => {
  useSettingsStore();
});

onUnmounted(() => {
  wsStore.disconnect();
});
</script>
