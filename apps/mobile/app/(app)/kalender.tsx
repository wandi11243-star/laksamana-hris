import { View, Text, FlatList, Pressable } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import type { KalenderHari } from '@laksamana/api';
import { api } from '../../src/lib/api';
import { styles } from '../../src/ui/styles';

export default function Kalender() {
  const tahun = new Date().getFullYear();
  const dari = `${tahun}-01-01`;
  const sampai = `${tahun}-12-31`;
  const q = useQuery({
    queryKey: ['calendar', tahun],
    queryFn: () => api().get<KalenderHari[]>(`/hris/calendar?dari=${dari}&sampai=${sampai}`),
  });

  if (q.isPending) return <View style={styles.center}><Text>Memuat kalender...</Text></View>;
  if (q.isError) {
    return (
      <View style={styles.center}>
        <Text>Gagal memuat kalender.</Text>
        <Pressable style={styles.button} onPress={() => q.refetch()}>
          <Text style={styles.buttonText}>Muat ulang</Text>
        </Pressable>
      </View>
    );
  }
  if (q.data.length === 0) {
    return (
      <View style={styles.center}>
        <Text style={styles.title}>Belum ada hari libur</Text>
        <Text style={styles.subtitle}>Kalender {tahun} akan muncul di sini.</Text>
      </View>
    );
  }
  return (
    <View style={styles.screen}>
      <FlatList
        data={q.data}
        keyExtractor={(i) => i.tanggal}
        renderItem={({ item }) => (
          <View style={styles.card}>
            <Text style={{ fontWeight: '700' }}>{item.tanggal}</Text>
            <Text style={styles.subtitle}>
              {item.nama} - {item.jenis === 'NASIONAL' ? 'Libur nasional' : 'Libur perusahaan'}
            </Text>
          </View>
        )}
      />
    </View>
  );
}
