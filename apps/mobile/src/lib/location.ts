import * as Location from 'expo-location';

// High-accuracy foreground fix; the accuracy + mock flag ride along as signals.
export interface Fix {
  lat: number;
  lng: number;
  akurasi: number;
  mock: boolean;
}

export async function ambilPosisi(): Promise<Fix> {
  const { status } = await Location.requestForegroundPermissionsAsync();
  if (status !== 'granted') throw new Error('Izin lokasi belum diberikan.');
  const pos = await Location.getCurrentPositionAsync({
    accuracy: Location.Accuracy.Highest,
  });
  return {
    lat: pos.coords.latitude,
    lng: pos.coords.longitude,
    akurasi: pos.coords.accuracy ?? 999,
    mock: pos.mocked ?? false,
  };
}

// Haversine in metres; mirrors server PunchRules (0,0 is ignored server-side).
export function jarakMeter(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const R = 6371_000;
  const dLat = ((bLat - aLat) * Math.PI) / 180;
  const dLng = ((bLng - aLng) * Math.PI) / 180;
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((aLat * Math.PI) / 180) * Math.cos((bLat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}
