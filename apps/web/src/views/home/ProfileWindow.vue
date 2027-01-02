<template>
  <div class="flex justify-center p-4">
    <!-- Основной контент (когда пользователь загружен) -->
    <div
      v-if="userStore.user && userStore.isInitialized && !userStore.loading"
      class="w-full max-w-sm overflow-hidden rounded-3xl bg-white shadow-2xl dark:bg-gray-900"
    >
      <!-- Аватар с обводкой -->
      <div
        class="bg-linear-to-b from-blue-50 to-white pt-8 pb-4 dark:from-gray-800 dark:to-gray-900"
      >
        <div class="flex justify-center" @click="openImageModal">
          <div class="relative">
            <div
              :class="[
                `flex h-40 w-40 items-center justify-center rounded-full shadow-xl ring-4 ring-white
                transition-opacity dark:ring-gray-800`,
                avatarGradientClass,
                isUploading ? 'opacity-50' : '',
              ]"
            >
              <img
                v-if="avatarUrl"
                :src="avatarUrl"
                :key="avatarKey"
                class="h-full w-full rounded-full object-cover"
                alt="avatar"
              />
              <span v-else class="text-6xl font-bold text-white uppercase">
                {{ avatarInitials }}
              </span>
            </div>
            <!-- Спиннер при загрузке (поверх аватара) -->
            <div v-if="isUploading" class="absolute inset-0 flex items-center justify-center">
              <div
                class="h-8 w-8 animate-spin rounded-full border-4 border-white border-t-transparent"
              ></div>
            </div>
            <!-- Онлайн индикатор -->
            <div
              v-if="isOnline"
              class="absolute right-2 bottom-2 h-5 w-5 rounded-full border-2 border-white
                bg-green-500 dark:border-gray-800"
              title="В сети"
            ></div>
          </div>
        </div>

        <!-- Кнопка загрузки аватара -->
        <div class="mt-4 flex justify-center">
          <button
            @click="triggerFileInput"
            :disabled="isUploading"
            class="flex items-center gap-2 rounded-full bg-blue-50 px-4 py-2 text-sm font-medium
              text-blue-600 shadow-sm transition-all duration-200 hover:bg-blue-100 hover:shadow
              focus:ring-2 focus:ring-blue-300 focus:outline-none disabled:cursor-not-allowed
              disabled:opacity-50 dark:bg-gray-700 dark:text-blue-400 dark:hover:bg-gray-700"
          >
            <svg class="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"
              />
            </svg>
            <span>{{ avatarUrl ? 'Сменить аватар' : 'Загрузить аватар' }}</span>
          </button>
        </div>

        <!-- Инлайн-редактирование имени и фамилии -->
        <div class="mt-4 px-6 text-center">
          <!-- Режим редактирования -->
          <div v-if="editingName" class="space-y-3">
            <div>
              <label class="mb-1 block text-xs text-gray-500 dark:text-gray-400">Имя</label>
              <input
                v-model="editFirstName"
                type="text"
                class="w-full rounded-xl border border-gray-300 px-3 py-2 focus:ring-2
                  focus:ring-blue-400 focus:outline-none dark:border-gray-600 dark:bg-gray-800
                  dark:text-white"
                placeholder="Имя"
              />
            </div>
            <div>
              <label class="mb-1 block text-xs text-gray-500 dark:text-gray-400">Фамилия</label>
              <input
                v-model="editLastName"
                type="text"
                class="w-full rounded-xl border border-gray-300 px-3 py-2 focus:ring-2
                  focus:ring-blue-400 focus:outline-none dark:border-gray-600 dark:bg-gray-800
                  dark:text-white"
                placeholder="Фамилия (необязательно)"
              />
            </div>
            <div class="mt-2 flex justify-center gap-2">
              <button
                @click="saveName"
                :disabled="isSaving"
                class="rounded-full bg-green-500 px-4 py-1.5 text-sm text-white transition
                  hover:bg-green-600 disabled:opacity-50"
              >
                {{ isSaving ? 'Сохранение...' : 'Сохранить' }}
              </button>
              <button
                @click="cancelEditName"
                class="rounded-full bg-gray-300 px-4 py-1.5 text-sm text-gray-700 transition
                  hover:bg-gray-400 dark:bg-gray-700 dark:text-gray-300 dark:hover:bg-gray-600"
              >
                Отмена
              </button>
            </div>
          </div>
          <!-- Режим просмотра -->
          <div v-else>
            <div class="flex items-center justify-center gap-2">
              <h2 class="text-2xl font-bold text-gray-800 dark:text-white">
                {{ userStore.fullName || 'Без имени' }}
              </h2>
              <button @click="startEditName" class="text-gray-400 transition hover:text-blue-500">
                <svg class="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    stroke-width="2"
                    d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"
                  />
                </svg>
              </button>
            </div>
          </div>
        </div>

        <!-- Инлайн-редактирование имени пользователя -->
        <div class="mt-3 px-6 text-center">
          <p class="mb-1 text-sm font-medium tracking-wide text-gray-400 uppercase">
            Имя пользователя
          </p>
          <!-- РЕЖИМ РЕДАКТИРОВАНИЯ USERNAME -->
          <div v-if="editingUsername" class="flex flex-col items-center gap-2">
            <input
              v-model="editUsername"
              type="text"
              class="w-full rounded-xl border border-gray-300 px-3 py-2 focus:ring-2
                focus:ring-blue-400 focus:outline-none dark:border-gray-600 dark:bg-gray-800
                dark:text-white"
              placeholder="@username"
            />
            <div class="flex gap-2">
              <button
                @click="saveUsername"
                :disabled="isSaving"
                class="rounded-full bg-green-500 px-4 py-1.5 text-sm text-white transition
                  hover:bg-green-600 disabled:opacity-50"
              >
                {{ isSaving ? 'Сохранение...' : 'Сохранить' }}
              </button>
              <button
                @click="cancelEditUsername"
                class="rounded-full bg-gray-300 px-4 py-1.5 text-sm text-gray-700 transition
                  hover:bg-gray-400 dark:bg-gray-700 dark:text-gray-300 dark:hover:bg-gray-600"
              >
                Отмена
              </button>
            </div>
            <p v-if="usernameError" class="mt-1 text-xs text-red-500">{{ usernameError }}</p>
          </div>
          <!-- РЕЖИМ ПРОСМОТРА USERNAME -->
          <div v-else class="flex items-center justify-center gap-2">
            <button
              @click="copyUsername"
              class="text-gray-400 transition hover:text-blue-400"
              title="Копировать username"
            >
              <svg class="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  stroke-width="2"
                  d="M8 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-1M8 5a2 2 0 002 2h2a2 2 0 002-2M8 5a2 2 0 012-2h2a2 2 0 012 2m0 0h2a2 2 0 012 2v3m2 4H10m0 0l3-3m-3 3l3 3"
                />
              </svg>
            </button>
            <p class="text-lg text-gray-900 dark:text-white">@{{ userStore.user.userName }}</p>
            <button
              @click="startEditUsername"
              class="text-gray-400 transition hover:text-blue-500"
              title="Редактировать username"
            >
              <svg class="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  stroke-width="2"
                  d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"
                />
              </svg>
            </button>
          </div>
        </div>

        <!-- Дополнительная информация -->
        <div class="mt-4 px-6 text-center">
          <p class="mt-1 text-sm text-gray-400 dark:text-gray-500">
            Зарегистрирован: {{ formatDate(userStore.user?.createdAt?.toString()) }}
          </p>
        </div>
      </div>

      <!-- Кнопка выхода и удаления аккаунта -->
      <div class="flex justify-between gap-3 px-6 pb-6">
        <!-- Кнопка выхода -->
        <button
          @click="confirmLogout"
          class="flex min-w-[100px] flex-shrink-0 items-center justify-center gap-2 rounded-xl px-3
            py-1.5 text-sm font-medium text-gray-600 transition-colors hover:text-gray-800
            dark:text-red-400 dark:hover:text-red-300"
        >
          <svg class="h-5 w-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-width="2"
              d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"
            />
          </svg>
          <span class="leading-none">Выйти</span>
        </button>

        <!-- Кнопка удалить аккаунт -->
        <button
          @click="confirmDeleteAccount"
          class="flex min-w-[100px] flex-shrink-0 items-center justify-center gap-2 rounded-xl px-3
            py-1.5 text-sm font-medium text-red-600 transition-colors hover:bg-red-50
            hover:text-red-700 dark:text-red-500 dark:hover:bg-red-900/20 dark:hover:text-red-400"
        >
          <svg class="h-5 w-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-width="2"
              d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
            />
          </svg>
          <span class="leading-none">Удалить</span>
        </button>
      </div>
    </div>

    <!-- Состояние загрузки – спиннер внутри аватара -->
    <div
      v-else-if="!userStore.isInitialized || userStore.loading"
      class="w-full max-w-sm overflow-hidden rounded-3xl bg-white shadow-2xl dark:bg-gray-900"
    >
      <div
        class="bg-gradient-to-b from-blue-50 to-white pt-8 pb-4 dark:from-gray-800 dark:to-gray-900"
      >
        <div class="flex justify-center">
          <div class="relative">
            <div
              class="flex h-40 w-40 items-center justify-center rounded-full bg-gray-200 shadow-xl
                ring-4 ring-white dark:bg-gray-700 dark:ring-gray-800"
            >
              <div
                class="h-8 w-8 animate-spin rounded-full border-4 border-blue-500
                  border-t-transparent"
              ></div>
            </div>
          </div>
        </div>
        <div class="mt-4 px-6 text-center">
          <div class="mx-auto mb-2 h-6 w-32 rounded bg-gray-200 dark:bg-gray-700"></div>
          <div class="mx-auto h-4 w-40 rounded bg-gray-200 dark:bg-gray-700"></div>
        </div>
      </div>
      <div class="px-6 pb-6">
        <div class="mb-3 h-10 rounded-xl bg-gray-200 dark:bg-gray-700"></div>
        <div class="h-10 rounded-xl bg-gray-200 dark:bg-gray-700"></div>
      </div>
    </div>

    <!-- Не авторизован -->
    <div v-else class="w-full max-w-sm rounded-3xl bg-white p-8 shadow-2xl dark:bg-gray-900">
      <div class="text-center">
        <div class="mb-4 text-6xl text-gray-400 dark:text-gray-500">👤</div>
        <p class="mb-4 text-gray-500 dark:text-gray-400">Вы не авторизованы</p>
        <button
          @click="goToLogin"
          class="rounded-xl bg-blue-500 px-4 py-2 text-white transition-colors hover:bg-blue-600"
        >
          Войти
        </button>
      </div>
    </div>

    <!-- Toast уведомление -->
    <Transition
      enter-active-class="transition ease-out duration-200"
      enter-from-class="opacity-0 transform translate-y-2"
      enter-to-class="opacity-100 transform translate-y-0"
      leave-active-class="transition ease-in duration-150"
      leave-from-class="opacity-100 transform translate-y-0"
      leave-to-class="opacity-0 transform translate-y-2"
    >
      <div
        v-if="showToast"
        class="fixed bottom-4 left-1/2 z-50 -translate-x-1/2 transform rounded-lg bg-gray-800 px-4
          py-2 text-sm text-white shadow-lg"
      >
        Скопировано! 📋
      </div>
    </Transition>

    <!-- Модальное окно подтверждения выхода -->
    <ConfirmDialog
      v-model="showLogoutConfirm"
      title="Выйти из аккаунта?"
      description="Вы уверены, что хотите выйти? Вам потребуется снова войти, чтобы продолжить."
      confirm-text="Выйти"
      confirm-button-class="bg-red-600 hover:bg-red-700"
      @confirm="proceedLogout"
    />

    <!-- Модальное окно подтверждения удаления аккаунта -->
    <ConfirmDialog
      v-model="showDeleteConfirm"
      title="Удалить аккаунт?"
      description="Это действие необратимо. Все ваши данные, сообщения и файлы будут навсегда удалены. Вы уверены, что хотите продолжить?"
      confirm-text="Удалить"
      confirm-button-class="bg-red-700 hover:bg-red-800"
      @confirm="proceedDeleteAccount"
    />

    <!-- Скрытый input для выбора файла -->
    <input
      ref="fileInput"
      type="file"
      accept="image/jpeg,image/png,image/webp"
      class="hidden"
      @change="handleFileSelect"
    />
  </div>

  <!-- Модалка для просмотра аватара -->
  <AvatarPreviewModal
    :visible="isImageModalOpen"
    :image-url="avatarUrl || ''"
    :alt="userStore.fullName || 'Аватар пользователя'"
    @close="closeImageModal"
    @error="console.error('Ошибка загрузки аватара')"
  />
