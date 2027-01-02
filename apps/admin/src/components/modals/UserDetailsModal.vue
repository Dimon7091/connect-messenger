<template>
  <div
    v-if="visible"
    class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm"
    @click.self="handleClose"
  >
    <div class="mx-4 max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl bg-white shadow-2xl">
      <!-- Заголовок -->
      <div class="flex items-center justify-between rounded-t-xl bg-blue-500 px-6 py-3">
        <h3 class="text-lg font-bold text-white">Детали пользователя</h3>
        <button @click="handleClose" class="text-white transition hover:text-gray-200">✕</button>
      </div>

      <!-- Тело -->
      <div class="space-y-4 p-6" v-if="user">
        <!-- Аватар и имя -->
        <div class="flex items-center gap-4">
          <div
            :class="[
              `flex h-20 w-20 items-center justify-center rounded-full bg-linear-to-br text-2xl
              font-bold text-white uppercase shadow-sm`,
              avatarGradientClass(user.id),
            ]"
          >
            <img
              v-if="user.avatarThumbUrl"
              :src="user.avatarThumbUrl"
              class="h-full w-full rounded-full object-cover"
              alt="аватар"
            />
            <span v-else-if="isDeleted">
              <svg width="50" height="50" viewBox="0 0 24 24" fill="none">
                <!-- Контур человека белого цвета -->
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
                <!-- Белый крестик действия -->
                <g stroke="#FFFFFF" stroke-width="2.5" stroke-linecap="round">
                  <line x1="16" y1="14" x2="22" y2="20" />
                  <line x1="22" y1="14" x2="16" y2="20" />
                </g>
              </svg>
            </span>
            <span v-else>{{ getInitials(user) }}</span>
          </div>
          <div>
            <div class="flex flex-col items-start">
              <span
                v-if="isAdmin"
                class="mb-1 inline-flex items-center rounded-full bg-blue-100 px-2.5 py-0.5 text-xs
                  font-medium text-blue-800"
              >
                👑 Администратор
              </span>
              <span class="text-xl font-bold text-gray-800">{{ fullName }}</span>
            </div>
            <p class="text-sm text-gray-500">@{{ user.userName }}</p>
          </div>
        </div>

        <!-- Детали -->
        <div class="grid grid-cols-2 gap-4 border-t border-gray-100 pt-2">
          <div>
            <p class="text-xs font-bold text-gray-400 uppercase">Статус</p>
            <p class="font-medium text-gray-800">
              <span
                :class="[
                  'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold',
                  getStatusColor(user.isOnline),
                ]"
              >
                <span
                  :class="[
                    'h-1.5 w-1.5 rounded-full',
                    getStatusDotColor(user.isOnline),
                    user.isOnline === true ? 'animate-pulse' : '',
                  ]"
                ></span>
                {{ user.isOnline ? 'online' : 'offline' }}
              </span>
            </p>
          </div>
          <div>
            <p class="text-xs font-bold text-gray-400 uppercase">ID</p>
            <p class="text-sm font-medium text-gray-800">{{ user.id }}</p>
          </div>
          <div>
            <p class="text-xs font-bold text-gray-400 uppercase">Дата регистрации</p>
            <p class="text-sm text-gray-800">{{ formatDate(user.createdAt) }}</p>
          </div>
          <div>
            <p class="text-xs font-bold text-gray-400 uppercase">Последний визит</p>
            <p class="text-sm text-gray-800">{{ formatDate(user.lastSeenAt) }}</p>
          </div>

          <div v-if="user.isBanned !== undefined" class="col-span-2">
            <p class="text-xs font-bold text-gray-400 uppercase">Статус аккаунта</p>
            <p
              v-if="!isDeleted"
              class="text-sm font-medium"
              :class="user.isBanned ? 'text-red-600' : 'text-green-600'"
            >
              {{ user.isBanned ? '🔒 Заблокирован' : '✅ Активен' }}
            </p>
            <p
              v-else-if="isDeleted"
              class="flex items-center gap-1 text-sm font-medium text-red-600"
            >
              <svg viewBox="0 0 24 24" width="26" height="26" fill="#EF4444">
                <path
                  d="M16 9v10H8V9h8m-1.5-6h-5l-1 1H5v2h14V4h-3.5l-1-1zM18 7H6v12c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7z"
                />
              </svg>
              <span>Удален</span>
            </p>
          </div>
        </div>

        <!-- Действия (скрываем для администраторов) -->
        <div
          v-if="!isAdmin && !isDeleted"
          class="flex flex-wrap gap-3 border-t border-gray-200 pt-4"
        >
          <button
            @click="handleToggleBlock"
            :disabled="loading"
            :class="[
              `flex min-w-[120px] flex-1 items-center justify-center gap-2 rounded-lg px-4 py-2
              text-sm font-bold transition-all duration-200`,
              user?.isBanned
                ? 'bg-green-500 hover:bg-green-600 disabled:bg-green-300'
                : 'bg-yellow-500 hover:bg-yellow-600 disabled:bg-yellow-300',
            ]"
          >
            <span
              v-if="loading"
              class="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent"
            ></span>
            <span v-else>{{ user?.isBanned ? '🔓 Разблокировать' : '🔒 Заблокировать' }}</span>
          </button>

          <button
            @click="handleDelete"
            :disabled="loading"
            class="flex min-w-[120px] flex-1 items-center justify-center gap-2 rounded-lg bg-red-500
              px-4 py-2 text-sm font-bold text-white transition-all duration-200 hover:bg-red-600
              disabled:bg-red-300"
          >
            <span
              v-if="loading"
              class="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent"
            ></span>
            <span v-else>🗑️ Удалить</span>
          </button>

          <button
            @click="handleClose"
            class="min-w-[120px] flex-1 rounded-lg bg-gray-200 px-4 py-2 text-sm font-bold
              text-gray-700 transition hover:bg-gray-300"
          >
            Закрыть
          </button>
        </div>

        <!-- Если админ – только кнопка "Закрыть" -->
        <div v-else class="flex justify-end border-t border-gray-200 pt-4">
          <button
            @click="handleClose"
            class="rounded-lg bg-gray-200 px-6 py-2 text-sm font-bold text-gray-700 transition
              hover:bg-gray-300"
          >
            Закрыть
          </button>
        </div>

        <div v-if="errorMessage" class="rounded bg-red-50 p-2 text-sm text-red-600">
          {{ errorMessage }}
        </div>
      </div>
    </div>

    <!-- Confirm диалог для блокировки/разблокировки -->
    <ConfirmDialog
      v-model="showConfirmBlock"
      :title="confirmBlockTitle"
      :description="confirmBlockDescription"
      confirmText="Подтвердить"
      cancelText="Отмена"
      :confirmButtonClass="confirmBlockButtonClass"
      :loading="loading"
      loadingText="Выполняется..."
      @confirm="executeToggleBlock"
    />

    <!-- Confirm диалог для удаления -->
    <ConfirmDialog
      v-model="showConfirmDelete"
      title="Удалить пользователя?"
      :description="`Вы уверены, что хотите удалить пользователя ${fullName}?`"
      confirmText="🗑️ Удалить"
      cancelText="Отмена"
      confirmButtonClass="bg-red-500 hover:bg-red-600"
      :loading="loading"
      loadingText="Удаляется..."
      @confirm="executeDelete"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import type { UserAdminResponse } from '@messenger/shared-schema';
