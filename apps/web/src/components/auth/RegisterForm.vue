<template>
  <form @submit.prevent="handleRegister" class="space-y-4" novalidate>
    <!-- Имя пользователя -->
    <div class="space-y-1">
      <label for="reg-username" class="block text-lg font-medium text-gray-700 dark:text-gray-300">
        Имя пользователя *
      </label>
      <div class="relative">
        <input
          id="reg-username"
          v-model="form.userName"
          type="text"
          placeholder="ivan123"
          class="peer w-full rounded-md border px-3 py-2 transition-colors focus:ring-2
            focus:ring-blue-500 focus:outline-none dark:bg-gray-700 dark:text-white"
          :class="[
            errors.username
              ? 'border-red-500 focus:ring-red-500'
              : 'border-gray-300 focus:border-blue-500 dark:border-gray-600',
          ]"
        />
        <div
          class="pointer-events-none absolute top-full left-0 z-10 mt-1 rounded bg-gray-800 px-2
            py-1 text-xs text-white opacity-0 shadow-lg transition-opacity peer-focus:opacity-100
            dark:bg-gray-900"
        >
          Только латинские буквы (a-z), цифры (0-9), точки, дефисы, подчёркивания
        </div>
      </div>
      <span v-if="errors.username" class="block text-sm text-red-500">{{ errors.username }}</span>
    </div>

    <!-- Пароль -->
    <div class="space-y-1">
      <label for="reg-password" class="block text-lg font-medium text-gray-700 dark:text-gray-300">
        Пароль *
      </label>
      <div class="relative">
        <input
          id="reg-password"
          v-model="form.password"
          type="password"
          placeholder="******"
          class="peer w-full rounded-md border px-3 py-2 transition-colors focus:ring-2
            focus:ring-blue-500 focus:outline-none dark:bg-gray-700 dark:text-white"
          :class="[
            errors.password
              ? 'border-red-500 focus:ring-red-500'
              : 'border-gray-300 focus:border-blue-500 dark:border-gray-600',
          ]"
        />
        <div
          class="pointer-events-none absolute top-full left-0 z-10 mt-1 rounded bg-gray-800 px-2
            py-1 text-xs text-white opacity-0 shadow-lg transition-opacity peer-focus:opacity-100
            dark:bg-gray-900"
        >
          Минимум 8 символов
        </div>
      </div>
      <span v-if="errors.password" class="block text-sm text-red-500">{{ errors.password }}</span>
    </div>

    <!-- Подтверждение пароля -->
    <div class="space-y-1">
      <label
        for="confirm-password"
        class="block text-lg font-medium text-gray-700 dark:text-gray-300"
      >
        Подтверждение пароля *
      </label>
      <div class="relative">
        <input
          id="confirm-password"
          v-model="form.confirmPassword"
          type="password"
          placeholder="******"
          class="peer w-full rounded-md border px-3 py-2 transition-colors focus:ring-2
            focus:ring-blue-500 focus:outline-none dark:bg-gray-700 dark:text-white"
          :class="[
            errors.confirmPassword
              ? 'border-red-500 focus:ring-red-500'
              : 'border-gray-300 focus:border-blue-500 dark:border-gray-600',
          ]"
        />
        <div
          class="pointer-events-none absolute top-full left-0 z-10 mt-1 rounded bg-gray-800 px-2
            py-1 text-xs text-white opacity-0 shadow-lg transition-opacity peer-focus:opacity-100
            dark:bg-gray-900"
        >
          Должен совпадать с паролем
        </div>
      </div>
      <span v-if="errors.confirmPassword" class="block text-sm text-red-500">{{
        errors.confirmPassword
      }}</span>
    </div>

    <!-- Имя (обязательное) -->
    <div class="space-y-1">
      <label for="firstName" class="block text-lg font-medium text-gray-700 dark:text-gray-300">
        Имя *
      </label>
      <input
        id="firstName"
        v-model="form.firstName"
        type="text"
        placeholder="Иван"
        aria-required="true"
        :aria-invalid="!!errors.firstName"
        aria-describedby="firstName-error"
        class="w-full rounded-md border px-3 py-2 transition-colors focus:ring-2 focus:outline-none
          dark:bg-gray-700 dark:text-white"
        :class="[
          errors.firstName
            ? 'border-red-500 focus:ring-red-500'
            : 'border-gray-300 focus:border-blue-500 focus:ring-blue-500 dark:border-gray-600',
        ]"
      />
      <span v-if="errors.firstName" id="firstName-error" class="block text-sm text-red-500">{{
        errors.firstName
      }}</span>
    </div>

    <!-- Фамилия (опционально) -->
    <div class="space-y-1">
      <label for="lastName" class="block text-lg font-medium text-gray-700 dark:text-gray-300">
        Фамилия (опционально)
      </label>
      <input
        id="lastName"
        v-model="form.lastName"
        type="text"
        placeholder="Иванов"
        class="w-full rounded-md border border-gray-300 px-3 py-2 transition-colors focus:ring-2
          focus:ring-blue-500 focus:outline-none dark:border-gray-600 dark:bg-gray-700
          dark:text-white"
      />
    </div>

    <button
      type="submit"
      :disabled="isLoading"
      class="w-full rounded-md bg-blue-600 py-2 text-lg font-medium text-white transition-colors
        hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-blue-400"
    >
      {{ isLoading ? 'Регистрация...' : 'Зарегистрироваться' }}
    </button>

    <div
      v-if="submitErrors.length > 0"
      class="flex rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-600
        dark:border-red-800 dark:bg-red-900/20 dark:text-red-400"
    >
      <ul class="w-full list-outside list-disc space-y-1 pl-5 text-left">
        <li v-for="(error, index) in submitErrors" :key="index" class="error-item">
          {{ error }}
        </li>
      </ul>
    </div>
  </form>
