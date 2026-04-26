# ExampleHR — Time-Off Module

Take-home assignment implementing the [v1.1 TRD](./.docs/ExampleHR_TimeOff_TRD_v1.1.md) (the [v1.0 docx](./.docs/ExampleHR_TimeOff_TRD_v1.docx) is preserved as historical context) for the ExampleHR Time-Off front-end. The app demonstrates a fast, optimistic UI with reservation semantics on top of a slow, partially-trusted external HCM source of truth — including reconciliation against silent failures, optimistic-concurrency-controlled manager decisions, and SSE-driven cross-view updates.

## Stack

- Next.js 14 (App Router) + TypeScript (strict)
- TanStack React Query v5 (server state) + Zustand (UI state)
- Tailwind CSS
- MSW 2 (browser + node)
- Storybook 8 (`@storybook/react-vite`)
- Vitest + Testing Library + jsdom

## Scripts

```bash
pnpm dev                 # Next.js dev server (http://localhost:3000) — mock HCM enabled
pnpm build               # Production build
pnpm start               # Start production build
pnpm lint                # ESLint
pnpm test                # Vitest (unit + component + integration + API route)
pnpm test:watch          # Vitest watch mode
pnpm test:coverage       # Coverage report (text + html + lcov in coverage/)
pnpm storybook           # Storybook dev (http://localhost:6006)
pnpm build-storybook     # Static Storybook bundle (storybook-static/)
pnpm test-storybook      # Run play() interaction tests against running Storybook on :6006
pnpm test-storybook:ci   # One-shot: build → serve static → wait → run test-runner
```

> First-time setup for `test-storybook` only: `pnpm exec playwright install chromium` (downloads the headless browser the test runner uses).

## Routes

| Route | Description |
| --- | --- |
| `/` | Landing — links to employee + manager dashboards and a quick reference for the mock HCM endpoints. |
| `/employee` | Employee dashboard (TRD §10.1) — RSC-prefetched balance corpus, optimistic submission form, reconciliation banner, toast queue. |
| `/manager` | Manager dashboard (TRD §10.2) — pending request list, real-time balance chip per request, hybrid pre-check approve/deny. |

## Mock HCM endpoints (TRD §6)

All endpoints live under `/api/hcm` (configurable via `NEXT_PUBLIC_HCM_BASE_URL`).

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/hcm/balances/:employeeId` | Batch corpus. ~600–900 ms latency, ~5 % 503. |
| `GET` | `/api/hcm/balance/:employeeId/:locationId` | Real-time single cell. ~80–150 ms. |
| `PUT` | `/api/hcm/balance/:employeeId/:locationId` | Submit a decrement. 409 / 422 / 3 % silent failure / 5 % delayed response. |
| `GET` | `/api/hcm/requests/:id` | Manager pending list (`:id` is the manager id). |
| `PUT` | `/api/hcm/requests/:id/decision` | Approve / deny. Re-checks balance before approving. |
| `POST` | `/api/hcm/admin/anniversary-bonus` | External mutation — adds days underneath open sessions. |
| `GET` | `/api/hcm/admin/stream` | SSE feed of `balance:changed` events. |
| `DELETE` | `/api/hcm/admin/reset` | Reset the in-memory store (requires `?secret=…`). |

### Quick smoke test

```bash
curl -s http://localhost:3000/api/hcm/balances/emp-001 | jq
curl -s http://localhost:3000/api/hcm/balance/emp-001/NYC | jq
curl -s -X PUT http://localhost:3000/api/hcm/balance/emp-001/NYC \
  -H 'Content-Type: application/json' \
  -d '{"days":2,"requestId":"req-test-1","managerId":"mgr-001","employeeName":"Ada Lovelace"}' | jq
curl -s -X POST http://localhost:3000/api/hcm/admin/anniversary-bonus \
  -H 'Content-Type: application/json' \
  -d '{"employeeId":"emp-001","locationId":"NYC","bonusDays":3}' | jq
```

### Seed data

| Employee | Manager | Locations |
| --- | --- | --- |
| `emp-001` Ada Lovelace | `mgr-001` | NYC (12), LON (4), SFO (7) |
| `emp-002` Grace Hopper | `mgr-001` | NYC (9), BER (3) |
| `emp-003` Alan Turing | `mgr-001` | TYO (15), SFO (2) |
| `emp-004` Linus Torvalds | `mgr-002` | LON (10), NYC (5) |

## Environment variables (TRD §12.3)

See `.env.local`:

| Var | Default | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_HCM_BASE_URL` | `/api/hcm` | Base URL for HCM client |
| `NEXT_PUBLIC_HCM_BATCH_DELAY` | `800` | Simulated batch latency (ms) |
| `NEXT_PUBLIC_HCM_SILENT_FAILURE_RATE` | `0.03` | PUT silent-failure probability |
| `NEXT_PUBLIC_HCM_POLL_INTERVAL` | `90000` | Balance corpus polling interval |
| `HCM_ADMIN_SECRET` | `dev-secret` | Gate for admin reset endpoint |

## Project structure (per TRD §3.2)