import { getAvatarGradient, getInitialsFromName } from '@/utils/avatarGradient';
import { useToastStore } from '@/stores/toastStore';
import { useStatisticsStore } from '@/stores/usersStatisticStore';
import ConfirmDialog from '@/components/ui/ConfirmDialog.vue';

const toastStore = useToastStore();
const statisticsStore = useStatisticsStore();

const props = defineProps<{
  visible: boolean;
  user: UserAdminResponse;
  toggleBlock: (userId: string, isNoBanned: boolean) => Promise<UserAdminResponse>;
  deleteUser: (userId: string) => Promise<UserAdminResponse>;
}>();

const emit = defineEmits<{
  (e: 'close'): void;
  (e: 'updateUser', user: UserAdminResponse): void;
}>();

// Локальное состояние
const loading = ref(false);
const errorMessage = ref<string | null>(null);

// Confirm-диалоги
const showConfirmBlock = ref(false);
const showConfirmDelete = ref(false);

// Является ли пользователь администратором
const isAdmin = computed(() => {
  if (!props.user) return false;
  return props.user.role === 'admin';
});

// Вычисляемые
const fullName = computed(() => {
  if (!props.user) return '';
  const { firstName, lastName } = props.user;
  return `${firstName ?? ''} ${lastName ?? ''}`.trim() || 'Без имени';
});

