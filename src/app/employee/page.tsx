import { EmployeeDashboard } from './EmployeeDashboard';

const DEFAULT_EMPLOYEE = {
  employeeId: 'emp-001',
  employeeName: 'Ada Lovelace',
  managerId: 'mgr-001',
};

export default function EmployeePage() {
  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-6 px-6 py-10">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-neutral-900">
            Time-off — Employee
          </h1>
          <p className="text-sm text-neutral-500">
            Signed in as {DEFAULT_EMPLOYEE.employeeName} ({DEFAULT_EMPLOYEE.employeeId})
          </p>
        </div>
        <a
          href="/manager"
          className="text-sm text-blue-600 underline hover:text-blue-800"
        >
          Switch to manager view →
        </a>
      </header>
      <EmployeeDashboard {...DEFAULT_EMPLOYEE} />
    </main>
  );
}
