/** @type {import('next').NextConfig} */
const nextConfig = {
  // Permite abrir el servidor de desarrollo desde el celular en la red local.
  allowedDevOrigins: ['192.168.*.*', '10.*.*.*'],
};

export default nextConfig;
