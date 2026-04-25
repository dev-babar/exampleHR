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

  if (body.decision === 'deny') {
    const updated: TimeOffRequest = {
      ...request,
      status: 'denied',
      decisionNote: body.note,
      decidedAt: new Date().toISOString(),
    };
    upsertRequest(updated);
    return NextResponse.json(updated, { status: 200 });
  }

  const cell = readCell({
    employeeId: request.employeeId,
    locationId: request.locationId,
  });
  if (!cell) {
    const payload: HCMErrorPayload = {
      code: 'UNKNOWN',
      message: 'Balance cell missing for approval.',
    };
    return NextResponse.json(payload, { status: 404 });
  }

  if (cell.balance < request.days) {
    const payload: HCMErrorPayload = {
      code: 'INSUFFICIENT_BALANCE',
      message: `Cannot approve: balance ${cell.balance} is below requested ${request.days}.`,
      detail: { balance: cell.balance, requested: request.days },
    };
    return NextResponse.json(payload, { status: 409 });
  }

  const updatedCell: BalanceCell = {
    ...cell,
    balance: cell.balance - request.days,
    updatedAt: new Date().toISOString(),
  };
  writeCell(updatedCell);

  const updated: TimeOffRequest = {
    ...request,
    status: 'approved',
    decidedAt: new Date().toISOString(),
    decisionNote: body.note,
  };
  upsertRequest(updated);

  return NextResponse.json(updated, { status: 200 });
}
