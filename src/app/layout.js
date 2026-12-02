import { Anybody, Be_Vietnam_Pro, Space_Grotesk } from 'next/font/google';
import './globals.css';
import AuthGate from '@/components/AuthGate';
import RegisterSW from '@/components/RegisterSW';

const anybody = Anybody({ subsets: ['latin'], weight: ['400', '700', '800'], variable: '--font-anybody' });
const vietnam = Be_Vietnam_Pro({ subsets: ['latin'], weight: ['400', '500', '700'], variable: '--font-vietnam' });
const grotesk = Space_Grotesk({ subsets: ['latin'], weight: ['400', '600', '700'], variable: '--font-grotesk' });

export const metadata = {
  title: "Nahitan Burger's · POS",
  description: 'Pedidos de mesas, caja, comandas y administración',
  appleWebApp: { capable: true, title: 'Nahitan', statusBarStyle: 'black-translucent' },
  icons: { icon: '/favicon.ico', apple: '/apple-touch-icon.png' },
};

export const viewport = {
  themeColor: '#421406',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export default function RootLayout({ children }) {
  return (
    <html lang="es" className={`${anybody.variable} ${vietnam.variable} ${grotesk.variable}`}>
      <body>
        <RegisterSW />
        <AuthGate>{children}</AuthGate>
      </body>
    </html>
  );
}
