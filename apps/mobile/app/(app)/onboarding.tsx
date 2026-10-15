import { View, Text, Pressable, Linking } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'expo-router';
import { api } from '../../src/lib/api';
import { styles } from '../../src/ui/styles';

interface Langkah {
  id: string;
  nama: string;
  selesai: boolean;
  program_akademi_id?: string;
}

export default function Onboarding() {
  const q = useQuery({
    queryKey: ['onboarding-me'],
    queryFn: () => api().get<{ langkah: Langkah[] }>('/hris/onboarding/me'),
  });

  async function centang(id: string, selesai: boolean) {
    await api().patch(`/hris/onboarding/me/${id}`, { selesai: !selesai });
    await q.refetch();
  }

  return (
    <View style={styles.screen}>
      <Text style={styles.title}>Onboarding saya</Text>
      {(q.data?.langkah ?? []).map((l) => (
        <Pressable key={l.id} style={styles.card} onPress={() => centang(l.id, l.selesai)}>
          <Text>
            {l.selesai ? '[x]' : '[ ]'} {l.nama}
          </Text>
          {l.program_akademi_id ? (
            <Link
              href="#"
              onPress={(e) => {
                e.preventDefault();
                Linking.openURL(`laksamana-akademi://program/${l.program_akademi_id}`);
              }}>
              <Text style={{ color: '#0f3d2e' }}>Buka materi Akademi</Text>
            </Link>
          ) : null}
        </Pressable>
      ))}
      {q.data?.langkah.length === 0 ? (
        <Text style={styles.subtitle}>Tidak ada langkah onboarding aktif.</Text>
      ) : null}
    </View>
  );
}
