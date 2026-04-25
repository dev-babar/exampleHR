import { NextRequest, NextResponse } from 'next/server';
import { getRequest, readCell, upsertRequest, writeCell } from '@/lib/hcm/seed';
import { delay, singleCellDelayMs } from '@/lib/hcm/simulate';
import type {
  BalanceCell,
  DecisionBody,
  HCMErrorPayload,
  TimeOffRequest,
} from '@/lib/hcm/types';

export const dynamic = 'force-dynamic';

export async function PUT(
  req: NextRequest,
  { params }: { params: { id: string } },
) {
  let body: DecisionBody;
  try {
    body = (await req.json()) as DecisionBody;
  } catch {
    const payload: HCMErrorPayload = {
      code: 'UNKNOWN',
      message: 'Malformed decision body.',
    };
    return NextResponse.json(payload, { status: 400 });
  }

  await delay(singleCellDelayMs() + 50);

  const request = getRequest(params.id);
  if (!request) {
    const payload: HCMErrorPayload = {
      code: 'UNKNOWN',
      message: 'Request not found.',
    };
    return NextResponse.json(payload, { status: 404 });
  }

  if (request.status !== 'pending') {
    const payload: HCMErrorPayload = {
      code: 'BALANCE_CHANGED',
      message: `Request was already ${request.status}.`,
    };
    return NextResponse.json(payload, { status: 409 });
  }

  // Reservation semantics: the employee's submission already debited the cell
  // (see PUT /api/hcm/balance/:e/:l). On deny we restore the held days; on
  // approve we just finalize the request status — no further balance change.
  const cell = readCell({
    employeeId: request.employeeId,
    locationId: request.locationId,
  });
  if (!cell) {
    const payload: HCMErrorPayload = {
      code: 'UNKNOWN',
      message: 'Balance cell missing for decision.',
    };
    return NextResponse.json(payload, { status: 404 });
  }

  if (body.decision === 'deny') {
    const restored: BalanceCell = {
      ...cell,
      balance: cell.balance + request.days,
      updatedAt: new Date().toISOString(),
    };
    writeCell(restored);

    const updated: TimeOffRequest = {
      ...request,
      status: 'denied',
      decisionNote: body.note,
      decidedAt: new Date().toISOString(),
    };
    upsertRequest(updated);
    return NextResponse.json(updated, { status: 200 });
  }

  const updated: TimeOffRequest = {
    ...request,
    status: 'approved',
    decidedAt: new Date().toISOString(),
    decisionNote: body.note,
  };
  upsertRequest(updated);

  return NextResponse.json(updated, { status: 200 });
}
