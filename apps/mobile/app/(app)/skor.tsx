import { View, Text, Pressable, ScrollView } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import type { KpiDivisi, PeopleScore } from '@laksamana/api';
import { api } from '../../src/lib/api';
import { styles } from '../../src/ui/styles';

function bulanLalu(): string {
  const d = new Date();
  d.setMonth(d.getMonth() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export default function Skor() {
  const bulan = bulanLalu();
  const skor = useQuery({
    queryKey: ['skor', bulan],
    queryFn: () => api().get<PeopleScore>(`/hris/skor/me?bulan=${bulan}`),
  });
  const kpi = useQuery({
    queryKey: ['kpi-me', bulan],
    queryFn: () => api().get<KpiDivisi>('/hris/kpi/me'),
  });

  return (
    <ScrollView style={styles.screen}>
      <Text style={styles.title}>Skor bulan lalu ({bulan})</Text>
      {skor.isPending ? <Text>Memuat...</Text> : null}
      {skor.isError ? (
        <View style={styles.card}>
          <Text>Belum ada skor.</Text>
          <Pressable style={styles.button} onPress={() => skor.refetch()}>
            <Text style={styles.buttonText}>Muat ulang</Text>
          </Pressable>
        </View>
      ) : null}
      {skor.data ? (
        <View style={styles.card}>
          <Text style={[styles.title, { fontSize: 40 }]}>{skor.data.skor}</Text>
          {Object.entries(skor.data.komponen).map(([k, v]) => (
            <Text key={k} style={styles.subtitle}>
              {k}: {v}
            </Text>
          ))}
          <Text style={styles.subtitle}>Kelengkapan data {skor.data.kelengkapan}%</Text>
        </View>
      ) : null}
      <Text style={[styles.label, { marginTop: 16 }]}>KPI divisiku</Text>
      {kpi.data ? (
        <View style={styles.card}>
          <Text style={{ fontWeight: '700' }}>
            {kpi.data.divisi}: {kpi.data.capaian}%
          </Text>
          {kpi.data.items.map((it) => (
            <Text key={it.nama} style={styles.subtitle}>
              {it.nama}: {it.realisasi ?? '-'} / {it.target}
            </Text>
          ))}
        </View>
      ) : (
        <Text style={styles.subtitle}>Belum ada data KPI.</Text>
      )}
    </ScrollView>
  );
}