</template>

<script setup lang="ts">
import { ref, computed } from 'vue';
import { useUserStore } from '@/stores/userStore';
import { useRouter } from 'vue-router';
import { compressImageIfNeeded } from '@/services/business/ImageCompressor';
import { getAvatarGradient, getInitialsFromName } from '@/utils/avatarGradient';
import AvatarPreviewModal from '@/components/modals/AvatarPreviewModal.vue';
import ConfirmDialog from '@/components/ui/ConfirmDialog.vue';
import type { ApiError } from '@/services/http/HttpClient';

// MARK: - Setup

const userStore = useUserStore();
const router = useRouter();

// MARK: - UI State

const showToast = ref(false);
const showLogoutConfirm = ref(false);
const showDeleteConfirm = ref(false);
const isUploading = ref(false);
const fileInput = ref<HTMLInputElement | null>(null);
const avatarKey = ref(0);

// MARK: - Editing State

const editingName = ref(false);
const editingUsername = ref(false);
const editFirstName = ref('');
const editLastName = ref('');
const editUsername = ref('');
const isSaving = ref(false);
const usernameError = ref('');

// MARK: - Computed

const isOnline = computed(() => {
  const userId = userStore.user?.id;
  if (!userId) return false;
  return userStore.getUserStatus(userId) === 'ONLINE';
});

