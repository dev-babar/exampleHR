import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

export function makeQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        staleTime: 0,
        gcTime: Infinity,
        refetchOnWindowFocus: false,
      },
      mutations: { retry: false },
    },
  });
}

export function createWrapper(client?: QueryClient): {
  client: QueryClient;
  Wrapper: React.FC<{ children: React.ReactNode }>;
} {
  const c = client ?? makeQueryClient();
  const Wrapper: React.FC<{ children: React.ReactNode }> = ({ children }) => (
    <QueryClientProvider client={c}>{children}</QueryClientProvider>
  );
  return { client: c, Wrapper };
}
