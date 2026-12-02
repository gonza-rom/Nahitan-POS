'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useUsuario } from '@/components/AuthGate';
import { inicioPorRol } from '@/components/AppShell';
import { Cargando } from '@/components/ui';

// Cada rol arranca en su pantalla principal.
export default function Inicio() {
  const u = useUsuario();
  const router = useRouter();
  useEffect(() => {
    router.replace(inicioPorRol(u.rol));
  }, [u.rol, router]);
  return <Cargando />;
}
