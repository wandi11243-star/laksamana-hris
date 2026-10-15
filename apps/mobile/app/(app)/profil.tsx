import { View, Text, Pressable } from 'react-native';
import { router } from 'expo-router';
import { useAuth } from '../../src/lib/auth';
import { styles } from '../../src/ui/styles';

export default function Profil() {
  const { session, logout } = useAuth();

  async function keluar() {
    await logout();
    router.replace('/login');
  }

  return (
    <View style={styles.screen}>
      <Text style={styles.title}>Profil</Text>
      <View style={styles.card}>
        <Text>{session?.nama || 'Kru Laksamana Muda'}</Text>
      </View>
      <Pressable style={styles.button} onPress={keluar}>
        <Text style={styles.buttonText}>Keluar</Text>
      </Pressable>
    </View>
  );
}
