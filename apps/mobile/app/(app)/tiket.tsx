import { View, Text, FlatList, Pressable, TextInput, Alert } from 'react-native';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ApiError, pesanError, type Tiket as TiketRow } from '@laksamana/api';
import { api } from '../../src/lib/api';
import { styles } from '../../src/ui/styles';

export default function Tiket() {
  const q = useQuery({
    queryKey: ['tiket'],
    queryFn: () => api().get<TiketRow[]>('/hris/coordination?lingkup=saya'),
  });
  const [judul, setJudul] = useState('');
  const [tujuan, setTujuan] = useState('');

  async function buat() {
    if (!judul.trim() || !tujuan.trim()) {
      Alert.alert('Tiket', 'Isi judul dan divisi tujuan.');
      return;
    }
    try {
      await api().post('/hris/coordination', { judul: judul.trim(), divisi_tujuan: tujuan.trim() });
      setJudul('');
      setTujuan('');
      await q.refetch();
    } catch (e) {
      Alert.alert('Tiket', e instanceof ApiError ? pesanError(e.code) : 'Gagal membuat tiket.');
    }
  }

  return (
    <View style={styles.screen}>
      <Text style={styles.title}>Tiket saya</Text>
      <Text style={styles.label}>Judul</Text>
      <TextInput style={styles.input} value={judul} onChangeText={setJudul} placeholder="Butuh bantuan..." />
      <Text style={styles.label}>Divisi tujuan</Text>
      <TextInput style={styles.input} value={tujuan} onChangeText={setTujuan} placeholder="Konten" />
      <Pressable style={styles.button} onPress={buat}>
        <Text style={styles.buttonText}>Buat tiket</Text>
      </Pressable>
      <FlatList
        data={q.data ?? []}
        keyExtractor={(i) => i.id}
        renderItem={({ item }) => (
          <View style={styles.card}>
            <Text style={{ fontWeight: '700' }}>{item.judul}</Text>
            <Text style={styles.subtitle}>
              {item.divisi_tujuan} - {item.status}
            </Text>
          </View>
        )}
        ListEmptyComponent={<Text style={styles.subtitle}>Belum ada tiket.</Text>}
      />
    </View>
  );
}
