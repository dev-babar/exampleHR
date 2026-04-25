import { NextRequest, NextResponse } from 'next/server';
import { listRequests } from '@/lib/hcm/seed';
import { delay, singleCellDelayMs } from '@/lib/hcm/simulate';

export const dynamic = 'force-dynamic';

export async function GET(
  _req: NextRequest,
  { params }: { params: { id: string } },
) {
  await delay(singleCellDelayMs() + 50);
  const requests = listRequests(params.id);
  return NextResponse.json({ managerId: params.id, requests });
}
