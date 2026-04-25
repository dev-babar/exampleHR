import { NextRequest, NextResponse } from 'next/server';
import { listEmployeeRequests } from '@/lib/hcm/seed';
import { delay, singleCellDelayMs } from '@/lib/hcm/simulate';
import type { TimeOffRequest } from '@/lib/hcm/types';

export const dynamic = 'force-dynamic';

export async function GET(
  _req: NextRequest,
  { params }: { params: { employeeId: string } },
) {
  await delay(singleCellDelayMs());

  const requests: TimeOffRequest[] = listEmployeeRequests(params.employeeId);
  return NextResponse.json(
    { employeeId: params.employeeId, requests },
    { status: 200 },
  );
}
