import { NextRequest, NextResponse } from 'next/server';
import { locationName, readCell, writeCell } from '@/lib/hcm/seed';
import type { BalanceCell, HCMErrorPayload } from '@/lib/hcm/types';

export const dynamic = 'force-dynamic';

interface BonusBody {
  employeeId: string;
  locationId: string;
  bonusDays: number;
}

export async function POST(req: NextRequest) {
  let body: BonusBody;
  try {
    body = (await req.json()) as BonusBody;
  } catch {
    const payload: HCMErrorPayload = {
      code: 'UNKNOWN',
      message: 'Malformed body.',
    };
    return NextResponse.json(payload, { status: 400 });
  }

  if (
    !body.employeeId ||
    !body.locationId ||
    typeof body.bonusDays !== 'number' ||
    body.bonusDays <= 0
  ) {
    const payload: HCMErrorPayload = {
      code: 'UNKNOWN',
      message: 'employeeId, locationId, and positive bonusDays are required.',
    };
    return NextResponse.json(payload, { status: 400 });
  }

  const existing = readCell(body);
  const updated: BalanceCell = existing
    ? {
        ...existing,
        balance: existing.balance + body.bonusDays,
        updatedAt: new Date().toISOString(),
      }
    : {
        employeeId: body.employeeId,
        locationId: body.locationId,
        locationName: locationName(body.locationId),
        balance: body.bonusDays,
        updatedAt: new Date().toISOString(),
      };
  writeCell(updated);

  return NextResponse.json(updated, { status: 200 });
}