const avatarUrl = computed(() => userStore.user?.avatarUrl || null);

const avatarGradientClass = computed(() => {
  if (avatarUrl.value) return '';
  const userId = userStore.user?.id;
  if (userId) return getAvatarGradient(userId);
  return 'bg-gradient-to-br from-gray-500 to-gray-700';
});

const avatarInitials = computed(() => {
  const user = userStore.user;
  if (!user) return '?';
  const fullName = userStore.fullName || user.userName || '';
  return getInitialsFromName(fullName);
});

// MARK: - Avatar

const triggerFileInput = () => {
  fileInput.value?.click();
};

const handleFileSelect = async (event: Event) => {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;

  const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
  if (!allowedTypes.includes(file.type)) {
    alert('Неподдерживаемый формат. Используйте JPEG, PNG или WEBP.');
    input.value = '';
    return;
  }

  isUploading.value = true;
  try {
    const compressedFile = await compressImageIfNeeded(file, 2, 2400, 2400);
    await userStore.uploadAvatar(compressedFile);
    avatarKey.value++;
  } catch (error) {
    console.error('Ошибка загрузки аватара:', error);
    alert('Не удалось загрузить аватар. Попробуйте позже.');
  } finally {
    isUploading.value = false;
    input.value = '';
  }
};

const isImageModalOpen = ref(false);

