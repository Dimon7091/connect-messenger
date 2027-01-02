<template>
  <div>
    <!-- MARK: card -->
    <div class="overflow-hidden rounded-xl border border-[#8295ff]/35 bg-white shadow-lg">
      <div class="bg-blue-500 px-6 py-2">
        <h3 class="flex items-center gap-1 text-lg font-bold text-white">Список пользователей</h3>
      </div>

      <!-- MARK: filters -->
      <div class="border-b border-gray-200 bg-linear-to-r from-gray-50 to-white p-5">
        <div class="flex flex-col items-end gap-4 md:flex-row">
          <div class="w-full flex-1">
            <label
              for="user-search"
              class="mb-2 ml-1 block text-xs font-bold tracking-wide text-gray-600 uppercase"
            >
              🔍 Поиск по имени пользователя
            </label>
            <div class="relative">
              <input
                id="user-search"
                type="text"
                v-model="searchInput"
                placeholder="Введите имя пользователя..."
                class="focus:border-primary focus:ring-primary/20 h-11 w-full rounded-lg border-2
                  border-gray-200 bg-white px-4 pr-10 text-sm text-gray-800 transition-all
                  duration-200 outline-none focus:ring-2"
                autocomplete="off"
                aria-label="Поиск по имени пользователя"
              />
              <button
                v-if="searchInput"
                type="button"
                @click="clearSearch"
                class="absolute top-1/2 right-2 flex h-7 w-7 -translate-y-1/2 items-center
                  justify-center rounded-full text-gray-400 transition-colors hover:bg-gray-100
                  hover:text-gray-700"
                aria-label="Очистить поиск"
              >
                ✕
              </button>
            </div>
          </div>

          <div class="w-full flex-1">
            <label
              for="user-status"
              class="mb-2 ml-1 block text-xs font-bold tracking-wide text-gray-600 uppercase"
            >
              📊 Статус
            </label>
            <select
              id="user-status"
              v-model="usersStore.statusFilter"
              @change="handleStatusChange"
              class="custom-select focus:border-primary focus:ring-primary/20 h-11 w-full
                cursor-pointer appearance-none rounded-lg border-2 border-gray-200 bg-white px-4
                pr-10 text-sm text-gray-800 transition-all duration-200 outline-none focus:ring-2"
            >
              <option value="">Все статусы</option>
              <option value="ONLINE">🟢 Онлайн</option>
              <option value="OFFLINE">⚫ Офлайн</option>
            </select>
          </div>

          <div class="w-full md:w-auto">
            <button
              type="button"
              @click="handleReset"
              :disabled="!hasActiveFilters"
              class="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-blue-500 px-6
                text-sm font-bold text-white shadow-md transition-all duration-200 hover:scale-105
                hover:bg-blue-600 hover:shadow-lg active:scale-95 disabled:cursor-not-allowed
                disabled:bg-gray-300 disabled:hover:bg-gray-300 md:w-auto"
            >
              Сбросить фильтры
            </button>
          </div>
        </div>
      </div>

      <!-- MARK: states -->
      <div
        v-if="usersStore.error"
        class="m-4 flex items-center justify-between gap-3 rounded-lg border-l-4 border-red-500
          bg-red-50 p-4"
        role="alert"
      >
        <span class="text-sm font-medium text-red-700">{{ usersStore.error }}</span>
        <button
          type="button"
          @click="handlReloadUserTable"
          class="text-sm font-bold text-red-700 hover:underline"
        >
          Повторить
        </button>
      </div>

      <div
        v-if="usersStore.loading"
        class="m-4 rounded-lg border-l-4 border-blue-500 bg-blue-50 p-4"
        role="status"
        aria-live="polite"
      >
        <div class="flex items-center gap-3">
          <div
            class="h-6 w-6 animate-spin rounded-full border-4 border-blue-500 border-t-transparent"
          ></div>
          <span class="font-medium text-gray-700">Загрузка данных...</span>
        </div>
      </div>

      <!-- MARK: toolbar -->
      <div
        class="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-gray-100 bg-white px-5
          py-2"
      >
        <!-- Статистика (чипсы) -->
        <template v-if="!statStore.isLoading && statStore.totalUsers > 0">
          <div class="flex flex-wrap items-center gap-2 sm:gap-3">
            <!-- Всего пользователей -->
            <div
              class="border-black-200/70 inline-flex items-center gap-1.5 rounded-lg border
                bg-slate-100/80 px-3 py-1.5 text-xs transition-all hover:shadow-xs
                dark:border-slate-700 dark:bg-slate-800"
              title="Общее количество зарегистрированных пользователей"
            >
              <span class="font-medium text-slate-500 dark:text-slate-400">Всего:</span>
              <span class="font-bold text-slate-800 tabular-nums dark:text-slate-100">
                {{ statStore.totalUsers }}
              </span>
            </div>

            <!-- Активные -->
            <div
              class="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200/70
                bg-emerald-50/70 px-3 py-1.5 text-xs transition-all hover:shadow-xs
                dark:border-emerald-800/60 dark:bg-emerald-950/40"
              title="Активные учетные записи"
            >
              <span class="h-1.5 w-1.5 rounded-full bg-emerald-500"></span>
              <span class="font-medium text-slate-600 dark:text-slate-300">Активных:</span>
              <span class="font-bold text-emerald-700 tabular-nums dark:text-emerald-400">
                {{ statStore.activeUsers }}
              </span>
              <span class="text-[11px] text-emerald-600/80 tabular-nums dark:text-emerald-400/70">
                ({{ Math.round((statStore.activeUsers / statStore.totalUsers) * 100) }}%)
              </span>
            </div>

            <!-- Онлайн (с пульсирующим индикатором) -->
            <div
              class="inline-flex items-center gap-1.5 rounded-lg border border-sky-200/70
                bg-sky-50/70 px-3 py-1.5 text-xs transition-all hover:shadow-xs
                dark:border-sky-800/60 dark:bg-sky-950/40"
              title="Пользователи в сети прямо сейчас"
            >
              <span class="relative flex h-2 w-2">
                <span
                  v-if="statStore.onlineUsers > 0"
                  class="absolute inline-flex h-full w-full animate-ping rounded-full bg-sky-400
                    opacity-75"
                ></span>
                <span class="relative inline-flex h-2 w-2 rounded-full bg-sky-500"></span>
              </span>
              <span class="font-medium text-slate-600 dark:text-slate-300">Онлайн:</span>
              <span class="font-bold text-sky-700 tabular-nums dark:text-sky-400">
                {{ statStore.onlineUsers }}
              </span>
            </div>

            <!-- Удаленные -->
            <div
              class="inline-flex items-center gap-1.5 rounded-lg border border-rose-200/70
                bg-rose-50/70 px-3 py-1.5 text-xs transition-all hover:shadow-xs
                dark:border-rose-800/60 dark:bg-rose-950/40"
              title="Удаленные или заблокированные аккаунты"
            >
              <span class="h-1.5 w-1.5 rounded-full bg-rose-500"></span>
              <span class="font-medium text-slate-600 dark:text-slate-300">Удаленных:</span>
              <span class="font-bold text-rose-700 tabular-nums dark:text-rose-400">
                {{ statStore.deletedUsers }}
              </span>
              <span class="text-[11px] text-rose-600/80 tabular-nums dark:text-rose-400/70">
                ({{ Math.round((statStore.deletedUsers / statStore.totalUsers) * 100) }}%)
              </span>
            </div>
          </div>
        </template>

        <!-- Скелетон статистики -->
        <span
          v-else-if="statStore.isLoading"
          class="inline-flex animate-pulse items-center gap-1 rounded-md bg-gray-100 px-4 py-1
            text-xs text-transparent"
          >loading</span
        >

        <!-- Кнопка обновления -->
        <button
          type="button"
          @click="handlReloadUserTable"
          :disabled="usersStore.loading"
          class="ml-auto flex h-7 shrink-0 items-center justify-center gap-1.5 rounded-lg
            bg-blue-500 px-3 text-xs font-bold text-white shadow-sm transition-all duration-200
            hover:scale-105 hover:bg-blue-600 active:scale-95 disabled:cursor-not-allowed
            disabled:bg-gray-300"
        >
          🔄 Обновить
        </button>
      </div>

      <!-- MARK: table -->
      <div class="overflow-x-auto" :aria-busy="usersStore.loading">
        <table class="w-full border-collapse">
          <!-- thead -->
          <thead class="border-b border-gray-300 bg-gray-100">
            <tr>
              <!-- sortable column -->
              <th
                v-for="col in columns"
                :key="col.field"
                scope="col"
                :aria-sort="ariaSort(col.field)"
                :class="[
                  `cursor-pointer px-4 py-2 text-left text-sm font-bold tracking-wider text-gray-700
                  transition-colors select-none hover:bg-gray-200 focus:bg-gray-200
                  focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500
                  focus-visible:ring-inset`,
                  col.last ? '' : 'border-r border-gray-200',
                ]"
                tabindex="0"
                @click="handleSort(col.field)"
                @keydown.enter.prevent="handleSort(col.field)"
                @keydown.space.prevent="handleSort(col.field)"
              >
                <div class="flex items-center gap-1">
                  <span>{{ col.label }}</span>
                  <SortIcon
                    :field="col.field"
                    :sort-by="usersStore.sortBy"
                    :sort-order="usersStore.sortOrder"
                  />
                </div>
              </th>
            </tr>
          </thead>

          <!-- MARK: tbody -->
          <tbody id="usersTableBody">
            <!-- user row -->
            <tr
              v-for="user in usersStore.users"
              :key="user.id"
              class="group cursor-pointer border-b border-gray-100 transition-colors duration-150
                even:bg-gray-50/30 hover:bg-gray-50 focus:outline-none focus-visible:bg-blue-50"
              tabindex="0"
              role="button"
              :aria-label="`Открыть детали: ${usersStore.getFullName(user)}`"
              @click="openUserDetails(user)"
              @keydown.enter.prevent="openUserDetails(user)"
            >
              <!-- avatar + ФИО -->
              <td class="border-r border-gray-100 px-3 py-2">
                <div class="flex items-center gap-3">
                  <div
                    :class="[
                      `flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden
                      rounded-full bg-gradient-to-br text-sm font-bold text-white uppercase
                      shadow-sm transition-transform group-hover:scale-105`,
                      avatarGradientClass(user.id),
                    ]"
                  >
                    <img
                      v-if="getAvatarThumbUrl(user) && !failedAvatars.has(user.id)"
                      :src="getAvatarThumbUrl(user)!"
                      class="h-full w-full rounded-full object-cover"
                      :alt="`Аватар ${usersStore.getFullName(user)}`"
                      loading="lazy"
                      @error="markAvatarFailed(user.id)"
                    />
                    <span v-else-if="isDeleted(user)">
                      <svg
                        width="28"
                        height="28"
                        viewBox="0 0 24 24"
                        fill="none"
                        aria-hidden="true"
                      >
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
                    <span v-else>{{ avatarInitialsForAvatar(user) }}</span>
                  </div>
                  <span class="text-sm leading-tight font-medium text-gray-800">
                    {{ usersStore.getFullName(user) }}
                  </span>
                </div>
              </td>

              <!-- username + флаги -->
              <td class="border-r border-gray-100 px-3 py-2">
                <div class="flex items-center justify-between gap-3">
                  <span class="text-sm font-medium text-gray-800">
                    {{ user.userName }}
                  </span>
                  <span v-if="user.isBanned" class="text-red-500" title="Заблокирован">
                    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
                      <path
                        d="M 7 10 V 7 A 5 5 0 0 1 17 7 V 10"
                        fill="none"
                        stroke="red"
                        stroke-width="2"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                      />
                      <rect
                        x="4"
                        y="10"
                        width="16"
                        height="11"
                        rx="3"
                        fill="none"
                        stroke="red"
                        stroke-width="2"
                      />
                      <circle cx="12" cy="15.5" r="1.5" fill="red" />
                    </svg>
                  </span>
                  <span v-if="isAdmin(user)" title="Администратор">
                    <svg width="25" height="25" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                      <path
                        d="M12 22C12 22 20 18 20 12V5L12 3L4 5V12C4 18 12 22 12 22Z"
                        fill="#2196F3"
                        stroke="#1565C0"
                        stroke-width="2"
                        stroke-linejoin="round"
                      />
                      <text
                        x="12"
                        y="15.5"
                        fill="#FFFFFF"
                        font-family="Arial, sans-serif"
                        font-weight="bold"
                        font-size="12"
                        text-anchor="middle"
                      >
                        A
                      </text>
                    </svg>
                  </span>
                  <span v-if="isDeleted(user)" title="Удалён">
                    <svg
                      viewBox="0 0 24 24"
                      width="26"
                      height="26"
                      fill="#EF4444"
                      aria-hidden="true"
                    >
                      <path
                        d="M16 9v10H8V9h8m-1.5-6h-5l-1 1H5v2h14V4h-3.5l-1-1zM18 7H6v12c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7z"
                      />
                    </svg>
                  </span>
                </div>
              </td>

              <!-- статус -->
              <td class="border-r border-gray-100 px-3 py-2">
                <span
                  :class="[
                    'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold',
                    usersStore.getStatusColor(user.isOnline),
                  ]"
                >
                  <span
                    :class="[
                      'h-1.5 w-1.5 rounded-full',
                      usersStore.getStatusDotColor(user.isOnline),
                      user.isOnline === true ? 'animate-pulse' : '',
                    ]"
                  ></span>
                  {{ user.isOnline ? 'online' : 'offline' }}
                </span>
              </td>

              <!-- последний визит -->
              <td class="border-r border-gray-100 px-3 py-2 text-sm text-gray-600">
                {{ formatDate(user.lastSeenAt) }}
              </td>

              <!-- регистрация -->
              <td class="px-3 py-2 text-sm text-gray-600">
                {{ formatDate(user.createdAt?.toString()) }}
              </td>
            </tr>

            <!-- пустое состояние -->
            <tr v-if="!usersStore.loading && usersStore.users.length === 0">
              <td colspan="5" class="px-5 py-12 text-center text-gray-500">
                <div class="flex flex-col items-center gap-2">
                  <svg
                    class="h-12 w-12 text-gray-400"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <path
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      stroke-width="2"
                      d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z"
                    ></path>
                  </svg>
                  <span v-if="hasActiveFilters"
                    >Ничего не найдено. Попробуйте изменить фильтры.</span
                  >
                  <span v-else>Пользователи отсутствуют</span>
                  <button
                    v-if="hasActiveFilters"
                    type="button"
                    @click="handleReset"
                    class="mt-2 text-sm font-bold text-blue-500 hover:underline"
                  >
                    Сбросить фильтры
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- MARK: pagination -->
      <div
        v-if="usersStore.totalPages > 0"
        class="flex items-center justify-center gap-3 border-t border-gray-200 bg-gray-50 px-4 py-5"
      >
        <button
          type="button"
          @click="usersStore.prevPage()"
          :disabled="usersStore.loading || usersStore.currentPage <= 1"
          class="rounded-lg border-2 border-gray-300 bg-white px-4 py-2 text-sm font-semibold
            text-gray-600 shadow-sm transition-all duration-200 hover:border-gray-400
            hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-50
            disabled:hover:bg-white"
          aria-label="Предыдущая страница"
        >
          « Назад
        </button>

        <nav class="flex items-center gap-2" aria-label="Пагинация">
          <template v-for="(item, idx) in pageItems" :key="`p-${idx}`">
            <span v-if="item === '...'" class="px-2 text-gray-400 select-none" aria-hidden="true">
              …
            </span>
            <button
              v-else
              type="button"
              @click="usersStore.setPage(item)"
              :disabled="usersStore.loading"
              :aria-current="usersStore.currentPage === item ? 'page' : undefined"
              :aria-label="`Страница ${item}`"
              :class="[
                `h-10 min-w-10 rounded-lg border-2 px-3 text-sm font-bold transition-all
                duration-200 disabled:cursor-not-allowed`,
                usersStore.currentPage === item
                  ? 'border-blue-500 bg-blue-500 text-white shadow-md'
                  : `border-gray-300 bg-white text-gray-600 hover:border-gray-400 hover:bg-gray-100
                    disabled:opacity-50`,
              ]"
            >
              {{ item }}
            </button>
          </template>
        </nav>

        <button
          type="button"
          @click="usersStore.nextPage()"
          :disabled="usersStore.loading || usersStore.currentPage >= usersStore.totalPages"
          class="rounded-lg border-2 border-gray-300 bg-white px-4 py-2 text-sm font-semibold
            text-gray-600 shadow-sm transition-all duration-200 hover:border-gray-400
            hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-50
            disabled:hover:bg-white"
          aria-label="Следующая страница"
        >
          Вперед »
        </button>
      </div>
    </div>
  </div>

  <!-- MARK: modal -->
  <UserDetailsModal
    :visible="showModal"
    :user="selectedUser"
    @close="closeModal"
    @update-user="handleUpdateUser"
    :toggle-block="usersStore.banUser"
    :delete-user="usersStore.deleteUser"
  />
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, watch } from 'vue';
import { useUsersStore } from '@/stores/usersStore';
import { useStatisticsStore } from '@/stores/usersStatisticStore';
import SortIcon from '@/components/ui/SortIcon.vue';
import { getAvatarGradient, getInitialsFromName } from '@/utils/avatarGradient';
import type { UserAdminResponse } from '@messenger/shared-schema';
import UserDetailsModal from '@/components/modals/UserDetailsModal.vue';

