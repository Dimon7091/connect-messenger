<template>
  <div
    @click="handleClick"
    class="flex cursor-pointer items-center gap-4 rounded-lg p-3 transition hover:bg-gray-50
      dark:hover:bg-gray-800"
  >
    <!-- Аватар с индикатором статуса -->
    <div class="relative shrink-0">
      <div
        :class="[
          `flex h-14 w-14 items-center justify-center rounded-full text-xl font-bold text-white
          uppercase shadow-xl`,
          avatarGradientClass,
        ]"
      >
        <img
          v-if="avatarUrl"
          :src="avatarUrl"
          class="h-full w-full rounded-full object-cover"
          alt="avatar"
        />
        <span v-else>{{ initials }}</span>
      </div>
    </div>

    <div class="min-w-0 flex-1 border-b border-b-gray-200 pb-3 dark:border-b-gray-700">
      <!-- Полное имя -->
      <h3 class="truncate text-xl font-medium text-black dark:text-white">
        {{ displayName }}
      </h3>
      <!-- Статус (онлайн/офлайн) -->
      <div></div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import type { User } from '@messenger/shared-schema';
import { getAvatarGradient, getInitialsFromName } from '@/utils/avatarGradient';

const props = defineProps<{
  user: User;
}>();

const emit = defineEmits<{
  click: [user: User];
}>();

// Отображаемое имя (приоритет: firstName + lastName, firstName, userName)
const displayName = computed(() => {
  const firstName = props.user.firstName;
  const lastName = props.user?.lastName;
  if (firstName && lastName) return `${firstName} ${lastName}`;
  if (firstName) return firstName;
  return props.user.userName;
});

// Ссылка на аватар (предпочтительно миниатюра, затем оригинал)
const avatarUrl = computed(() => props.user.avatarThumbUrl || null);

// Градиент для аватара (если нет картинки)
const avatarGradientClass = computed(() => {
  if (avatarUrl.value) return '';
  return getAvatarGradient(props.user.id);
});

// Инициалы (через утилиту)
const initials = computed(() => {
  const firstName = props.user.firstName;
  const lastName = props.user?.lastName;
  let name = '';
  if (firstName && lastName) name = `${firstName} ${lastName}`;
  else if (firstName) name = firstName;
  else name = props.user.userName;
  return getInitialsFromName(name);
});

const handleClick = () => {
  emit('click', props.user);
};
</script>
