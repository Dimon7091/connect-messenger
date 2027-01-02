<template>
  <div class="debug-panel flex gap-4 bg-gray-800 p-2 text-xs text-white">
    <div>🔌 WebSocket: {{ wsStore.isConnected ? '✅' : '❌' }}</div>
    <div>📡 Подписка: {{ isSubscribed ? '✅' : '❌' }}</div>
    <div>💬 Сообщений: {{ messagesCount }}</div>
  </div>
</template>

<script setup lang="ts">
import { useWebSocketStore } from '@/stores/webSocketStore';

defineProps<{
  isSubscribed: boolean;
  messagesCount: number;
}>();

const wsStore = useWebSocketStore();
</script>
