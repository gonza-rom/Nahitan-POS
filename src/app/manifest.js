export default function manifest() {
  return {
    name: 'Nahitan POS',
    short_name: 'Nahitan',
    description: 'Pedidos de mesas, caja y comandas',
    start_url: '/',
    display: 'standalone',
    orientation: 'any',
    background_color: '#f5f5f4',
    theme_color: '#e85d04',
    icons: [
      { src: '/android-chrome-192x192.png', sizes: '192x192', type: 'image/png' },
      { src: '/android-chrome-512x512.png', sizes: '512x512', type: 'image/png' },
    ],
  };
}
