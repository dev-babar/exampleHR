import type { NextRequest } from 'next/server';
import { getEvents } from '@/lib/hcm/seed';
import type { BalanceCell, TimeOffRequest } from '@/lib/hcm/types';

export const dynamic = 'force-dynamic';

export async function GET(_req: NextRequest) {
  const events = getEvents();
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    start(controller) {
      const sendBalance = (data: BalanceCell) => {
        controller.enqueue(
          encoder.encode(
            `event: balance:changed\ndata: ${JSON.stringify(data)}\n\n`,
          ),
        );
      };
      const sendDecision = (data: TimeOffRequest) => {
        controller.enqueue(
          encoder.encode(
            `event: request:decided\ndata: ${JSON.stringify(data)}\n\n`,
          ),
        );
      };
      events.on('balance:changed', sendBalance);
      events.on('request:decided', sendDecision);
      const heartbeat = setInterval(() => {
        controller.enqueue(encoder.encode(': ping\n\n'));
      }, 15000);

      const close = () => {
        clearInterval(heartbeat);
        events.off('balance:changed', sendBalance);
        events.off('request:decided', sendDecision);
        try {
          controller.close();
        } catch {
          // already closed
        }
      };

      const signal = (_req as unknown as { signal?: AbortSignal }).signal;
      signal?.addEventListener('abort', close);
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    },
  });
}
