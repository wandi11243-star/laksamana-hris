import { Tabs } from 'expo-router';

export default function AppTabs() {
  return (
    <Tabs screenOptions={{ headerShown: true }}>
      <Tabs.Screen name="index" options={{ title: 'Beranda' }} />
      <Tabs.Screen name="absen" options={{ title: 'Absen' }} />
      <Tabs.Screen name="riwayat" options={{ title: 'Riwayat' }} />
      <Tabs.Screen name="pengajuan" options={{ title: 'Cuti' }} />
      <Tabs.Screen name="kalender" options={{ title: 'Libur' }} />
      <Tabs.Screen name="skor" options={{ title: 'Skor' }} />
      <Tabs.Screen name="tiket" options={{ title: 'Tiket' }} />
      <Tabs.Screen name="onboarding" options={{ title: 'Adaptasi' }} />
      <Tabs.Screen name="profil" options={{ title: 'Profil' }} />
      <Tabs.Screen name="daftar-wajah" options={{ title: 'Daftar Wajah', href: null }} />
    </Tabs>
  );
}
