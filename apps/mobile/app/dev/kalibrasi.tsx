import { useRef, useState } from 'react';
import { View, Text, Pressable, TextInput, ScrollView, Alert, ActivityIndicator } from 'react-native';
import type { Camera as KameraNative } from 'react-native-vision-camera';
import { cosineDistance, embedFace } from '../../src/lib/face';
import WajahCamera from '../../src/ui/WajahCamera';
import { styles } from '../../src/ui/styles';

// Dev-only calibration screen for sface-2021dec-int8 (NOT for production):
// capture N photos per person on a real device (dev build, Android first),
// compute same-person vs different-person cosine distances, then propose
// `wajahAmbang` as the midpoint between p99-intra and p1-inter, with
// FAR/FRR at the proposal. The final value is stored server-side in
// `hris_pengaturan` (PUT /hris/settings {data:{wajahAmbang:{...}}}).
// Per-shot timings are recorded for the HP report.
interface Sampel {
  orang: string;
  v: number[];
  ms: number;
}

function persentil(xs: number[], p: number): number {
  if (xs.length === 0) return Number.NaN;
  const s = [...xs].sort((a, b) => a - b);
  const i = Math.min(s.length - 1, Math.max(0, Math.floor((p / 100) * s.length)));
  return s[i];
}

export default function Kalibrasi() {
  const [nama, setNama] = useState('');
  const [samples, setSamples] = useState<Sampel[]>([]);
  const [busy, setBusy] = useState(false);
  const [hasil, setHasil] = useState('');
  const kameraRef = useRef<KameraNative | null>(null);

  const perOrang: Record<string, number> = {};
  for (const s of samples) perOrang[s.orang] = (perOrang[s.orang] ?? 0) + 1;

  async function ambil() {
    const orang = nama.trim();
    if (!orang) {
      Alert.alert('Kalibrasi', 'Isi nama orang dulu.');
      return;
    }
    if (!kameraRef.current) return;
    setBusy(true);
    try {
      const foto = await kameraRef.current.takePhoto({ flash: 'off' });
      const uri = foto.path.startsWith('file://') ? foto.path : `file://${foto.path}`;
      const t0 = Date.now();
      const v = await embedFace(uri);
      const ms = Date.now() - t0;
      setSamples((s) => [...s, { orang, v, ms }]);
    } catch (e) {
      Alert.alert('Kalibrasi', e instanceof Error ? e.message : 'Gagal.');
    } finally {
      setBusy(false);
    }
  }

  function hitung() {
    const intra: number[] = [];
    const inter: number[] = [];
    for (let i = 0; i < samples.length; i++) {
      for (let j = i + 1; j < samples.length; j++) {
        const d = cosineDistance(samples[i].v, samples[j].v);
        (samples[i].orang === samples[j].orang ? intra : inter).push(d);
      }
    }
    const orang = new Set(samples.map((s) => s.orang)).size;
    const ms = samples.map((s) => s.ms);
    const lines = [
      `Model: sface-2021dec-int8, metrik: cosine (jarak = 1 - similarity)`,
      `Orang: ${orang}, sampel: ${samples.length}`,
      `Waktu/jepretan: min ${Math.min(...ms)} ms, maks ${Math.max(...ms)} ms, rerata ${Math.round(ms.reduce((a, b) => a + b, 0) / ms.length)} ms`,
    ];
    if (orang < 5) lines.push('PERINGATAN: butuh 5-10 orang agar ambang bisa dipercaya.');
    if (intra.length > 0 && inter.length > 0) {
      const p99 = persentil(intra, 99);
      const p1 = persentil(inter, 1);
      const ambang = (p99 + p1) / 2;
      const far = inter.filter((d) => d <= ambang).length / inter.length;
      const frr = intra.filter((d) => d > ambang).length / intra.length;
      lines.push(`Intra p99: ${p99.toFixed(4)}, inter p1: ${p1.toFixed(4)}`);
      lines.push(`Usulan ambang: ${ambang.toFixed(4)} (titik tengah p99-intra dan p1-inter)`);
      lines.push(`Pada ambang itu: FAR ${(far * 100).toFixed(2)}%, FRR ${(frr * 100).toFixed(2)}%`);
      if (p99 >= p1) lines.push('PERINGATAN: intra dan inter bertumpuk.');
    } else {
      lines.push('Butuh sampel orang yang sama DAN berbeda.');
    }
    setHasil(lines.join('\n'));
  }

  return (
    <ScrollView style={styles.screen}>
      <Text style={styles.title}>Kalibrasi wajah (dev)</Text>
      <Text style={styles.subtitle}>sface-2021dec-int8. Ambil 2+ foto per orang, 5-10 orang.</Text>
      <WajahCamera active={!busy} kameraRef={kameraRef} />
      <Text style={styles.label}>Nama orang</Text>
      <TextInput style={styles.input} value={nama} onChangeText={setNama} placeholder="A" />
      <Pressable style={styles.button} onPress={ambil} disabled={busy}>
        {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Ambil foto</Text>}
      </Pressable>
      <Text style={[styles.subtitle, { marginTop: 8 }]}>
        {Object.entries(perOrang)
          .map(([o, n]) => `${o}: ${n}`)
          .join(', ') || 'Belum ada sampel.'}
      </Text>
      <Pressable style={[styles.button, { marginTop: 8 }]} onPress={hitung} disabled={samples.length < 2}>
        <Text style={styles.buttonText}>Hitung ambang</Text>
      </Pressable>
      {hasil ? <Text style={{ marginTop: 12 }}>{hasil}</Text> : null}
      <View style={{ height: 40 }} />
    </ScrollView>
  );
}