```
src/
  app/
    api/hcm/...         # Mock HCM route handlers
    employee/page.tsx   # Employee dashboard route
    manager/page.tsx    # Manager dashboard route
    providers.tsx       # React Query provider
  lib/
    hcm/                # Types, client, errors, in-memory store
    query/              # React Query keys + hooks (useBalances, useSubmitRequest, …)
    store/              # Zustand UI store (notifications, in-flight, conflicts)
    util/               # balanceDiff, cn helpers
  components/
    balance/            # BalanceCard, BalanceGrid (+ stories + tests)
    requests/           # RequestForm, RequestCard, BalancePreview (+ stories + tests)
    shared/             # LoadingSkeleton, StalenessBadge, OptimisticToast, ConflictBanner, RequestStatusBadge
  mocks/                # MSW handler matrix + fixtures
  tests/                # Vitest setup, MSW node server, query wrapper
.storybook/             # Storybook config (Vite framework + MSW addon)
```

## Storybook

`pnpm storybook` boots Storybook with MSW intercepting requests using the matrix in `src/mocks/handlers.ts`. Every state listed in TRD §8 has its own story:

- `BalanceCard` — idle, pending, rolled-back, silent-rolled-back, error, stale, in-flight badge
- `BalanceGrid` — empty / populated / partial-pending
- `BalancePreview` — sufficient / insufficient
- `RequestForm` — initial, submitting, conflict-locked, insufficient, with-projection
- `RequestCard` — pending, approving, approved, denied, balance-changed (insufficient), stale-warning
- `ConflictBanner` — conflict raised, no conflict, refresh path
- `StalenessBadge` / `OptimisticToastQueue` — every kind in `NotificationKind`
- `RequestStatusBadge` — pending / approved / denied / pending-confirm

Each interactive story includes a `play` function (TRD §9.2) that asserts visible badges, button states, and toast text via `@storybook/test`.

`pnpm build-storybook` produces a static bundle under `storybook-static/` ready to serve from any host (Chromatic / Vercel / `npx serve`).

## Test suite

`pnpm test` runs the full pyramid (TRD §9.2 + §9.3) and uses MSW (`src/mocks/handlers.ts`) to drive the HCM contract.

| Layer | What it guards |
| --- | --- |
| **Unit** (`src/lib/**/*.test.ts`) | Query key factory, error classifier, balance diff, reservation classifier, Zustand reducers + conflict queue. |
| **Component** (`src/components/**/*.test.tsx`) | Every BalanceCard / RequestForm / RequestCard / EmployeeRequestList / AdminControls variant in isolation, MSW-driven. |
| **Integration** (`src/lib/query/*.test.tsx`) | Optimistic update lifecycle (happy / 409 / 422 / silent failure), reconciliation (no in-flight / pending in-flight / multi-conflict queue), manager approval with OCC `expectedBalance` token, SSE cache patches. |
| **API route** (`src/app/api/**/*.test.ts`) | Server semantics: reservation restore on deny, OCC rejection, employee scoping. |
| **Storybook interactions** | Each story’s `play` function asserts visible state and is executed in CI by `pnpm test-storybook` (Playwright headless via `@storybook/test-runner`). |

`pnpm test:coverage` writes a v8 LCOV + HTML report to `coverage/`. Current run: **90.27 % statements**, **82.46 % branches**, **92.30 % functions**, **100 % on the optimistic lifecycle, reconciliation, store, and util modules** (TRD §13 target met).

## Architectural highlights (mapped to TRD)

- **§4.3 Optimistic lifecycle** — `useSubmitRequest` snapshots the cell + corpus on `onMutate`, sets the optimistic value, on success enters a 5 s confirming window, on `onSettled` re-fetches the single cell and soft-rolls back if it diverges (silent failure path).
- **§5.3 Reconciliation** — `useReconcileBatch` subscribes to the React Query cache; on a fresh corpus it diffs against the previous rows and either pushes a benign info notification or, if any in-flight request touches the changed cell, raises `activeConflict` so the UI can show the banner.
- **§7.2 Hybrid manager approval** — `useDecision` re-fetches the live cell before issuing the PUT; if the live balance is below the requested days it short-circuits with `InsufficientBalanceError`.
- **§11.1 Error classification** — `lib/hcm/errors.ts` maps HTTP status + payload code to typed errors (`InsufficientBalanceError`, `InvalidDimensionError`, `SilentFailureError`, `HCMUnavailableError`, `UnknownHCMError`) with shared user-facing messages.
- **§13 Stale data** — `StalenessBadge` reads `lastSuccessfulPoll` from the UI store and surfaces an amber banner once the threshold is exceeded.

## Deliverables checklist (assignment §What you'll deliver)

- [x] Technical Requirements Document — [`.docs/ExampleHR_TimeOff_TRD_v1.1.md`](./.docs/ExampleHR_TimeOff_TRD_v1.1.md) (v1.0 docx preserved alongside)
- [x] Working app — `pnpm dev` / `pnpm build && pnpm start`
- [x] Test suite + coverage report — `pnpm test`, `pnpm test:coverage` (90.27 % statements; LCOV in `coverage/`)
- [x] Story interaction tests — `pnpm test-storybook` (play functions executed by `@storybook/test-runner`)
- [x] Running Storybook — `pnpm storybook` / static `pnpm build-storybook` → `storybook-static/`
