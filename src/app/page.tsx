import Link from 'next/link';

export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col gap-6 px-6 py-16">
      <header>
        <h1 className="text-3xl font-semibold">ExampleHR — Time-Off Module</h1>
        <p className="mt-2 text-sm text-neutral-500">
          Optimistic balances reconciled against an authoritative HCM mock —
          submit, decide, and watch the source of truth catch up in real time.
        </p>
      </header>

      <nav className="flex gap-3 text-sm">
        <Link
          className="rounded-md border border-neutral-300 px-3 py-1.5 font-medium text-neutral-900 hover:bg-neutral-100"
          href="/employee"
        >
          Employee view →
        </Link>
        <Link
          className="rounded-md border border-neutral-300 px-3 py-1.5 font-medium text-neutral-900 hover:bg-neutral-100"
          href="/manager"
        >
          Manager view →
        </Link>
      </nav>

      <section className="rounded-md border border-neutral-200 p-4">
        <h2 className="text-lg font-medium">Mock HCM endpoints</h2>
        <p className="mt-1 text-xs text-neutral-500">
          Backed by an in-memory store with simulated latency, silent
          failures, and SSE for real-time pushes.
        </p>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-neutral-700">
          <li>
            <code>GET /api/hcm/balances/:employeeId</code> — batch corpus
          </li>
          <li>
            <code>GET /api/hcm/balance/:employeeId/:locationId</code> — single
            cell (authoritative read)
          </li>
          <li>
            <code>PUT /api/hcm/balance/:employeeId/:locationId</code> — submit
            (debits the cell)
          </li>
          <li>
            <code>GET /api/hcm/employee-requests/:employeeId</code> — request
            history with manager decisions
          </li>
          <li>
            <code>GET /api/hcm/requests/:managerId</code> — manager queue
          </li>
          <li>
            <code>PUT /api/hcm/requests/:id/decision</code> — approve / deny
            with optimistic-concurrency token
          </li>
          <li>
            <code>GET /api/hcm/admin/stream</code> — SSE channel for
            <code> balance:changed</code> and <code>request:decided</code>
          </li>
          <li>
            <code>POST /api/hcm/admin/anniversary-bonus</code> /{' '}
            <code>DELETE /api/hcm/admin/reset</code> — admin tools
          </li>
        </ul>
      </section>
    </main>
  );
}