const usersStore = useUsersStore();
const statStore = useStatisticsStore();

// MARK: types
type SortField = 'firstName' | 'userName' | 'status' | 'lastSeen' | 'createdAt';

interface ColumnDef {
  field: SortField;
  label: string;
  last?: boolean;
}

const columns: ColumnDef[] = [
  { field: 'firstName', label: 'Имя, Фамилия' },
  { field: 'userName', label: 'Имя пользователя' },
  { field: 'status', label: 'Статус' },
  { field: 'lastSeen', label: 'Дата посещения' },
  { field: 'createdAt', label: 'Дата регистрации', last: true },
];

// MARK: search
const searchInput = ref(usersStore.searchQuery);
let searchTimeout: ReturnType<typeof setTimeout> | null = null;

watch(searchInput, value => {
  if (searchTimeout) clearTimeout(searchTimeout);
  searchTimeout = setTimeout(() => {
    usersStore.setSearchQuery(value);
  }, 500);
});

watch(
  () => usersStore.searchQuery,
  value => {
    if (value !== searchInput.value) searchInput.value = value;
  }
);

const clearSearch = () => {
  searchInput.value = '';
  if (searchTimeout) clearTimeout(searchTimeout);
  usersStore.setSearchQuery('');
};

onUnmounted(() => {
  if (searchTimeout) clearTimeout(searchTimeout);
});

