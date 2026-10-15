import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import { router } from 'expo-router';
import { api } from './api';

// Foreground presentation: show the banner, no sound (crew decide).
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

export async function siapkanPush(): Promise<void> {
  if (!Device.isDevice) return; // Push needs hardware, not simulator.
  const { status: ada } = await Notifications.getPermissionsAsync();
  const { status } = ada === 'granted' ? { status: ada } : await Notifications.requestPermissionsAsync();
  if (status !== 'granted') return;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('pengingat', {
      name: 'Pengingat absen',
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }
  const token = (await Notifications.getExpoPushTokenAsync()).data;
  await api().post('/hris/devices', {
    token_expo: token,
    platform: Platform.OS,
  });
}

// Deep link: payload carries {layar} e.g. 'pengajuan', 'antrean' handled by console.
export function pasangDeepLink(): void {
  Notifications.addNotificationResponseReceivedListener((res) => {
    const layar = (res.notification.request.content.data as { layar?: string } | undefined)?.layar;
    if (layar === 'pengajuan') router.push('/(app)/pengajuan');
    else if (layar === 'skor') router.push('/(app)/skor');
    else router.push('/(app)');
  });
}
