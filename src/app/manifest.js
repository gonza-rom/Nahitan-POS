export default function manifest() {
  return {
    name: "Nahitan Burger's · POS",
    short_name: 'Nahitan',
    description: 'Pedidos de mesas, caja, comandas y administración',
    start_url: '/',
    display: 'standalone',
    orientation: 'any',
    background_color: '#fff8f6',
    theme_color: '#421406',
    icons: [
      { src: '/android-chrome-192x192.png', sizes: '192x192', type: 'image/png' },
      { src: '/android-chrome-512x512.png', sizes: '512x512', type: 'image/png' },
    ],
  };
}
