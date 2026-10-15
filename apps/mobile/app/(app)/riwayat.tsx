import { View, Text, FlatList, Pressable } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { humanAlasan, type PunchItem, type PunchesResponse } from '@laksamana/api';
import { api } from '../../src/lib/api';
import { styles } from '../../src/ui/styles';

function bulanIni(): { from: string; to: string } {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const from = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-01`;
  const to = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(
    new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate(),
  )}`;
  return { from, to };
}

export default function Riwayat() {
  const { from, to } = bulanIni();
  const q = useQuery({
    queryKey: ['punches', from, to],
    queryFn: () => api().get<PunchesResponse>(`/hris/punches?from=${from}&to=${to}`),
  });

  if (q.isPending) return <View style={styles.center}><Text>Memuat riwayat...</Text></View>;
  if (q.isError) {
    return (
      <View style={styles.center}>
        <Text>Gagal memuat riwayat.</Text>
        <Pressable style={styles.button} onPress={() => q.refetch()}>
          <Text style={styles.buttonText}>Muat ulang</Text>
        </Pressable>
      </View>
    );
  }
  const rows: PunchItem[] = q.data?.ketukan ?? [];
  if (rows.length === 0) {
    return (
      <View style={styles.center}>
        <Text style={styles.title}>Belum ada absen</Text>
        <Text style={styles.subtitle}>Riwayat bulan ini akan muncul di sini.</Text>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <FlatList
        data={rows}
        keyExtractor={(i) => i.id}
        renderItem={({ item }) => (
          <View style={styles.card}>
            <Text style={{ fontWeight: '700' }}>
              {item.tanggal_kerja} - {item.arah}
            </Text>
            <Text style={styles.subtitle}>
              {item.jam}
              {item.shift_kode ? ` - shift ${item.shift_kode}` : ''}
            </Text>
            <Text
              style={
                item.status === 'VALID'
                  ? styles.statusValid
                  : item.status === 'MENUNGGU'
                    ? styles.statusTunggu
                    : styles.statusTolak
              }>
              {item.status === 'VALID'
                ? 'Tercatat'
                : item.status === 'MENUNGGU'
                  ? 'Menunggu keputusan HR'
                  : 'Ditolak'}
              {item.alasan_antrean.length > 0 ? ` (${humanAlasan(item.alasan_antrean)})` : ''}
            </Text>
          </View>
        )}
      />
    </View>
  );
}
