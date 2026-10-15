import { useEffect } from 'react';
import { Stack } from 'expo-router';
import { AuthProvider } from '../src/lib/auth';
import { QueryClientProvider, useQueryClientState } from '../src/lib/query';
import { siapkanPush, pasangDeepLink } from '../src/lib/push';

export default function RootLayout() {
  const client = useQueryClientState();
  useEffect(() => {
    siapkanPush().catch(() => {});
    pasangDeepLink();
  }, []);
  return (
    <QueryClientProvider client={client}>
      <AuthProvider>
        <Stack screenOptions={{ headerShown: false }} />
      </AuthProvider>
    </QueryClientProvider>
  );
}
