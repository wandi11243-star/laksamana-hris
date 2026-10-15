import { useState } from 'react';
import { View, Text, Pressable, ActivityIndicator, Alert } from 'react-native';
import { ApiError, pesanError } from '@laksamana/api';
import { api } from '../../src/lib/api';
import { FACE_MODEL } from '../../src/lib/face';
import { styles } from '../../src/ui/styles';

// Flow: consent checkbox -> front camera capture (VisionCamera) ->
// embed on-device -> POST /hris/faces/me. Camera + TFLite wiring is
// marked TODO until the dev build runs on hardware.
export default function DaftarWajah() {
  const [setuju, setSetuju] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  async function simpan() {
    setBusy(true);
    try {
      // TODO(dev-build): capture via VisionCamera, embed via fast-tflite,
      // compress photo + strip EXIF GPS, then post FormData below.
      const form = new FormData();
      form.append('model', FACE_MODEL);
      form.append('descriptor', JSON.stringify([]));
      form.append('consent', 'true');
      await api().post('/hris/faces/me', form);
      setDone(true);
    } catch (e) {
      const msg = e instanceof ApiError ? pesanError(e.code) : 'Gagal menyimpan wajah.';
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
      {/* TODO(dev-build): ganti placeholder ini dengan <Camera> depan VisionCamera */}
      <View style={styles.card}>
        <Text>Pratinjau kamera depan muncul di sini (butuh development build).</Text>
      </View>
      <Pressable
        style={[styles.button, !setuju && { opacity: 0.5 }]}
        disabled={!setuju || busy}
        onPress={simpan}>
        {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Ambil & simpan</Text>}
      </Pressable>
    </View>
  );
}
