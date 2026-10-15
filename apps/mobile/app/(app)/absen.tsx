import { useState } from 'react';
import { View, Text, Pressable, ActivityIndicator, Alert, TextInput } from 'react-native';
import { ApiError, humanAlasan, pesanError, type ArahKetukan, type PunchResponse } from '@laksamana/api';
import { api } from '../../src/lib/api';
import { ambilPosisi, jarakMeter } from '../../src/lib/location';
import { FACE_MODEL } from '../../src/lib/face';
import { useQuery } from '@tanstack/react-query';
import type { TodayResponse } from '@laksamana/api';
import { styles } from '../../src/ui/styles';

export default function Absen() {
  const [arah, setArah] = useState<ArahKetukan>('MASUK');
  const [alasan, setAlasan] = useState('');
  const [busy, setBusy] = useState(false);
  const [hasil, setHasil] = useState<PunchResponse | null>(null);

  const today = useQuery({
    queryKey: ['today'],
    queryFn: () => api().get<TodayResponse>('/hris/me/today'),
  });

  async function kirim() {
    setBusy(true);
    setHasil(null);
    try {
      const fix = await ambilPosisi();
      // TODO(dev-build): capture + embed wajah di sini; foto kompres + hapus EXIF GPS.
      const form = new FormData();
      form.append('arah', arah);
      form.append('lat', String(fix.lat));
      form.append('lng', String(fix.lng));
      form.append('akurasi', String(fix.akurasi));
      form.append('model', FACE_MODEL);
      form.append('descriptor', JSON.stringify([]));
      if (alasan.trim()) form.append('alasan', alasan.trim());
      if (fix.mock) form.append('mock_location', 'true');
      const res = await api().post<PunchResponse>('/hris/punches', form);
      setHasil(res);
    } catch (e) {
      Alert.alert('Absen', e instanceof ApiError ? pesanError(e.code) : 'Gagal mengirim absen.');
    } finally {
      setBusy(false);
    }
  }

  const dekat = today.data?.lokasi_terdekat;

  return (
    <View style={styles.screen}>
      <Text style={styles.title}>Absen {arah}</Text>
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
        {(['MASUK', 'PULANG'] as ArahKetukan[]).map((a) => (
          <Pressable
            key={a}
            style={[styles.button, { flex: 1, backgroundColor: arah === a ? '#0f3d2e' : '#e3efe8' }]}
            onPress={() => setArah(a)}>
            <Text style={[styles.buttonText, arah !== a && { color: '#0f3d2e' }]}>{a}</Text>
          </Pressable>
        ))}
      </View>

      <View style={styles.card}>
        <Text>Pratinjau kamera depan + info GPS muncul di sini.</Text>
        {dekat ? (
          <Text style={styles.subtitle}>
            {dekat.nama}: {Math.round(dekat.jarak_m)} m (radius {dekat.radius_m} m)
          </Text>
        ) : null}
      </View>

      <Text style={styles.label}>Catatan (opsional)</Text>
      <TextInput style={styles.input} value={alasan} onChangeText={setAlasan} placeholder="Contoh: dinas luar" />

      <Pressable style={styles.button} onPress={kirim} disabled={busy}>
        {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Kirim absen</Text>}
      </Pressable>

      {hasil ? (
        <View style={styles.card}>
          <Text style={hasil.status === 'VALID' ? styles.statusValid : styles.statusTunggu}>
            {hasil.status === 'VALID' ? 'Absen tercatat' : 'Menunggu keputusan HR'}
          </Text>
          {hasil.alasan_antrean.length > 0 ? (
            <Text style={styles.subtitle}>Alasan: {humanAlasan(hasil.alasan_antrean)}</Text>
          ) : null}
          {hasil.duplikat ? <Text style={styles.subtitle}>Sudah ada absen MASUK hari ini.</Text> : null}
        </View>
      ) : null}
    </View>
  );
}

export { jarakMeter };
