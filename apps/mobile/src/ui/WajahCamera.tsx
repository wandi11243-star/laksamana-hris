import { useEffect, type RefObject } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  useCameraDevice,
  useCameraPermission,
  type Camera as KameraNative,
  type Frame,
} from 'react-native-vision-camera';
import {
  Camera,
  type Face,
  type FrameFaceDetectionOptions,
} from 'react-native-vision-camera-face-detector';

// Front camera + on-device face detection (ML Kit on Android, Apple Vision
// on iOS via react-native-vision-camera-face-detector, MIT). Bounds arrive
// in frame pixels (autoMode off); photo.ts scales them to photo pixels.
// Requires a development build — native modules do not run in Expo Go.
export interface Bingkai {
  lebar: number;
  tinggi: number;
}

interface Props {
  active: boolean;
  kameraRef: RefObject<KameraNative | null>;
  onDeteksi: (wajah: Face[], bingkai: Bingkai) => void;
}

const DETEKSI: FrameFaceDetectionOptions = {
  cameraFacing: 'front',
  performanceMode: 'accurate',
  landmarkMode: 'all',
  autoMode: false,
};

export default function WajahCamera({ active, kameraRef, onDeteksi }: Props) {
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
      <Camera
        ref={kameraRef}
        style={StyleSheet.absoluteFill}
        device={device}
        isActive={active}
        photo
        faceDetectionOptions={DETEKSI}
        faceDetectionCallback={(faces: Face[], frame: Frame) =>
          onDeteksi(faces, { lebar: frame.width, tinggi: frame.height })
        }
      />
    </View>
  );
}

const gaya = StyleSheet.create({
  bingkai: { height: 320, borderRadius: 12, overflow: 'hidden', backgroundColor: '#000' },
  kartu: { padding: 16, backgroundColor: '#fff', borderRadius: 12, marginTop: 12 },
  tombol: { backgroundColor: '#0f3d2e', borderRadius: 8, padding: 12, marginTop: 12 },
  tombolTeks: { color: '#fff', textAlign: 'center', fontWeight: '600' },
});
