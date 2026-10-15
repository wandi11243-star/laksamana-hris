import { Stack } from 'expo-router';
import { AuthProvider } from '../src/lib/auth';
import { QueryClientProvider, useQueryClientState } from '../src/lib/query';

export default function RootLayout() {
  const client = useQueryClientState();
  return (
    <QueryClientProvider client={client}>
      <AuthProvider>
        <Stack screenOptions={{ headerShown: false }} />
      </AuthProvider>
    </QueryClientProvider>
  );
}
