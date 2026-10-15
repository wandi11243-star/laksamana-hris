import { View, Text, FlatList, Pressable, TextInput, Alert, ActivityIndicator } from 'react-native';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ApiError, pesanError, type JenisPengajuan, type Pengajuan as PengajuanRow, type SaldoItem } from '@laksamana/api';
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
  const [busy, setBusy] = useState(false);

  async function ajukan() {
    if (!mulai || !selesai || !alasan.trim()) {
      Alert.alert('Pengajuan', 'Isi tanggal mulai, selesai, dan alasan.');
      return;
    }
    setBusy(true);
    try {
      // TODO(lampiran): untuk IZIN, lampirkan foto via FormData di sini.
      await api().post('/hris/requests', {
        jenis,
        tgl_mulai: mulai,
        tgl_selesai: selesai,
        alasan: alasan.trim(),
      });
      setMulai('');
      setSelesai('');
      setAlasan('');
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
              <Text style={styles.subtitle}>Lampiran foto untuk IZIN: pilih dari galeri (TODO dev build).</Text>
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
    queryFn: () => api().get<SaldoItem[]>('/hris/balances/me'),
  });
  if (!saldo.data) return null;
  return (
    <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
      {saldo.data.map((s) => (
        <View key={s.jenis} style={[styles.card, { flex: 1 }]}>
          <Text style={{ fontWeight: '700' }}>{s.jenis}: {s.sisa} hari</Text>
          {s.hangus_terdekat ? (
            <Text style={styles.subtitle}>Hangus terdekat {s.hangus_terdekat}</Text>
          ) : null}
        </View>
      ))}
    </View>
  );
}
