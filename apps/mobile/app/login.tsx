import { useState } from 'react';
import { View, Text, TextInput, Pressable, ActivityIndicator } from 'react-native';
import { router } from 'expo-router';
import { ApiError } from '@laksamana/api';
import { pesanError } from '@laksamana/api';
import { useAuth } from '../src/lib/auth';
import { styles } from '../src/ui/styles';

export default function Login() {
  const { login } = useAuth();
  const [nama, setNama] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function masuk() {
    setError(null);
    if (!nama.trim() || pin.length < 4) {
      setError('Isi nama dan PIN (minimal 4 digit).');
      return;
    }
    setBusy(true);
    try {
      await login(nama, pin);
      router.replace('/(app)');
    } catch (e) {
      setError(e instanceof ApiError ? pesanError(e.code) : 'Tidak bisa masuk. Coba lagi.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.screen}>
      <Text style={styles.title}>HRIS Laksamana Muda</Text>
      <Text style={styles.subtitle}>Masuk dengan nama dan PIN</Text>
      <Text style={styles.label}>Nama</Text>
      <TextInput
        style={styles.input}
        value={nama}
        onChangeText={setNama}
        autoCapitalize="words"
        placeholder="Nama lengkap"
      />
      <Text style={styles.label}>PIN</Text>
      <TextInput
        style={styles.input}
        value={pin}
        onChangeText={setPin}
        keyboardType="number-pad"
        secureTextEntry
        maxLength={8}
        placeholder="PIN"
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Pressable style={styles.button} onPress={masuk} disabled={busy}>
        {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Masuk</Text>}
      </Pressable>
    </View>
  );
}
