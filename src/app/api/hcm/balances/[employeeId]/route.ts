import { NextRequest, NextResponse } from 'next/server';
import { readCorpus } from '@/lib/hcm/seed';
import {
  BATCH_FAILURE_RATE,
  batchDelayMs,
  delay,
  shouldHappen,
} from '@/lib/hcm/simulate';
import type { BalanceCorpus, HCMErrorPayload } from '@/lib/hcm/types';

export const dynamic = 'force-dynamic';

export async function GET(
  _req: NextRequest,
  { params }: { params: { employeeId: string } },
) {
  await delay(batchDelayMs());

  if (shouldHappen(BATCH_FAILURE_RATE)) {
    const payload: HCMErrorPayload = {
      code: 'HCM_UNAVAILABLE',
      message: 'HCM batch corpus is temporarily unavailable.',
    };
    return NextResponse.json(payload, { status: 503 });
  }

  const rows = readCorpus(params.employeeId);
  const body: BalanceCorpus = {
    employeeId: params.employeeId,
    rows,
    fetchedAt: new Date().toISOString(),
  };
  return NextResponse.json(body, { status: 200 });
}
