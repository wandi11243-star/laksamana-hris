import { View, Text, Pressable, Linking, Alert } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { ApiError, pesanError } from '@laksamana/api';
import { api } from '../../src/lib/api';
import { styles } from '../../src/ui/styles';

interface Langkah {
  kunci: string;
  judul: string;
  tenggat: string | null;
  selesai: boolean;
}

interface OnboardingSaya {
  id: string;
  status: string;
  program: { id: string; judul: string } | null;
  langkah: Langkah[];
  maju: [number, number];
}

export default function Onboarding() {
  // Scoped server-side: crew only ever see their own checklists.
  const q = useQuery({
    queryKey: ['onboarding-me'],
    queryFn: () => api().get<OnboardingSaya[]>('/hris/onboarding'),
  });
  const aktif = (q.data ?? []).filter((o) => o.status === 'AKTIF').slice(0, 1);
  const ob = aktif[0];

  async function centang(kunci: string, selesai: boolean) {
    if (!ob) return;
    try {
      // Server: POST /hris/onboarding/{id}/langkah/{kunci} {selesai, catatan?}.
      await api().post(`/hris/onboarding/${ob.id}/langkah/${kunci}`, { selesai: !selesai });
      await q.refetch();
    } catch (e) {
      Alert.alert('Onboarding', e instanceof ApiError ? pesanError(e.code) : 'Gagal menyimpan.');
    }
  }

  return (
    <View style={styles.screen}>
      <Text style={styles.title}>Onboarding saya</Text>
      {ob?.program ? (
        <Pressable
          style={[styles.card, { borderWidth: 1, borderColor: '#0f3d2e' }]}
          onPress={() => Linking.openURL(`laksamana-akademi://program/${ob.program?.id}`)}>
          <Text style={{ color: '#0f3d2e' }}>Buka materi Akademi: {ob.program.judul}</Text>
        </Pressable>
      ) : null}
      {(ob?.langkah ?? []).map((l) => (
        <Pressable key={l.kunci} style={styles.card} onPress={() => centang(l.kunci, l.selesai)}>
          <Text>
            {l.selesai ? '[x]' : '[ ]'} {l.judul}
          </Text>
          {l.tenggat ? <Text style={styles.subtitle}>Tenggat {l.tenggat}</Text> : null}
        </Pressable>
      ))}
      {!ob || ob.langkah.length === 0 ? (
        <Text style={styles.subtitle}>Tidak ada langkah onboarding aktif.</Text>
      ) : (
        <Text style={styles.subtitle}>
          Maju {ob.maju[0]} dari {ob.maju[1]} langkah.
        </Text>
      )}
    </View>
  );
}