</template>

<script setup lang="ts">
import { reactive, ref, onMounted, computed } from 'vue';
import { useUserStore } from '@/stores/userStore';
import type { RegisterRequest } from '@/types/index';
import { useRoute, useRouter } from 'vue-router';

const route = useRoute();
const router = useRouter();
const userStore = useUserStore();

const form = reactive<RegisterRequest & { confirmPassword: string }>({
  userName: '',
  password: '',
  confirmPassword: '',
  firstName: '',
  lastName: '',
  invitationToken: '',
});

const invitationTokenFromUrl = computed(() => {
  const token = route.query.invitationToken;
  return typeof token === 'string' ? token : null;
});

onMounted(() => {
  if (invitationTokenFromUrl.value) {
    form.invitationToken = invitationTokenFromUrl.value;
  }
});

const errors = reactive({
  username: '',
  password: '',
  confirmPassword: '',
  firstName: '',
});
const isLoading = ref(false);
const submitErrors = ref<string[]>([]);

const validate = () => {
  let isValid = true;
  errors.username = '';
  errors.password = '';
  errors.confirmPassword = '';
  errors.firstName = '';

  const trimmedUserName = form.userName?.trim() ?? '';
  if (!trimmedUserName) {
    errors.username = 'Имя пользователя обязательно';
    isValid = false;
  } else if (trimmedUserName.length < 3) {
    errors.username = 'Имя пользователя должно быть не менее 3 символов';
    isValid = false;
  }

  if (!form.password) {
    errors.password = 'Пароль обязателен';
    isValid = false;
  } else if (form.password.length < 8) {
    errors.password = 'Пароль должен быть не менее 8 символов';
    isValid = false;
  }

  if (form.password !== form.confirmPassword) {
    errors.confirmPassword = 'Пароли не совпадают';
    isValid = false;
  }

  if (!form.firstName?.trim()) {
    errors.firstName = 'Имя обязательно';
    isValid = false;
  }

  return isValid;
};

const handleRegister = async () => {
  if (!validate()) return;

  isLoading.value = true;
  submitErrors.value = [];

  const trimmedFirstName = form.firstName?.trim() ?? '';
  const trimmedLastName = form.lastName?.trim();

  try {
    await userStore.register({
      userName: form.userName.trim(),
      password: form.password,
      firstName: trimmedFirstName,
      lastName: trimmedLastName || undefined,
      invitationToken: form.invitationToken,
    });

    router.push({ name: 'home' });
  } catch (error: any) {
    const serverErrors = error?.data?.errors;

    if (serverErrors && typeof serverErrors === 'object') {
      const errorMessages: string[] = [];
      if (serverErrors.userName) errorMessages.push(serverErrors.userName);
      if (serverErrors.password) errorMessages.push(serverErrors.password);
      if (serverErrors.firstName) errorMessages.push(serverErrors.firstName);
      if (serverErrors.lastName) errorMessages.push(serverErrors.lastName);
      if (serverErrors.invitationToken) errorMessages.push(serverErrors.invitationToken);
      if (errorMessages.length > 0) {
        submitErrors.value = errorMessages;
      } else {
        submitErrors.value = ['Ошибка регистрации'];
      }
    } else {
      submitErrors.value = [error?.data?.error || error?.data?.message || 'Ошибка регистрации'];
    }
  } finally {
    isLoading.value = false;
  }
};
</script>
