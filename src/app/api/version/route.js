// Versión del deploy actual: la usan las pantallas abiertas para saber si hay que recargar.
export const dynamic = 'force-dynamic';

export function GET() {
  return Response.json(
    { version: process.env.VERCEL_GIT_COMMIT_SHA || null },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
