import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'RapidDispatch | RED.Health Hyderabad Operations',
  description: 'Emergency ambulance dispatch board for Hyderabad'
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}

