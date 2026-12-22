import { NextResponse } from 'next/server';
import { getTursoClient } from '../../../../lib/mongodb';
import { registrationAvailable } from '../../../../lib/registration-readiness.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const available = await registrationAvailable(getTursoClient);
  return NextResponse.json({ available }, { headers: { 'Cache-Control': 'no-store' } });
}
