<template>
  <div class="flex min-h-screen flex-col bg-white dark:bg-gray-900" @click="closeMenu">
    <header
      class="flex flex-shrink-0 items-center border-b border-gray-200 bg-white py-3 pl-4
        dark:border-gray-700 dark:bg-gray-900"
    >
      <button
        @click="goBack"
        class="rounded-full border border-gray-200 p-2 transition hover:bg-gray-100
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
      <h1 class="ml-3 text-lg font-semibold text-gray-900 dark:text-gray-200">Черный список</h1>
    </header>

    <!-- Затемняющий оверлей -->
    <div v-if="activeMenu" class="fixed inset-0 z-40 bg-black/50" @click="closeMenu"></div>

    <!-- Контент -->
    <div v-if="loading" class="flex flex-1 items-start justify-center pt-30">
      <svg
        class="h-10 w-10 animate-spin text-blue-500 dark:text-gray-200"
        xmlns="http://www.w3.org/2000/svg"
        fill="none"
        viewBox="0 0 24 24"
      >
        <circle
          class="opacity-25"
          cx="12"
          cy="12"
          r="10"
          stroke="currentColor"
          stroke-width="4"
        ></circle>
        <path
          class="opacity-75"
          fill="currentColor"
          d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
        ></path>
      </svg>
    </div>

    <ul v-else-if="blockedUsers.length" class="flex-1 overflow-y-auto pt-3 dark:bg-gray-700">
      <li
        v-for="user in blockedUsers"
        :key="user.id"
        class="relative m-2"
        :class="{ 'z-50': activeMenu === user.id }"
        @click.stop="closeMenu"
      >
        <div
          class="flex cursor-pointer items-center gap-3 rounded-lg bg-white p-2 shadow transition
            hover:bg-gray-50 dark:bg-gray-900 dark:hover:bg-gray-800"
        >
          <!-- Аватар -->
          <div class="relative shrink-0">
            <div
              :class="[
                `text-sl flex h-10 w-10 items-center justify-center rounded-full font-bold
                text-white uppercase shadow-xl backdrop-blur-sm`,
                getAvatarClass(user),
              ]"
            >
              <img
                v-if="user.avatarThumbUrl"
                :src="user.avatarThumbUrl"
                class="h-full w-full rounded-full object-cover"
                alt="avatar"
              />
              <span v-else-if="user.isDeleted">
                <svg width="34" height="34" viewBox="0 0 24 24" fill="none">
                  <g
                    stroke="#FFFFFF"
                    stroke-width="2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    opacity="0.6"
                  >
                    <circle cx="10" cy="7" r="4" />
                    <path d="M3 19V16.5C3 15.12 4.12 14 5.5 14H13.5" />
                  </g>
                  <g stroke="#FFFFFF" stroke-width="2.5" stroke-linecap="round">
                    <line x1="16" y1="14" x2="22" y2="20" />
                    <line x1="22" y1="14" x2="16" y2="20" />
                  </g>
                </svg>
              </span>
              <span v-else>{{ getInitials(user) }}</span>
            </div>
          </div>

          <!-- Информация -->
          <div class="min-w-0 flex-1">
            <h3 class="truncate text-lg font-medium text-black dark:text-gray-200">
              {{ getDisplayName(user) }}
            </h3>
          </div>

          <!-- Контейнер для иконки и кнопки (динамическая ширина) -->
          <div
            class="relative flex items-center overflow-hidden transition-all duration-300"
            style="width: 44px; height: 44px"
            :style="activeMenu === user.id ? 'width: 130px;' : ''"
          >
            <!-- Иконка трёх точек (исчезает) -->
            <span
              @click.stop="toggleMenu(user.id)"
              class="absolute inset-y-0 right-0 flex cursor-pointer items-center justify-center
                rounded-full p-1 transition-all duration-300 dark:hover:bg-gray-700"
              :class="{
                'pointer-events-none scale-75 opacity-0': activeMenu === user.id,
                'pointer-events-auto scale-100 opacity-100': activeMenu !== user.id,
              }"
              style="width: 44px; height: 44px"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                stroke-width="1.5"
                stroke="currentColor"
                class="h-8 w-8 text-gray-400 dark:text-gray-200"
              >
                <path
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  d="M12 6.75a.75.75 0 1 1 0-1.5.75.75 0 0 1 0 1.5ZM12 12.75a.75.75 0 1 1 0-1.5.75.75 0 0 1 0 1.5ZM12 18.75a.75.75 0 1 1 0-1.5.75.75 0 0 1 0 1.5Z"
                />
              </svg>
            </span>

            <!-- Кнопка "Разблокировать" (выезжает) -->
            <button
              v-if="activeMenu === user.id"
              @click.stop="removeFromBlacklist(user.id)"
              class="animate-slide-in absolute inset-0 flex items-center justify-center rounded-lg
                bg-green-500 p-1 font-semibold text-white transition-all duration-300"
              :disabled="unblocking[user.id]"
              :class="{ 'opacity-50': unblocking[user.id] }"
              style="left: 0; right: 0"
            >
              <span v-if="!unblocking[user.id]">Разблокировать</span>
              <span v-else class="flex items-center gap-1">
                <svg
                  class="h-5 w-5 animate-spin text-white"
                  xmlns="http://www.w3.org/2000/svg"
                  fill="none"
                  viewBox="0 0 24 24"
                >
                  <circle
                    class="opacity-25"
                    cx="12"
                    cy="12"
                    r="10"
                    stroke="currentColor"
                    stroke-width="4"
                  ></circle>
                  <path
                    class="opacity-75"
                    fill="currentColor"
                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                  ></path>
                </svg>
                <span>Удаление...</span>
              </span>
            </button>
          </div>
        </div>
      </li>
    </ul>
    <div v-else class="text-sl flex flex-1 items-start justify-center pt-30 text-gray-400">
      Список пуст
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import { useUserStore } from '@/stores/userStore';
import type { User } from '@messenger/shared-schema';
import { getAvatarGradient, getInitialsFromName } from '@/utils/avatarGradient';

