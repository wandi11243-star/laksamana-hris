import { useRef, useState } from 'react';
import { View, Text, Pressable, ActivityIndicator, Alert } from 'react-native';
import type { Camera as KameraNative } from 'react-native-vision-camera';
import { ApiError, pesanError } from '@laksamana/api';
import { api } from '../../src/lib/api';
import { FACE_MODEL, assertDescriptor, embedFace } from '../../src/lib/face';
import { siapkanFoto } from '../../src/lib/photo';
import WajahCamera from '../../src/ui/WajahCamera';
import { styles } from '../../src/ui/styles';

// Flow (hris.md A3): consent -> front camera single shot -> YuNet detect
// (exactly one face) + SFace embed on-device -> POST /hris/faces/me:
// {descriptor: number[], model, consent: true, foto: base64 JPEG}.
// Needs a development build (native camera + ONNX Runtime modules).
export default function DaftarWajah() {
  const [setuju, setSetuju] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const kameraRef = useRef<KameraNative | null>(null);

  async function simpan() {
    if (!kameraRef.current) return;
    setBusy(true);
    try {
      const foto = await kameraRef.current.takePhoto({ flash: 'off' });
      const uri = foto.path.startsWith('file://') ? foto.path : `file://${foto.path}`;
      const descriptor = await embedFace(uri);
      assertDescriptor(descriptor);
      const fotoBase64 = await siapkanFoto(uri);
      await api().post('/hris/faces/me', {
        descriptor,
        model: FACE_MODEL,
        consent: true,
        foto: fotoBase64,
      });
      setDone(true);
    } catch (e) {
      const msg =
        e instanceof ApiError
          ? pesanError(e.code, e.message)
          : e instanceof Error
            ? e.message
            : 'Gagal menyimpan wajah.';
      Alert.alert('Daftar wajah', msg);
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <View style={styles.center}>
        <Text style={styles.title}>Wajah terdaftar</Text>
        <Text style={styles.subtitle}>Kamu bisa absen dengan verifikasi wajah.</Text>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <Text style={styles.title}>Daftar wajah</Text>
      <Text style={styles.subtitle}>
        Foto wajahmu disimpan privat dan hanya dipakai untuk verifikasi absen. Pendaftaran ulang
        hanya bisa dibuka oleh HR.
      </Text>
      <Pressable
        style={styles.card}
        onPress={() => setSetuju((s) => !s)}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: setuju }}>
        <Text>{setuju ? '[x]' : '[ ]'} Saya setuju wajah saya dipakai untuk absen</Text>
      </Pressable>
      <WajahCamera active={!busy && !done} kameraRef={kameraRef} />
      <Text style={styles.subtitle}>Posisikan satu wajah di bingkai kamera.</Text>
      <Pressable
        style={[styles.button, !setuju && { opacity: 0.5 }]}
        disabled={!setuju || busy}
        onPress={simpan}>
        {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Ambil & simpan</Text>}
      </Pressable>
    </View>
  );
}
