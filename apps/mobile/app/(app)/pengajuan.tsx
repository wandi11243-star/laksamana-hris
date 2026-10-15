import { View, Text, FlatList, Pressable, TextInput, Alert, ActivityIndicator } from 'react-native';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import * as ImagePicker from 'expo-image-picker';
import { ApiError, pesanError, type JenisPengajuan, type Pengajuan as PengajuanRow, type SaldoMe } from '@laksamana/api';
import { api } from '../../src/lib/api';
import { styles } from '../../src/ui/styles';

const STATUS_LABEL: Record<string, string> = {
  MENUNGGU: 'Menunggu Kepala Divisi',
  MENUNGGU_HRD: 'Menunggu HRD',
  DISETUJUI: 'Disetujui',
  DITOLAK: 'Ditolak',
  DIBATALKAN: 'Dibatalkan',
};

export default function Pengajuan() {
  const list = useQuery({
    queryKey: ['requests'],
    queryFn: () => api().get<PengajuanRow[]>('/hris/requests'),
  });
  const [jenis, setJenis] = useState<JenisPengajuan>('CUTI');
  const [mulai, setMulai] = useState('');
  const [selesai, setSelesai] = useState('');
  const [alasan, setAlasan] = useState('');
  const [lampiran, setLampiran] = useState<{ base64: string; nama: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function pilihLampiran() {
    const izin = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!izin.granted) {
      Alert.alert('Lampiran', 'Izin galeri dibutuhkan untuk melampirkan bukti.');
      return;
    }
    const hasil = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.6,
      base64: true,
    });
    if (!hasil.canceled && hasil.assets[0]?.base64) {
      const a = hasil.assets[0];
      setLampiran({
        base64: `data:${a.mimeType ?? 'image/jpeg'};base64,${a.base64}`,
        nama: a.fileName ?? 'bukti.jpg',
      });
    }
  }

  async function ajukan() {
    if (!mulai || !selesai || !alasan.trim()) {
      Alert.alert('Pengajuan', 'Isi tanggal mulai, selesai, dan alasan.');
      return;
    }
    if (jenis === 'IZIN' && !lampiran) {
      Alert.alert('Pengajuan', 'IZIN wajib melampirkan foto bukti.');
      return;
    }
    setBusy(true);
    try {
      // Server contract: {jenis, dari, sampai?, alasan, lampiran?, lampiran_nama?}.
      await api().post('/hris/requests', {
        jenis,
        dari: mulai,
        sampai: selesai,
        alasan: alasan.trim(),
        ...(lampiran ? { lampiran: lampiran.base64, lampiran_nama: lampiran.nama } : {}),
      });
      setMulai('');
      setSelesai('');
      setAlasan('');
      setLampiran(null);
      await list.refetch();
    } catch (e) {
      Alert.alert('Pengajuan', e instanceof ApiError ? pesanError(e.code) : 'Gagal mengajukan.');
    } finally {
      setBusy(false);
    }
  }

  async function batalkan(id: string) {
    try {
      await api().del(`/hris/requests/${id}`);
      await list.refetch();
    } catch (e) {
      Alert.alert('Batal', e instanceof ApiError ? pesanError(e.code) : 'Gagal membatalkan.');
    }
  }

  return (
    <View style={styles.screen}>
      <FlatList
        data={list.data ?? []}
        keyExtractor={(i) => i.id}
        ListHeaderComponent={
          <View>
            <Text style={styles.title}>Pengajuan CUTI / PH / IZIN</Text>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
              {(['CUTI', 'PH', 'IZIN'] as JenisPengajuan[]).map((j) => (
                <Pressable
                  key={j}
                  style={[styles.button, { flex: 1, backgroundColor: jenis === j ? '#0f3d2e' : '#e3efe8' }]}
                  onPress={() => setJenis(j)}>
                  <Text style={[styles.buttonText, jenis !== j && { color: '#0f3d2e' }]}>{j}</Text>
                </Pressable>
              ))}
            </View>
            <Text style={styles.label}>Mulai (YYYY-MM-DD)</Text>
            <TextInput style={styles.input} value={mulai} onChangeText={setMulai} placeholder="2026-12-24" />
            <Text style={styles.label}>Selesai (YYYY-MM-DD)</Text>
            <TextInput style={styles.input} value={selesai} onChangeText={setSelesai} placeholder="2026-12-24" />
            <Text style={styles.label}>Alasan</Text>
            <TextInput style={styles.input} value={alasan} onChangeText={setAlasan} placeholder="Keperluan..." />
            {jenis === 'IZIN' ? (
              <View>
                <Pressable
                  style={[styles.button, { backgroundColor: '#fff', borderWidth: 1, borderColor: '#0f3d2e' }]}
                  onPress={pilihLampiran}>
                  <Text style={[styles.buttonText, { color: '#0f3d2e' }]}>
                    {lampiran ? `Bukti: ${lampiran.nama}` : 'Pilih foto bukti dari galeri'}
                  </Text>
                </Pressable>
              </View>
            ) : null}
            <Pressable style={styles.button} onPress={ajukan} disabled={busy}>
              {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Ajukan {jenis}</Text>}
            </Pressable>
            <Text style={[styles.label, { marginTop: 20 }]}>Daftar pengajuan</Text>
            {list.isPending ? <Text>Memuat...</Text> : null}
            {list.data?.length === 0 ? <Text style={styles.subtitle}>Belum ada pengajuan.</Text> : null}
          </View>
        }
        renderItem={({ item }) => (
          <View style={styles.card}>
            <Text style={{ fontWeight: '700' }}>
              {item.jenis} {item.tgl_mulai} s/d {item.tgl_selesai} ({item.hari} hari)
            </Text>
            <Text style={styles.subtitle}>{STATUS_LABEL[item.status] ?? item.status}</Text>
            {(item.status === 'MENUNGGU' || item.status === 'MENUNGGU_HRD') && (
              <Pressable onPress={() => batalkan(item.id)}>
                <Text style={{ color: '#b3261e' }}>Batalkan</Text>
              </Pressable>
            )}
          </View>
        )}
      />
      <SaldoStrip />
    </View>
  );
}

export function SaldoStrip() {
  const saldo = useQuery({
    queryKey: ['balances-me'],
    queryFn: () => api().get<SaldoMe>('/hris/balances/me'),
  });
  const d = saldo.data;
  if (!d) return null;
  const dekat = d.PH.hangus_dekat.filter((b) => b.kedaluwarsa).map((b) => b.kedaluwarsa as string);
  dekat.sort();
  return (
    <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
      <View style={[styles.card, { flex: 1 }]}>
        <Text style={{ fontWeight: '700' }}>PH: {d.PH.saldo} hari</Text>
        {dekat.length > 0 ? (
          <Text style={styles.subtitle}>Hangus terdekat {dekat[0]}</Text>
        ) : null}
      </View>
      <View style={[styles.card, { flex: 1 }]}>
        <Text style={{ fontWeight: '700' }}>CUTI: {d.CUTI.saldo} hari</Text>
        <Text style={styles.subtitle}>Jatah {d.CUTI.jatah_tahunan} hari/tahun</Text>
      </View>
    </View>
  );
}