const confirmBlockTitle = computed(() => {
  if (!props.user) return '';
  return props.user.isBanned ? 'Разблокировать пользователя?' : 'Заблокировать пользователя?';
});

const confirmBlockDescription = computed(() => {
  if (!props.user) return '';
  const action = props.user.isBanned ? 'разблокировать' : 'заблокировать';
  return `Вы уверены, что хотите ${action} пользователя ${fullName.value}?`;
});

const confirmBlockButtonClass = computed(() => {
  if (!props.user) return 'bg-yellow-500 hover:bg-yellow-600';
  return props.user.isBanned
    ? 'bg-green-500 hover:bg-green-600'
    : 'bg-yellow-500 hover:bg-yellow-600';
});

const formatDate = (dateString?: string | Date) => {
  if (!dateString) return '—';
  const date = new Date(dateString);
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

const getInitials = (user: UserAdminResponse) => {
  const name = fullName.value;
  return getInitialsFromName(name);
};

const avatarGradientClass = (userId: string) => {
  return getAvatarGradient(userId);
};

const getStatusColor = (isOnline: boolean) => {
  return isOnline === true ? 'bg-green-400 text-gray-900' : 'bg-gray-200 text-gray-600';
};

const getStatusDotColor = (isOnline: boolean) => {
  return isOnline === true ? 'bg-green-800' : 'bg-gray-500';
};

const isDeleted = computed(() => !!props.user?.isDeleted);

// Обработчики
const handleClose = () => {
  emit('close');
  errorMessage.value = null;
  loading.value = false;
};

// ---- Блокировка / разблокировка ----
const handleToggleBlock = () => {
  if (!props.user) return;
  if (isAdmin.value) {
    errorMessage.value = 'Невозможно заблокировать администратора';
    toastStore.error('Невозможно заблокировать администратора');
    return;
  }
  showConfirmBlock.value = true;
};

const executeToggleBlock = async () => {
  if (!props.user) return;

  loading.value = true;
  errorMessage.value = null;

  try {
    const updatedUser = await props.toggleBlock(props.user.id, !props.user.isBanned);
    emit('updateUser', updatedUser);
    showConfirmBlock.value = false;
    toastStore.success(
      updatedUser.isBanned
        ? `Пользователь ${fullName.value} заблокирован`
        : `Пользователь ${fullName.value} разблокирован`
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Ошибка операции';
    errorMessage.value = message;
    toastStore.error(`Не удалось выполнить операцию: ${message}`);
  } finally {
    loading.value = false;
  }
};

// ---- Удаление ----
const handleDelete = () => {
  if (!props.user) return;
  if (isAdmin.value) {
    errorMessage.value = 'Невозможно удалить администратора';
    toastStore.error('Невозможно удалить администратора');
    return;
  }
  showConfirmDelete.value = true;
};

const executeDelete = async () => {
  if (!props.user) return;

  loading.value = true;
  errorMessage.value = null;

  try {
    // Получаем обновлённого пользователя
    const updatedUser = await props.deleteUser(props.user.id);
    // Обновляем данные в родителе, чтобы модалка показала новый статус
    emit('updateUser', updatedUser);
    showConfirmDelete.value = false;

    // Обновляем статистику без запроса на сервер
    statisticsStore.removeActiveUser();

    toastStore.success(`Пользователь ${fullName.value} удалён (анонимизирован)`);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Ошибка удаления';
    errorMessage.value = message;
    toastStore.error(`Не удалось удалить пользователя: ${message}`);
  } finally {
    loading.value = false;
  }
};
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
