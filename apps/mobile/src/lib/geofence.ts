import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { api } from './api';

export const GEOFENCE_TASK = 'hris-geofence';

// Device triggers ENTER/EXIT; the SERVER decides whether a reminder is due
// (reminders 2 & 3 in hris.md). No automatic punch (decision A8).
TaskManager.defineTask<{ eventType: Location.GeofencingEventType; region: { identifier: string } }>(
  GEOFENCE_TASK,
  async ({ data, error }) => {
    if (error || !data) return;
    const tipe = data.eventType === Location.GeofencingEventType.Enter ? 'ENTER' : 'EXIT';
    try {
      await api().post('/hris/geofence-events', {
        lokasi_id: data.region.identifier,
        tipe,
      });
    } catch {
      // Best effort: the next scheduler run still sends time-based reminders.
    }
  },
);

export async function mulaiGeofence(
  lokasi: Array<{ id: string; lat: number; lng: number; radius_m: number }>,
): Promise<void> {
  const { status } = await Location.requestBackgroundPermissionsAsync();
  if (status !== 'granted') {
    throw new Error('Izin lokasi "Selalu" dibutuhkan agar pengingat masuk/keluar area bisa muncul.');
  }
  const aktif = lokasi.filter((l) => l.radius_m >= 30).slice(0, 20); // OS limit
  if (aktif.length === 0) return;
  const sudah = await Location.hasStartedGeofencingAsync(GEOFENCE_TASK).catch(() => false);
  if (sudah) await Location.stopGeofencingAsync(GEOFENCE_TASK);
  await Location.startGeofencingAsync(
    GEOFENCE_TASK,
    aktif.map((l) => ({
      identifier: l.id,
      latitude: l.lat,
      longitude: l.lng,
      radius: Math.min(Math.max(l.radius_m, 30), 2000),
      notifyOnEnter: true,
      notifyOnExit: true,
    })),
  );
}

export async function hentikanGeofence(): Promise<void> {
  const sudah = await Location.hasStartedGeofencingAsync(GEOFENCE_TASK).catch(() => false);
  if (sudah) await Location.stopGeofencingAsync(GEOFENCE_TASK);
}