const openImageModal = () => {
  if (avatarUrl.value) isImageModalOpen.value = true;
};

const closeImageModal = () => {
  isImageModalOpen.value = false;
};

// MARK: - Name Editing

const startEditName = () => {
  if (editingUsername.value) cancelEditUsername();
  editFirstName.value = userStore.user?.firstName || '';
  editLastName.value = userStore.user?.lastName || '';
  editingName.value = true;
};

const cancelEditName = () => {
  editingName.value = false;
  editFirstName.value = '';
  editLastName.value = '';
};

const saveName = async () => {
  const firstName = editFirstName.value.trim();
  if (!firstName) {
    alert('Имя не может быть пустым');
    return;
  }
  isSaving.value = true;
  try {
    const lastName = editLastName.value.trim();
    await userStore.updateUser({
      firstName,
      lastName: lastName === '' ? null : lastName,
    });
    editingName.value = false;
  } catch (error) {
    console.error('Ошибка сохранения имени:', error);
    alert('Не удалось сохранить имя. Попробуйте позже.');
  } finally {
    isSaving.value = false;
  }
};

// MARK: - Username Editing

const startEditUsername = () => {
  editUsername.value = userStore.user?.userName || '';
  usernameError.value = '';
  editingUsername.value = true;
};

const cancelEditUsername = () => {
  editingUsername.value = false;
  editUsername.value = '';
  usernameError.value = '';
};

