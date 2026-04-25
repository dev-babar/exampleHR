import type { Preview } from '@storybook/react';
import { initialize, mswLoader } from 'msw-storybook-addon';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React, { useState } from 'react';
import { useUIStore } from '../src/lib/store/uiStore';
import { defaultHandlers } from '../src/mocks/handlers';
import { OptimisticToastQueue } from '../src/components/shared/OptimisticToast';
import '../src/app/globals.css';

initialize({
  onUnhandledRequest: 'bypass',
  serviceWorker: { url: '/mockServiceWorker.js' },
});

const ResetUIStore: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  useState(() => {
    useUIStore.setState({
      inFlightIds: new Set(),
      requestPhase: {},
      notifications: [],
      activeConflict: null,
      conflictQueue: [],
      confirmModal: null,
      lastSuccessfulPoll: null,
    });
  });
  return <>{children}</>;
};

const QueryWrapper: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 60_000,
            gcTime: 5 * 60_000,
            refetchOnWindowFocus: false,
            retry: false,
          },
          mutations: { retry: false },
        },
      }),
  );
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
};

const preview: Preview = {
  loaders: [mswLoader],
  decorators: [
    (Story) => (
      <ResetUIStore>
        <QueryWrapper>
          <div className="p-6 antialiased text-neutral-900 bg-white min-h-screen">
            <Story />
            <OptimisticToastQueue />
          </div>
        </QueryWrapper>
      </ResetUIStore>
    ),
  ],
  parameters: {
    controls: {
      matchers: {
        color: /(background|color)$/i,
        date: /Date$/i,
      },
    },
    layout: 'padded',
    msw: { handlers: defaultHandlers },
  },
};

export default preview;