const router = useRouter();
const userStore = useUserStore();

const blockedUsers = ref<User[]>([]);
const loading = ref(false);
const activeMenu = ref<string | null>(null);
const unblocking = ref<Record<string, boolean>>({});

// ========== Функции отображения ==========
function getDisplayName(user: User): string {
  const firstName = user.firstName || '';
  const lastName = user.lastName || '';
  if (firstName || lastName) {
    return `${firstName} ${lastName}`.trim();
  }
  return user.userName;
}

function getInitials(user: User): string {
  const name = getDisplayName(user);
  return getInitialsFromName(name);
}

function getAvatarClass(user: User): string {
  if (user.avatarThumbUrl) return '';
  if (user.isDeleted) return 'bg-gradient-to-br from-gray-500 to-gray-700';
  return getAvatarGradient(user.id);
}

// ========== Управление меню ==========
const toggleMenu = (userId: string) => {
  activeMenu.value = activeMenu.value === userId ? null : userId;
};

const closeMenu = () => {
  activeMenu.value = null;
};

// ========== Загрузка пользователей ==========
const loadBlockedUsers = async () => {
  // Проверяем, есть ли ID в чёрном списке
  const blackListIds = userStore.user?.blackListIds;
  if (!blackListIds || blackListIds.length === 0) {
    blockedUsers.value = [];
    loading.value = false;
    return;
  }

  loading.value = true;
  try {
    blockedUsers.value = await userStore.fetchBlacklistedUsers();
  } catch (error) {
    console.error('Ошибка загрузки чёрного списка:', error);
    blockedUsers.value = [];
  } finally {
    loading.value = false;
  }
};

// ========== Удаление из чёрного списка ==========
const removeFromBlacklist = async (userId: string) => {
  unblocking.value[userId] = true;
  try {
    await userStore.removeFromBlackList(userId);
    await new Promise(resolve => setTimeout(resolve, 500));
    await loadBlockedUsers();
    closeMenu();
  } catch (error) {
    console.error('Ошибка удаления из черного списка:', error);
  } finally {
    unblocking.value[userId] = false;
  }
};

onMounted(() => {
  loadBlockedUsers();
});

const goBack = () => {
  router.back();
};
</script>

<style scoped>
.truncate {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.animate-slide-in {
  animation: slideIn 0.3s ease-out forwards;
}

@keyframes slideIn {
  from {
    transform: translateX(100%);
    opacity: 0;
  }
  to {
    transform: translateX(0);
    opacity: 1;
  }
}

.animate-spin {
  animation: spin 1s linear infinite;
}
@keyframes spin {
  from {
    transform: rotate(0deg);
  }
  to {
    transform: rotate(360deg);
  }
}
</style>
