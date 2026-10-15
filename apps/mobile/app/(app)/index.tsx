import { View, Text, Pressable, ActivityIndicator } from 'react-native';
import { Link } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { humanAlasan, type TodayResponse } from '@laksamana/api';
import { api } from '../../src/lib/api';
import { SaldoStrip } from './pengajuan';
import { styles } from '../../src/ui/styles';

export default function Beranda() {
  const today = useQuery({
    queryKey: ['today'],
    queryFn: () => api().get<TodayResponse>('/hris/me/today'),
  });

  if (today.isPending) {
    return (
      <View style={styles.center}>
        <ActivityIndicator />
      </View>
    );
  }
  if (today.isError) {
    return (
      <View style={styles.center}>
        <Text>Belum bisa memuat jadwal. Tarik untuk coba lagi.</Text>
        <Pressable style={styles.button} onPress={() => today.refetch()}>
          <Text style={styles.buttonText}>Muat ulang</Text>
        </Pressable>
      </View>
    );
  }

  const d = today.data;
  const masuk = d.masuk;
  const pulang = d.pulang;
  const shift = d.shift && typeof d.shift === 'object' ? d.shift : null;

  return (
    <View style={styles.screen}>
      <Text style={styles.title}>Hari ini</Text>
      <Text style={styles.subtitle}>
        {shift
          ? `Shift ${shift.kode} ${shift.mulai} - ${shift.selesai}`
          : 'Tidak ada jadwal shift hari ini'}
      </Text>

      <View style={styles.card}>
        <Text>
          MASUK:{' '}
          {masuk ? (
            <StatusBadge status={masuk.status} alasan={masuk.alasan_antrean} />
          ) : (
            <Text>belum absen</Text>
          )}
        </Text>
        <Text style={{ marginTop: 8 }}>
          PULANG:{' '}
          {pulang ? (
            <StatusBadge status={pulang.status} alasan={pulang.alasan_antrean} />
          ) : (
            <Text>belum absen</Text>
          )}
        </Text>
        {d.lokasi.length > 0 ? (
          <Text style={[styles.subtitle, { marginTop: 8 }]}>
            {d.lokasi.length} lokasi absen aktif
            {d.wajahTerdaftar ? '' : ' - daftar wajah dulu sebelum absen'}
          </Text>
        ) : null}
      </View>

      <Link href="/(app)/absen" asChild>
        <Pressable style={styles.button}>
          <Text style={styles.buttonText}>Absen sekarang</Text>
        </Pressable>
      </Link>
      <Link href="/(app)/daftar-wajah" asChild>
        <Pressable style={[styles.button, { backgroundColor: '#fff', borderWidth: 1, borderColor: '#0f3d2e' }]}>
          <Text style={[styles.buttonText, { color: '#0f3d2e' }]}>Daftar wajah</Text>
        </Pressable>
      </Link>
      <SaldoStrip />
    </View>
  );
}

function StatusBadge({ status, alasan }: { status: string; alasan: string[] }) {
  const style =
    status === 'VALID' ? styles.statusValid : status === 'MENUNGGU' ? styles.statusTunggu : styles.statusTolak;
  const label =
    status === 'VALID' ? 'tercatat' : status === 'MENUNGGU' ? 'menunggu keputusan HR' : 'ditolak';
  const why = alasan.length > 0 ? ` (${humanAlasan(alasan)})` : '';
  return <Text style={style}>{`${label}${why}`}</Text>;
}
