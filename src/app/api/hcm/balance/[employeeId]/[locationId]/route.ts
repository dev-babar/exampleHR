import { NextRequest, NextResponse } from 'next/server';
import {
  isValidDimension,
  locationName,
  readCell,
  upsertRequest,
  writeCell,
} from '@/lib/hcm/seed';
import {
  delay,
  shouldHappen,
  silentFailureRate,
  singleCellDelayMs,
  SUBMIT_DELAY_RATE,
} from '@/lib/hcm/simulate';
import type {
  BalanceCell,
  HCMErrorPayload,
  SubmitRequestBody,
  TimeOffRequest,
} from '@/lib/hcm/types';

export const dynamic = 'force-dynamic';

interface RouteParams {
  params: { employeeId: string; locationId: string };
}

export async function GET(_req: NextRequest, { params }: RouteParams) {
  await delay(singleCellDelayMs());
  const cell = readCell(params);
  if (!cell) {
    if (!isValidDimension(params.employeeId, params.locationId)) {
      const payload: HCMErrorPayload = {
        code: 'INVALID_DIMENSION',
        message: 'Employee/location combination is not registered in HCM.',
      };
      return NextResponse.json(payload, { status: 422 });
    }
    const payload: HCMErrorPayload = {
      code: 'UNKNOWN',
      message: 'Balance cell is missing.',
    };
    return NextResponse.json(payload, { status: 404 });
  }
  return NextResponse.json(cell, { status: 200 });
}

export async function PUT(req: NextRequest, { params }: RouteParams) {
  let body: SubmitRequestBody;
  try {
    body = (await req.json()) as SubmitRequestBody;
  } catch {
    const payload: HCMErrorPayload = {
      code: 'UNKNOWN',
      message: 'Malformed request body.',
    };
    return NextResponse.json(payload, { status: 400 });
  }

  if (typeof body.days !== 'number' || body.days <= 0 || !body.requestId) {
    const payload: HCMErrorPayload = {
      code: 'UNKNOWN',
      message: 'days and requestId are required.',
      requestId: body?.requestId,
    };
    return NextResponse.json(payload, { status: 400 });
  }

  if (shouldHappen(SUBMIT_DELAY_RATE)) {
    await delay(3000 + Math.floor(Math.random() * 2000));
  } else {
    await delay(singleCellDelayMs());
  }

  if (!isValidDimension(params.employeeId, params.locationId)) {
    const payload: HCMErrorPayload = {
      code: 'INVALID_DIMENSION',
      message: 'Location is not a valid dimension for this employee.',
      requestId: body.requestId,
    };
    return NextResponse.json(payload, { status: 422 });
  }

  const cell = readCell(params);
  if (!cell) {
    const payload: HCMErrorPayload = {
      code: 'UNKNOWN',
      message: 'Balance cell is missing.',
      requestId: body.requestId,
    };
    return NextResponse.json(payload, { status: 404 });
  }

  if (cell.balance < body.days) {
    const payload: HCMErrorPayload = {
      code: 'INSUFFICIENT_BALANCE',
      message: `Insufficient balance: have ${cell.balance}, requested ${body.days}.`,
      requestId: body.requestId,
      detail: { balance: cell.balance, requested: body.days },
    };
    return NextResponse.json(payload, { status: 409 });
  }

  if (shouldHappen(silentFailureRate())) {
    const request: TimeOffRequest = {
      requestId: body.requestId,
      employeeId: params.employeeId,
      employeeName: body.employeeName ?? params.employeeId,
      managerId: body.managerId,
      locationId: params.locationId,
      locationName: locationName(params.locationId),
      days: body.days,
      status: 'pending',
      createdAt: new Date().toISOString(),
      balanceAtRequest: cell.balance,
    };
    upsertRequest(request);
    return NextResponse.json(cell, { status: 200 });
  }

  const updated: BalanceCell = {
    ...cell,
    balance: cell.balance - body.days,
    updatedAt: new Date().toISOString(),
  };
  writeCell(updated);

  const request: TimeOffRequest = {
    requestId: body.requestId,
    employeeId: params.employeeId,
    employeeName: body.employeeName ?? params.employeeId,
    managerId: body.managerId,
    locationId: params.locationId,
    locationName: locationName(params.locationId),
    days: body.days,
    status: 'pending',
    createdAt: new Date().toISOString(),
    balanceAtRequest: cell.balance,
  };
  upsertRequest(request);

  return NextResponse.json(updated, { status: 200 });
}
