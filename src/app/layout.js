import './globals.css';
import AuthGate from '@/components/AuthGate';
import RegisterSW from '@/components/RegisterSW';

export const metadata = {
  title: 'Nahitan POS',
  description: 'Pedidos de mesas, caja y comandas',
  appleWebApp: { capable: true, title: 'Nahitan', statusBarStyle: 'black-translucent' },
  icons: { icon: '/favicon.ico', apple: '/apple-touch-icon.png' },
};

export const viewport = {
  themeColor: '#e85d04',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export default function RootLayout({ children }) {
  return (
    <html lang="es">
      <body>
        <RegisterSW />
        <AuthGate>{children}</AuthGate>
      </body>
    </html>
  );
}
