import { useState } from 'react';
import { View, Text, Pressable, TextInput, ScrollView } from 'react-native';
import { cosineDistance } from '../../src/lib/face';
import { styles } from '../../src/ui/styles';

// Dev-only calibration screen: paste descriptors (JSON float arrays) from
// 5-10 people, then compare intra-person vs inter-person distances to
// propose an initial `wajahAmbang` for the face model.
export default function Kalibrasi() {
  const [input, setInput] = useState('');
  const [hasil, setHasil] = useState('');

  function hitung() {
    try {
      const samples = JSON.parse(input) as { orang: string; v: number[] }[];
      const intra: number[] = [];
      const inter: number[] = [];
      for (let i = 0; i < samples.length; i++) {
        for (let j = i + 1; j < samples.length; j++) {
          const d = cosineDistance(samples[i].v, samples[j].v);
          (samples[i].orang === samples[j].orang ? intra : inter).push(d);
        }
      }
      const stat = (xs: number[]) =>
        xs.length === 0
          ? 'n/a'
          : `min ${Math.min(...xs).toFixed(3)}, maks ${Math.max(...xs).toFixed(3)}, rerata ${(
              xs.reduce((a, b) => a + b, 0) / xs.length
            ).toFixed(3)}`;
      const ambang =
        intra.length > 0 && inter.length > 0
          ? `Usulan ambang awal: ${(Math.max(...intra) + Math.min(...inter)) / 2}`
          : 'Butuh sampel orang yang sama DAN berbeda.';
      setHasil(`Intra (orang sama): ${stat(intra)}\nInter (orang beda): ${stat(inter)}\n${ambang}`);
    } catch {
      setHasil('Format salah. Contoh: [{"orang":"A1","v":[...]},{"orang":"A2","v":[...]}]');
    }
  }

  return (
    <ScrollView style={styles.screen}>
      <Text style={styles.title}>Kalibrasi wajah (dev)</Text>
      <Text style={styles.subtitle}>Tempel sampel descriptor 5-10 orang dalam JSON.</Text>
      <TextInput
        style={[styles.input, { height: 140, textAlignVertical: 'top' }]}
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
