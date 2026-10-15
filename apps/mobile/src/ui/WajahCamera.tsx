import { useEffect, type RefObject } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Camera, useCameraDevice, useCameraPermission, type Camera as KameraNative } from 'react-native-vision-camera';

// Front camera preview + single-shot capture. Detection runs on the taken
// photo (YuNet, one shot — memory-safe), not on live frames, so no frame
// processor or detector plugin is needed. Requires a development build.
export default function WajahCamera({
  active,
  kameraRef,
}: {
  active: boolean;
  kameraRef: RefObject<KameraNative | null>;
}) {
  const device = useCameraDevice('front');
  const { hasPermission, requestPermission } = useCameraPermission();

  useEffect(() => {
    if (!hasPermission) void requestPermission();
  }, [hasPermission, requestPermission]);

  if (!hasPermission) {
    return (
      <View style={gaya.kartu}>
        <Text>Izin kamera belum diberikan.</Text>
        <Pressable style={gaya.tombol} onPress={() => void requestPermission()}>
          <Text style={gaya.tombolTeks}>Minta izin kamera</Text>
        </Pressable>
      </View>
    );
  }
  if (!device) {
    return (
      <View style={gaya.kartu}>
        <Text>Kamera depan tidak ditemukan di perangkat ini.</Text>
      </View>
    );
  }

  return (
    <View style={gaya.bingkai}>
      <Camera ref={kameraRef} style={StyleSheet.absoluteFill} device={device} isActive={active} photo />
    </View>
  );
}

const gaya = StyleSheet.create({
  bingkai: { height: 320, borderRadius: 12, overflow: 'hidden', backgroundColor: '#000' },
  kartu: { padding: 16, backgroundColor: '#fff', borderRadius: 12, marginTop: 12 },
  tombol: { backgroundColor: '#0f3d2e', borderRadius: 8, padding: 12, marginTop: 12 },
  tombolTeks: { color: '#fff', textAlign: 'center', fontWeight: '600' },
});
