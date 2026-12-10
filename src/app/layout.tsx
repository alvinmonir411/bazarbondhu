import type { Metadata } from 'next';
import { Hind_Siliguri, Inter, JetBrains_Mono } from 'next/font/google';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-inter',
  display: 'swap',
});

const hindSiliguri = Hind_Siliguri({
  subsets: ['bengali', 'latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-hind-siliguri',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'BazarBondhu (বাজারবন্ধু) — Personal Grocery Shopping Assistant | South Banasree, Dhaka',
  description:
    'আপনার বাজার, আমাদের দায়িত্ব। Personal grocery shopping and evening home delivery service in South Banasree, Dhaka. Fresh vegetables, fish, meat and daily essentials bought to order.',
  icons: {
    icon: '/assets/aistudio/Fresh_Market_Handshake_Logo_e763f942.png',
  },
  openGraph: {
    title: 'BazarBondhu — Personal Grocery Shopping Assistant',
    description:
      'Submit your grocery list and let our team hand-pick fresh produce, fish, meat and essentials from local Dhaka markets with transparent receipts and evening delivery.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${hindSiliguri.variable} ${jetbrainsMono.variable}`}
    >
      <body className="bg-[#F7FAF5] text-[#183B2B] antialiased selection:bg-[#087A3E]/15 selection:text-[#183B2B]">
        {children}
      </body>
    </html>
  );
}
