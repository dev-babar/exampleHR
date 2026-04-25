import Link from 'next/link';

export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col gap-6 px-6 py-16">
      <header>
        <h1 className="text-3xl font-semibold">ExampleHR — Time-Off Module</h1>
        <p className="mt-2 text-sm text-neutral-500">
          Phase 1 scaffold. Mock HCM endpoints are live; UI lands in Phase 3.
        </p>
      </header>

      <section className="rounded-md border border-neutral-200 p-4">
        <h2 className="text-lg font-medium">Try the mock HCM</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-neutral-700">
          <li>
            <code>GET /api/hcm/balances/emp-001</code> — batch corpus
          </li>
          <li>
            <code>GET /api/hcm/balance/emp-001/NYC</code> — single cell
          </li>
          <li>
            <code>PUT /api/hcm/balance/emp-001/NYC</code> — submit (body:
            {' '}
            <code>{`{ days, requestId, managerId, employeeName }`}</code>)
          </li>
          <li>
            <code>GET /api/hcm/requests/mgr-001</code> — manager pending list
          </li>
          <li>
            <code>POST /api/hcm/admin/anniversary-bonus</code> — bump a balance
          </li>
        </ul>
      </section>

      <nav className="flex gap-4 text-sm">
        <Link className="underline" href="/employee">
          Employee view
        </Link>
        <Link className="underline" href="/manager">
          Manager view
        </Link>
      </nav>
    </main>
  );
}
