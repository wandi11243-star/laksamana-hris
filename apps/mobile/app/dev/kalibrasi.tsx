import { useState } from 'react';
import { View, Text, Pressable, TextInput, ScrollView } from 'react-native';
import { cosineDistance, euclideanDistance } from '../../src/lib/face';
import { styles } from '../../src/ui/styles';

// Dev-only calibration screen: collect descriptors from 5-10 people on a
// real device (dev build, Android first), then compare same-person vs
// different-person distances to propose `wajahAmbang` + metric for the face
// model. The final value is stored server-side in `hris_pengaturan`.
// NOT for production: this route never ships to crew.
export default function Kalibrasi() {
  const [input, setInput] = useState('');
  const [metric, setMetric] = useState<'cosine' | 'euclid'>('cosine');
  const [hasil, setHasil] = useState('');

  function hitung() {
    try {
      const samples = JSON.parse(input) as { orang: string; v: number[] }[];
      const dist = metric === 'cosine' ? cosineDistance : euclideanDistance;
      const intra: number[] = [];
      const inter: number[] = [];
      for (let i = 0; i < samples.length; i++) {
        for (let j = i + 1; j < samples.length; j++) {
          const d = dist(samples[i].v, samples[j].v);
          (samples[i].orang === samples[j].orang ? intra : inter).push(d);
        }
      }
      const orang = new Set(samples.map((s) => s.orang)).size;
      const stat = (xs: number[]) =>
        xs.length === 0
          ? 'n/a'
          : `min ${Math.min(...xs).toFixed(3)}, maks ${Math.max(...xs).toFixed(3)}, rerata ${(
              xs.reduce((a, b) => a + b, 0) / xs.length
            ).toFixed(3)}`;
      const lines = [
        `Metrik: ${metric}, orang: ${orang}, sampel: ${samples.length}`,
        `Intra (orang sama): ${stat(intra)}`,
        `Inter (orang beda): ${stat(inter)}`,
      ];
      if (orang < 5) lines.push('PERINGATAN: butuh 5-10 orang agar ambang bisa dipercaya.');
      if (intra.length > 0 && inter.length > 0) {
        const maksIntra = Math.max(...intra);
        const minInter = Math.min(...inter);
        lines.push(`Usulan ambang awal: ${((maksIntra + minInter) / 2).toFixed(4)}`);
        if (maksIntra >= minInter) lines.push('PERINGATAN: intra dan inter bertumpuk.');
      } else {
        lines.push('Butuh sampel orang yang sama DAN berbeda.');
      }
      setHasil(lines.join('\n'));
    } catch {
      setHasil('Format salah. Contoh: [{"orang":"A1","v":[...]},{"orang":"A2","v":[...]}]');
    }
  }

  return (
    <ScrollView style={styles.screen}>
      <Text style={styles.title}>Kalibrasi wajah (dev)</Text>
      <Text style={styles.subtitle}>
        1. Di HP dev build: daftar wajah 2x per orang untuk 5-10 orang.{'\n'}
        2. Salin descriptor tiap orang ke JSON bawah ini.{'\n'}
        3. Tulis usulan ambang + metrik di PR; nilai final disimpan di pengaturan server.
      </Text>
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
        {(['cosine', 'euclid'] as const).map((m) => (
          <Pressable
            key={m}
            style={[styles.button, { flex: 1, backgroundColor: metric === m ? '#0f3d2e' : '#e3efe8' }]}
            onPress={() => setMetric(m)}>
            <Text style={[styles.buttonText, metric !== m && { color: '#0f3d2e' }]}>{m}</Text>
          </Pressable>
        ))}
      </View>
      <TextInput
        style={[styles.input, { height: 140, textAlignVertical: 'top', marginTop: 12 }]}
        multiline
        value={input}
        onChangeText={setInput}
        placeholder='[{"orang":"A1","v":[...]}]'
      />
      <Pressable style={styles.button} onPress={hitung}>
        <Text style={styles.buttonText}>Hitung jarak</Text>
      </Pressable>
      {hasil ? <Text style={{ marginTop: 12 }}>{hasil}</Text> : null}
      <View style={{ height: 40 }} />
    </ScrollView>
  );
}
