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
  // Server has no /skor/me or /kpi/me: the scoped list endpoints force crew
  // to their own rows (score) and resolve their division (kpi).
  const skor = useQuery({
    queryKey: ['skor', bulan],
    queryFn: () => api().get<PeopleScore[]>(`/hris/skor?bulan=${bulan}`),
  });
  const kpi = useQuery({
    queryKey: ['kpi-me', bulan],
    queryFn: () => api().get<KpiDivisi>(`/hris/kpi?bulan=${bulan}`),
  });
  const milik = (skor.data ?? []).filter((s) => s.diranking).slice(0, 1);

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
      {milik.length > 0 ? (
        <View style={styles.card}>
          <Text style={[styles.title, { fontSize: 40 }]}>{milik[0].skor}</Text>
          {Object.entries(milik[0].komponen).map(([k, v]) => (
            <Text key={k} style={styles.subtitle}>
              {k}: {v.skor} (kelengkapan {v.kelengkapan}%)
            </Text>
          ))}
          <Text style={styles.subtitle}>Kelengkapan data {milik[0].kelengkapan}%</Text>
        </View>
      ) : skor.data ? (
        <Text style={styles.subtitle}>Data kurang untuk diranking bulan ini.</Text>
      ) : null}
      <Text style={[styles.label, { marginTop: 16 }]}>KPI divisiku</Text>
      {kpi.data ? (
        <View style={styles.card}>
          <Text style={{ fontWeight: '700' }}>
            {kpi.data.divisi}: {kpi.data.skor ?? '-'}%
          </Text>
          {kpi.data.item.map((it) => (
            <Text key={it.id} style={styles.subtitle}>
              {it.nama}: {it.nilai ?? '-'} / {it.target}
              {it.capaian !== null ? ` (${it.capaian}%)` : ''}
            </Text>
          ))}
        </View>
      ) : (
        <Text style={styles.subtitle}>Belum ada data KPI.</Text>
      )}
    </ScrollView>
  );
}