// MARK: filters
const handleStatusChange = () => {
  usersStore.setStatusFilter(usersStore.statusFilter);
};

const handleSort = (field: SortField) => {
  usersStore.setSort(field);
};

const handleReset = () => {
  if (searchTimeout) clearTimeout(searchTimeout);
  searchInput.value = '';
  usersStore.resetFilters();
};

// MARK: pagination
const pageItems = computed<(number | '...')[]>(() => {
  const total = usersStore.totalPages;
  const current = usersStore.currentPage;
  if (total <= 1) return total === 1 ? [1] : [];

  const radius = 1;
  const pages = new Set<number>([1, total]);
  for (let p = current - radius; p <= current + radius; p++) {
    if (p >= 1 && p <= total) pages.add(p);
  }
  const sorted = [...pages].sort((a, b) => a - b);
  const result: (number | '...')[] = [];
  for (let i = 0; i < sorted.length; i++) {
    if (i > 0 && sorted[i]! - sorted[i - 1]! > 1) result.push('...');
    result.push(sorted[i]!);
  }
  return result;
});

const ariaSort = (field: SortField): 'ascending' | 'descending' | 'none' => {
  if (usersStore.sortBy !== field) return 'none';
  return usersStore.sortOrder === 'asc' ? 'ascending' : 'descending';
};

