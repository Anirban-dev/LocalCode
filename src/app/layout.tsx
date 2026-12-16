import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Wasm Code Studio — Multi-Language Client-Side Web IDE',
  description: 'Static Next.js + Monaco + WebAssembly browser IDE supporting 15+ executable languages and local PC file system access.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
