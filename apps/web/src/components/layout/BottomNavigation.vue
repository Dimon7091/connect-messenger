<template>
  <div
    class="bg-linear-to-r from-indigo-600 to-cyan-600 px-3 py-2.5 dark:bg-linear-to-r
      dark:from-gray-800 dark:to-gray-900"
  >
    <div class="gap- flex items-center justify-between">
      <!-- Чаты с бейджем -->
      <button
        @click="goToChats"
        class="group relative flex flex-1 cursor-pointer flex-col items-center gap-1.5 rounded-xl
          px-2 py-2 font-semibold text-white transition-all duration-200"
        :class="[
          isActive('/chats') ? 'bg-white/25 shadow-lg backdrop-blur-sm' : 'hover:bg-white/10',
        ]"
      >
        <div class="relative">
          <svg class="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-width="2"
              d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z"
            />
          </svg>
          <span
            v-if="chatStore.unreadChatsCount > 0"
            class="absolute -top-2 -right-2.5 flex h-5 min-w-5 items-center justify-center
              rounded-full bg-red-500 text-sm font-bold text-white"
          >
            {{ chatStore.unreadChatsCount }}
          </span>
        </div>
        <span class="text-sm">Чаты</span>
      </button>

      <button
        @click="goToSettings"
        class="group flex flex-1 cursor-pointer flex-col items-center gap-1.5 rounded-xl px-2 py-2
          font-semibold text-white transition-all duration-200"
        :class="[
          isActive('/settings') ? 'bg-white/20 shadow-lg backdrop-blur-sm' : 'hover:bg-white/10',
        ]"
      >
        <svg
          class="h-6 w-6 transition-transform duration-200 group-hover:rotate-90"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-width="2"
            d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"
          />
          <path
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-width="2"
            d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
          />
        </svg>
        <span class="text-sm">Настройки</span>
      </button>

      <button
        @click="goToProfile"
        class="group flex flex-1 cursor-pointer flex-col items-center gap-1.5 rounded-xl px-2 py-2
          font-semibold text-white transition-all duration-200"
        :class="[
          isActive('/profile') ? 'bg-white/20 shadow-lg backdrop-blur-sm' : 'hover:bg-white/10',
        ]"
      >
        <svg
          class="h-6 w-6 transition-transform duration-200 group-hover:scale-110"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-width="2"
            d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
          />
        </svg>
        <span class="text-sm">Профиль</span>
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useRouter, useRoute } from 'vue-router';
import { useChatStore } from '@/stores/chatStore';

const router = useRouter();
const route = useRoute();
const chatStore = useChatStore();

const goToChats = () => router.push('/chats');
const goToSettings = () => router.push('/settings');
const goToProfile = () => router.push('/profile');

const isActive = (path: string) => route.path === path;
</script>