const saveUsername = async () => {
  const newUsername = editUsername.value.trim();
  if (!newUsername) {
    usernameError.value = 'Имя пользователя не может быть пустым';
    return;
  }
  if (!/^[a-zA-Z0-9_]{3,20}$/.test(newUsername)) {
    usernameError.value = 'Только латиница, цифры и _, 3–20 символов';
    return;
  }
  isSaving.value = true;
  usernameError.value = '';
  try {
    await userStore.updateUser({ userName: newUsername });
    editingUsername.value = false;
  } catch (error) {
    const apiError = error as ApiError;

    if (apiError.status === 409 || apiError.data?.code === 'CONFLICT') {
      usernameError.value = 'Имя пользователя уже занято';
    } else {
      usernameError.value =
        apiError.data?.message || apiError.data?.error || 'Ошибка сервера. Попробуйте позже.';
    }
    console.error(error);
  } finally {
    isSaving.value = false; // ← вот это и потерялось
  }
};

// MARK: - Copy Username

const copyUsername = async () => {
  const username = userStore.user?.userName;
  if (!username) return;

  try {
    await navigator.clipboard.writeText(username);
    showToast.value = true;
    setTimeout(() => (showToast.value = false), 2000);
  } catch {
    const textArea = document.createElement('textarea');
    textArea.value = username;
    textArea.style.position = 'fixed';
    textArea.style.top = '-9999px';
    textArea.style.left = '-9999px';
    textArea.style.width = '1px';
    textArea.style.height = '1px';
    document.body.appendChild(textArea);
    textArea.focus();
    textArea.select();

    try {
      const successful = document.execCommand('copy');
      document.body.removeChild(textArea);
      if (successful) {
        showToast.value = true;
        setTimeout(() => (showToast.value = false), 2000);
      } else {
        alert('Не удалось скопировать. Попробуйте вручную.');
      }
    } catch {
      document.body.removeChild(textArea);
      alert('Не удалось скопировать. Попробуйте вручную.');
    }
  }
};

// MARK: - Logout

const confirmLogout = () => {
  showLogoutConfirm.value = true;
};

const closeLogoutConfirm = () => {
  showLogoutConfirm.value = false;
};

const proceedLogout = () => {
  userStore.logout();
  router.push('/login');
  closeLogoutConfirm();
};

// MARK: - Delete Account

const confirmDeleteAccount = () => {
  showDeleteConfirm.value = true;
};

const proceedDeleteAccount = async () => {
  try {
    await userStore.deleteAccount();
    userStore.clearSession();
    router.push('/login');
  } catch (error) {
    console.error('Ошибка удаления аккаунта:', error);
    alert('Не удалось удалить аккаунт. Попробуйте позже.');
  } finally {
    showDeleteConfirm.value = false;
  }
};

// MARK: - Navigation & Formatting

const goToLogin = () => {
  router.push('/login');
};

const formatDate = (dateString?: string) => {
  if (!dateString) return '—';
  const date = new Date(dateString);
  return date.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' });
};
</script>
