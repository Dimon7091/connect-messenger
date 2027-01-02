<template>
  <div class="h-[100dvh] bg-white dark:bg-gray-900">
    <header
      class="flex items-center border-b border-gray-200 bg-white py-3 pl-4 dark:border-gray-700
        dark:bg-gray-900"
    >
      <button
        @click="goBack"
        class="rounded-full border border-gray-300 p-2 transition hover:bg-gray-100
          dark:border-gray-500 dark:hover:bg-gray-700"
      >
        <svg
          class="h-8 w-8 text-gray-700 dark:text-gray-300"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-width="2"
            d="M10 19l-7-7m0 0l7-7m-7 7h18"
          />
        </svg>
      </button>

      <h1 class="ml-3 text-lg font-semibold text-gray-900 dark:text-white">Новое сообщение</h1>
    </header>

    <div class="h-screen pt-3 dark:bg-gray-700">
      <div class="px-3">
        <input
          v-model="searchQuery"
          @input="handleSearch"
          placeholder="Поиск или новый чат"
          class="mb-3 w-full rounded-3xl border border-blue-300 bg-gray-100 py-2.5 pr-10 pl-6
            placeholder-gray-500 shadow-sm transition focus:ring-2 focus:ring-[#50a2e9]
            focus:outline-none dark:border-gray-600 dark:bg-gray-800 dark:text-white"
        />
      </div>

      <div v-if="loading" class="py-8 text-center">
        <div
          class="inline-block h-8 w-8 animate-spin rounded-full border-b-2 border-[#50a2e9]"
        ></div>
        <p class="mt-2 text-gray-500 dark:text-gray-400">Поиск...</p>
      </div>

      <div v-else-if="searchQuery">
        <div v-if="searchResults.length > 0">
          <UserPreview
            v-for="user in searchResults"
            :key="user.id"
            :user="user"
            @click="openChat"
          />
        </div>
        <div v-else class="py-8 text-center text-gray-500 dark:text-gray-400">
          Пользователь "{{ searchQuery }}" не найден
        </div>
      </div>

      <div v-else class="py-8 text-center">
        <svg
          class="mx-auto mb-3 h-16 w-16 text-gray-300 dark:text-gray-600"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-width="2"
            d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
          />
        </svg>
        <p class="text-gray-500 dark:text-gray-400">Начните вводить имя пользователя</p>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import UserPreview from '@/components/UserPreview.vue';
import { userService } from '@/services/http/UserService';
import type { User } from '@messenger/shared-schema';
import { useUserStore } from '@/stores/userStore';
import { useChatStore } from '@/stores/chatStore';

const router = useRouter();
const searchQuery = ref('');
const searchResults = ref<User[]>([]);

const loading = ref(false);
const userStore = useUserStore();
const chatStore = useChatStore();
const currentUserId = userStore.user?.id;

let debounceTimer: ReturnType<typeof setTimeout>;

const openChat = async (user: User) => {
  const chat = chatStore.findLocalChatByParticipant(currentUserId!, user.id);
  userStore.updateUserInCache(user.id, user);

  if (chat) {
    router.push({
      path: `/chats/${chat.id}`,
      query: {
        companionId: user.id,
      },
    });
  } else {
    router.push({
      path: `/chats/new`,
      query: {
        companionId: user.id,
      },
    });
  }
};

watch(searchQuery, newValue => {
  if (!newValue.trim()) {
    searchResults.value = [];
    loading.value = false;
    clearTimeout(debounceTimer);
  }
});

const handleSearch = () => {
  clearTimeout(debounceTimer);

  if (!searchQuery.value.trim()) {
    searchResults.value = [];
    loading.value = false;
    return;
  }

  loading.value = true;

  debounceTimer = setTimeout(async () => {
    try {
      const results = await userService.searchUsers(searchQuery.value.trim());
      searchResults.value = results;
    } catch (error) {
      console.error('Ошибка поиска:', error);
      searchResults.value = [];
    } finally {
      loading.value = false;
    }
  }, 500);
};

const goBack = () => {
  router.back();
};
</script>
