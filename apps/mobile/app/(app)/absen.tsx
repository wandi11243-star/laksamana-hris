import { useRef, useState } from 'react';
import { View, Text, Pressable, ActivityIndicator, Alert, TextInput } from 'react-native';
import type { Camera as KameraNative } from 'react-native-vision-camera';
import {
  ApiError,
  humanAlasan,
  pesanError,
  type ArahKetukan,
  type PunchResult,
  type TodayResponse,
} from '@laksamana/api';
import { api } from '../../src/lib/api';
import { ambilPosisi, jarakMeter } from '../../src/lib/location';
import { FACE_MODEL, assertDescriptor, embedFace } from '../../src/lib/face';
import { siapkanFoto } from '../../src/lib/photo';
import WajahCamera from '../../src/ui/WajahCamera';
import { useQuery } from '@tanstack/react-query';
import { styles } from '../../src/ui/styles';

// Punch flow: front camera single shot -> YuNet detect (exactly one face) +
// SFace embed on-device -> GPS fix -> POST /hris/punches as JSON:
// {arah, lat, lng, akurasi, descriptor: number[], model, foto: base64, alasan?}.
// Result shows VALID / MENUNGGU (+ human queue reasons) / DITOLAK / duplikat.
export default function Absen() {
  const [arah, setArah] = useState<ArahKetukan>('MASUK');
  const [alasan, setAlasan] = useState('');
  const [busy, setBusy] = useState(false);
  const [hasil, setHasil] = useState<PunchResult | null>(null);
  const [lokasiPalsu, setLokasiPalsu] = useState(false);
  const kameraRef = useRef<KameraNative | null>(null);

  const today = useQuery({
    queryKey: ['today'],
    queryFn: () => api().get<TodayResponse>('/hris/me/today'),
  });

  async function kirim() {
    if (!kameraRef.current) return;
    setBusy(true);
    setHasil(null);
    try {
      const fix = await ambilPosisi();
      setLokasiPalsu(fix.mock);
      const foto = await kameraRef.current.takePhoto({ flash: 'off' });
      const uri = foto.path.startsWith('file://') ? foto.path : `file://${foto.path}`;
      const descriptor = await embedFace(uri);
      assertDescriptor(descriptor);
      const fotoBase64 = await siapkanFoto(uri);
      const res = await api().post<PunchResult>('/hris/punches', {
        arah,
        lat: fix.lat,
        lng: fix.lng,
        akurasi: fix.akurasi,
        descriptor,
        model: FACE_MODEL,
        foto: fotoBase64,
        ...(alasan.trim() ? { alasan: alasan.trim() } : {}),
      });
      setHasil(res);
    } catch (e) {
      const msg =
        e instanceof ApiError
          ? pesanError(e.code, e.message)
          : e instanceof Error
            ? e.message
            : 'Gagal mengirim absen.';
      Alert.alert('Absen', msg);
    } finally {
      setBusy(false);
    }
  }

  const lokasiAktif = today.data?.lokasi ?? [];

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

      <WajahCamera active={!busy} kameraRef={kameraRef} />
      <Text style={styles.subtitle}>
        Posisikan satu wajah di bingkai kamera.
        {lokasiAktif.length > 0 ? ` ${lokasiAktif.length} lokasi absen aktif.` : ''}
      </Text>
      {lokasiPalsu ? (
        <Text style={styles.statusTolak}>Lokasi tampak tiruan (mock). Absen tetap dikirim sebagai sinyal.</Text>
      ) : null}

      <Text style={styles.label}>Catatan (wajib bila di luar ketentuan)</Text>
      <TextInput style={styles.input} value={alasan} onChangeText={setAlasan} placeholder="Contoh: dinas luar" />

      <Pressable style={styles.button} onPress={kirim} disabled={busy}>
        {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Kirim absen</Text>}
      </Pressable>

      {hasil ? (
        <View style={styles.card}>
          <Text
            style={
              hasil.punch.status === 'VALID'
                ? styles.statusValid
                : hasil.punch.status === 'MENUNGGU'
                  ? styles.statusTunggu
                  : styles.statusTolak
            }>
            {hasil.punch.status === 'VALID'
              ? 'Absen tercatat'
              : hasil.punch.status === 'MENUNGGU'
                ? 'Menunggu keputusan HR'
                : 'Absen ditolak'}
          </Text>
          <Text style={styles.subtitle}>
            {hasil.punch.tanggal_kerja} {hasil.punch.jam} - {hasil.punch.jarak_m} m dari lokasi
          </Text>
          {hasil.punch.alasan_antrean.length > 0 ? (
            <Text style={styles.subtitle}>Alasan: {humanAlasan(hasil.punch.alasan_antrean)}</Text>
          ) : null}
          {hasil.duplikat ? (
            <Text style={styles.subtitle}>Sudah ada absen {arah} hari ini.</Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

export { jarakMeter };
