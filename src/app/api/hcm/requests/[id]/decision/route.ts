import { NextRequest, NextResponse } from 'next/server';
import {
  getEvents,
  getRequest,
  readCell,
  upsertRequest,
  writeCell,
} from '@/lib/hcm/seed';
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

  // Optimistic-concurrency check (TRD §7.2). If the client sends the cell
  // value it observed at decision time, we reject when HCM has moved underneath
  // them — closing the small race window between the manager's pre-check and
  // the PUT.
  if (
    typeof body.expectedBalance === 'number' &&
    body.expectedBalance !== cell.balance
  ) {
    const payload: HCMErrorPayload = {
      code: 'BALANCE_CHANGED',
      message: `Balance changed since you opened the request: expected ${body.expectedBalance}, found ${cell.balance}.`,
      detail: { expected: body.expectedBalance, current: cell.balance },
    };
    return NextResponse.json(payload, { status: 409 });
  }

  const events = getEvents();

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
    events.emit('request:decided', updated);
    return NextResponse.json(updated, { status: 200 });
  }

  const updated: TimeOffRequest = {
    ...request,
    status: 'approved',
    decidedAt: new Date().toISOString(),
    decisionNote: body.note,
  };
  upsertRequest(updated);
  events.emit('request:decided', updated);

  return NextResponse.json(updated, { status: 200 });
}
