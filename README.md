# ExampleHR — Time-Off Module

Take-home assignment implementing the v1.0 TRD (`.docs/ExampleHR_TimeOff_TRD_v1.docx`) for the ExampleHR Time-Off front-end.

> **Status:** Phase 1 complete — Next.js scaffold + mock HCM endpoints. Phases 2–5 add the data layer, UI, Storybook, and tests.

## Stack

- Next.js 14 (App Router) + TypeScript (strict)
- TanStack React Query v5 + Zustand
- Tailwind CSS
- MSW 2 (Phase 4+)
- Storybook 8 (Phase 4)
- Vitest + Testing Library + Playwright (Phase 5)

## Scripts

```bash
pnpm dev              # Next.js dev server (http://localhost:3000) with mock HCM enabled
pnpm build            # Production build
pnpm start            # Start production build
pnpm lint             # ESLint
```

(More scripts — `storybook`, `test`, `test:e2e`, `test:coverage`, `build-storybook` — land in later phases.)

## Mock HCM endpoints (TRD §6)

All endpoints live under `/api/hcm` (configurable via `NEXT_PUBLIC_HCM_BASE_URL`).

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/hcm/balances/:employeeId` | Batch corpus. ~600–900 ms latency, 5 % chance of 503. |
| `GET` | `/api/hcm/balance/:employeeId/:locationId` | Real-time single cell. ~80–150 ms. |
| `PUT` | `/api/hcm/balance/:employeeId/:locationId` | Submit a request decrement. 409 / 422 / 3 % silent failure / 5 % delayed response. |
| `GET` | `/api/hcm/requests/:managerId` | Manager pending list. |
| `PUT` | `/api/hcm/requests/:requestId/decision` | Approve / deny. Re-checks balance before approving. |
| `POST` | `/api/hcm/admin/anniversary-bonus` | Mutates a balance underneath open sessions. |
| `GET` | `/api/hcm/admin/stream` | SSE for `balance:changed` events. |
| `DELETE` | `/api/hcm/admin/reset` | Reset in-memory store (requires `x-hcm-admin-secret`). |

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
| `NEXT_PUBLIC_HCM_BATCH_DELAY` | `800` | Simulated batch latency ms |
| `NEXT_PUBLIC_HCM_SILENT_FAILURE_RATE` | `0.03` | PUT silent-failure probability |
| `NEXT_PUBLIC_HCM_POLL_INTERVAL` | `90000` | Balance corpus polling interval |
| `HCM_ADMIN_SECRET` | `dev-secret` | Auth for admin reset endpoint |

## Project structure (per TRD §3.2)

```
src/
  app/
    api/hcm/...         # Mock HCM route handlers
    page.tsx            # Landing
    (employee)/         # Phase 3
    (manager)/          # Phase 3
  lib/
    hcm/                # Types, client, errors, in-memory store
    query/              # Phase 2 — React Query keys + hooks
    store/              # Phase 2 — Zustand UI store
  components/           # Phase 3
  stories/              # Phase 4
.docs/                  # Assignment + TRD
```
