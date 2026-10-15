import { useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: 1, staleTime: 30_000, gcTime: 5 * 60_000 },
    },
  });
}

export function useQueryClientState(): QueryClient {
  const [client] = useState(createQueryClient);
  return client;
}

export { QueryClientProvider };
