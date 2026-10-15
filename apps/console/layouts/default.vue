<template>
  <div class="min-h-screen bg-[#faf8f2] text-[#1d1d1b]">
    <header class="border-b border-[#e2ddd0] bg-white">
      <div class="mx-auto flex max-w-6xl items-center gap-6 px-4 py-3">
        <span class="font-bold text-[#0f3d2e]">HRIS Laksamana Muda</span>
        <nav class="flex flex-wrap gap-4 text-sm">
          <NuxtLink v-for="m in menu" :key="m.to" :to="m.to">{{ m.label }}</NuxtLink>
        </nav>
        <button class="ml-auto text-sm underline" @click="keluar">Keluar</button>
      </div>
    </header>
    <main class="mx-auto max-w-6xl px-4 py-6">
      <slot />
    </main>
  </div>
</template>

<script setup lang="ts">
// Menu follows Akses/Lingkup: HR sees everything, Kepala Divisi sees the
// queue + team pages only. Role comes from the login payload / me endpoint.
const auth = useAuth();
const menu = computed(() => {
  const base = [
    { to: '/antrean', label: 'Antrean Absen' },
    { to: '/pengajuan', label: 'Pengajuan' },
    { to: '/rekap', label: 'Rekap Kehadiran' },
  ];
  if (auth.isHr.value) {
    base.push(
      { to: '/kalender', label: 'Kalender' },
      { to: '/saldo', label: 'Saldo' },
      { to: '/wajah', label: 'Wajah Terdaftar' },
      { to: '/lokasi', label: 'Lokasi Absen' },
      { to: '/pengaturan', label: 'Pengaturan' },
      { to: '/uang-makan', label: 'Uang Makan' },
      { to: '/disiplin', label: 'Disiplin' },
      { to: '/kpi', label: 'KPI Tim' },
      { to: '/penilaian', label: 'Penilaian' },
      { to: '/skor', label: 'Skor' },
      { to: '/rekrutmen', label: 'Rekrutmen' },
      { to: '/tiket', label: 'Tiket' },
      { to: '/onboarding', label: 'Onboarding' },
    );
  } else {
    base.push(
      { to: '/kpi', label: 'KPI Tim' },
      { to: '/penilaian', label: 'Penilaian' },
    );
  }
  return base;
});

async function keluar() {
  await auth.logout();
  await navigateTo('/login');
}
</script>
