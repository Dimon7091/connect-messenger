<template>
  <div id="app" class="w-full">
    <main class="mx-auto w-7xl">
      <router-view />
    </main>
    <ToastContainer />
  </div>
</template>

<script setup lang="ts">
import ToastContainer from '@/components/ui/ToastContainer.vue';
</script>
