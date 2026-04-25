import { ManagerDashboard } from './ManagerDashboard';

const DEFAULT_MANAGER_ID = 'mgr-001';

export default function ManagerPage() {
  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-6 px-6 py-10">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-neutral-900">
            Time-off — Manager
          </h1>
          <p className="text-sm text-neutral-500">
            Reviewing requests for {DEFAULT_MANAGER_ID}
          </p>
        </div>
        <a
          href="/employee"
          className="text-sm text-blue-600 underline hover:text-blue-800"
        >
          Switch to employee view →
        </a>
      </header>
      <ManagerDashboard managerId={DEFAULT_MANAGER_ID} />
    </main>
  );
}