const hasActiveFilters = computed(
  () => !!searchInput.value || !!usersStore.statusFilter || !!usersStore.sortBy
);

// MARK: avatars
const failedAvatars = ref<Set<string>>(new Set());

const markAvatarFailed = (id: string) => {
  failedAvatars.value = new Set(failedAvatars.value).add(id);
};

const avatarInitialsForAvatar = (user: UserAdminResponse) => {
  if (!user) return '';
  return getInitialsFromName(usersStore.getFullName(user));
};

const getAvatarThumbUrl = (user: UserAdminResponse): string | null => {
  return user?.avatarThumbUrl || null;
};

const avatarGradientClass = (userId: string) => {
  return userId ? getAvatarGradient(userId) : 'bg-gradient-to-br from-gray-500 to-gray-700';
};

// MARK: utils
const formatDate = (dateString?: string) => {
  if (!dateString) return '—';
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
    .format(date)
    .replace(',', '');
};

const isAdmin = (user: UserAdminResponse) => user?.role === 'admin';
const isDeleted = (user: UserAdminResponse | null | undefined): boolean => user?.isDeleted === true;

const handlReloadUserTable = () => {
  usersStore.fetchUsers();
};

// MARK: modal
const showModal = ref(false);
const selectedUser = ref<UserAdminResponse | null>(null);

const openUserDetails = (user: UserAdminResponse) => {
  selectedUser.value = user;
  showModal.value = true;
};

const closeModal = () => {
  showModal.value = false;
  selectedUser.value = null;
};

const handleUpdateUser = (updatedUser: UserAdminResponse) => {
  selectedUser.value = updatedUser;
};

onMounted(() => {
  usersStore.fetchUsers();

  // Инициализация статистики пользователей
  const token = localStorage.getItem('token');
  if (token) {
    statStore.init();
  }
});
</script>

<style scoped>
@keyframes spin {
  from {
    transform: rotate(0deg);
  }
  to {
    transform: rotate(360deg);
  }
}
.animate-spin {
  animation: spin 1s linear infinite;
}
</style>
