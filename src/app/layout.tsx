import type { Metadata } from 'next';
import './globals.css';
import { Providers } from './providers';

export const metadata: Metadata = {
  title: 'ExampleHR — Time-Off',
  description: 'Time-off module for ExampleHR (Take-home assignment).',
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="antialiased text-neutral-900 bg-white">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
