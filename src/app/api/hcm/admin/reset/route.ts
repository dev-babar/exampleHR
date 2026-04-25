import { NextRequest, NextResponse } from 'next/server';
import { resetStore } from '@/lib/hcm/seed';
import type { HCMErrorPayload } from '@/lib/hcm/types';

export const dynamic = 'force-dynamic';

export async function DELETE(req: NextRequest) {
  const expected = process.env.HCM_ADMIN_SECRET ?? 'dev-secret';
  const provided =
    req.headers.get('x-hcm-admin-secret') ??
    new URL(req.url).searchParams.get('secret');
  if (provided !== expected) {
    const payload: HCMErrorPayload = {
      code: 'UNKNOWN',
      message: 'Unauthorized.',
    };
    return NextResponse.json(payload, { status: 401 });
  }
  resetStore();
  return NextResponse.json({ ok: true });
}
