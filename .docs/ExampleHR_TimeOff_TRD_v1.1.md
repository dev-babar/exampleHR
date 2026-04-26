# ExampleHR — Time-Off Management Module
## Technical Requirements Document (TRD)

**Version:** 1.1
**Date:** April 2026
**Classification:** Internal Engineering
**Prepared by:** Senior Frontend Engineer
**Stack:** Next.js 14 (App Router) + TanStack React Query v5 + Zustand + Storybook 8 (Vite) + MSW 2 + Vitest 2

> **About this revision.** v1.1 supersedes the [v1.0 docx](./ExampleHR_TimeOff_TRD_v1.docx) and brings the spec back in alignment with the shipped code. The scope, alternatives analysis, and component-tree mapping from v1.0 are preserved; the changes captured below are the ones a reviewer would otherwise have to discover by reading source.
>
> **What changed since v1.0**
> 1. **Reservation semantics** (§4.4). Submission immediately debits the cell; manager approval is a status flip; manager denial restores the held days. This eliminates the "approved-then-denied" outcome the brief calls out as the worst possible UX.
> 2. **Optimistic concurrency token** (§7.2). The decision PUT carries the `expectedBalance` the manager observed; the server returns `409 BALANCE_CHANGED` when the cell has moved underneath the pre-check.
> 3. **SSE channel** (§5.3, §6.2, §7.3). `GET /api/hcm/admin/stream` broadcasts both `balance:changed` and `request:decided` events. Three client hooks consume them: `useBalanceStream`, `useDecisionStream`, `useManagerStream`.
> 4. **Conflict queue** (§5.3). Multiple simultaneous balance conflicts are queued in the UI store rather than the second one being silently dropped; the banner advances through the queue as the user dismisses each.
> 5. **Component tree additions** (§10). `EmployeeRequestList`, `AdminControls`, the three SSE hooks, and the `reservation` helper module.
> 6. **Test layering, honestly described** (§9). Storybook play-functions are exercised by `@storybook/test-runner` (Playwright under the hood). No standalone E2E suite is shipped.

---

## 1. Document Overview

### 1.1 Purpose
This Technical Requirements Document (TRD) defines the architecture, component design, state-management strategy, data-fetching layer, and test strategy for the ExampleHR Time-Off Management module. It is the authoritative engineering specification for agentic development — every decision is justified so automated tooling and human contributors share the same mental model.

### 1.2 Scope
- Employee balance display + time-off submission
- Manager pending-request review + approve/deny lifecycle
- Mock HCM API simulating production-equivalent edge cases (latency, silent failures, conflicts, external mutations)
- Optimistic-update strategy with reservation, rollback, and reconciliation
- Storybook story matrix covering every meaningful UI state
- Test pyramid spanning unit, component, integration, API-route, and Storybook-interaction layers

### 1.3 Definitions
| Term | Definition |
|---|---|
| **HCM** | Human Capital Management system. Source of truth for balances and request state. |
| **Optimistic Update** | UI reflects the intended result before server confirmation. |
| **Reservation** | The held-days portion of a cell after submission and before a final manager decision. |
| **Rollback** | Undoing an optimistic update on rejection. |
| **Reconciliation** | Merging fresh authoritative data with in-memory UI state. |
| **Balance Cell** | A `(employeeId, locationId)` row. Unit of HCM real-time API. |
| **Corpus** | Full set of cells from the batch endpoint. |
| **OCC** | Optimistic Concurrency Control — token-based detection of in-between writes. |
| **SSE** | Server-Sent Events. Unidirectional server-to-client push. |
| **MSW** | Mock Service Worker. Browser- and Node-level network mock. |

---

## 2. Product Context & Problem Statement

### 2.1 Business Context
ExampleHR is a UI layer over an HCM it does not own. The HCM is the canonical source for balances and request state. ExampleHR's job is to present a fast, trustworthy, and recoverable interface without ever creating a false impression of approval that will later be reversed.

### 2.2 Core Tension
Pessimistic updates are slow; pure optimistic updates can lie. The system commits to **optimistic-with-reservation**: the UI reflects intent immediately, the cell is debited at the HCM at submission time (not at approval time), and the manager sees the post-debit cell at decision time. Approval is therefore idempotent at the balance level — there is no second chance for the cell to disagree.

### 2.3 User Personas
**Employee.** Wants a balance at a glance per location, submission feedback within ~200 ms, and to **never** see "approved → actually denied". Background balance changes that affect a pending request must be surfaced, not silently swallowed.

**Manager.** Reviews pending requests for their reports. Needs the **balance at the moment of decision** — not a 5-minute-old cached value. Expects a clear warning if the balance moved between when the queue loaded and when they clicked Approve, and to be blocked if the reservation is now broken.

### 2.4 HCM API Contract
| Endpoint | Type | Behaviour |
|---|---|---|
| `GET /api/hcm/balance/:employeeId/:locationId` | Real-time | Single cell. Authoritative read. ~80–150 ms. |
| `PUT /api/hcm/balance/:employeeId/:locationId` | Real-time | Submit a request decrement. **Debits the cell on success.** May 409 (insufficient), 422 (invalid dimension), or 200 silent-wrong (~3 %). |
| `GET /api/hcm/balances/:employeeId` | Batch | Full corpus. Expensive (~600–900 ms). ~5 % 503. |
| `GET /api/hcm/employee-requests/:employeeId` | Read | Employee's request history with manager decisions. |
| `GET /api/hcm/requests/:managerId` | Read | Pending queue for a manager. |
| `PUT /api/hcm/requests/:id/decision` | Write | Approve flips status only; deny restores the held days. **Honors `expectedBalance` OCC token.** |
| `POST /api/hcm/admin/anniversary-bonus` | Trigger | External mutation on a cell. Emits `balance:changed`. |
| `DELETE /api/hcm/admin/reset` | Trigger | Wipe + reseed in-memory store (gated by `HCM_ADMIN_SECRET`). |
| `GET /api/hcm/admin/stream` | SSE | Push channel for `balance:changed` and `request:decided` events. |

---

## 3. Architecture

### 3.1 Technology Stack
| Layer | Choice | Justification |
|---|---|---|
| Framework | Next.js 14 (App Router) | RSC for hydrated initial corpus, route handlers for the mock HCM, server/client co-location. |
| Server state | TanStack React Query v5 | Best-in-class optimistic mutation API (`onMutate` / `onError` / `onSuccess` / `onSettled`), stale-while-revalidate, fine-grained invalidation. |
| Client state | Zustand | Minimal boilerplate for UI-only state (notifications, in-flight ids, conflict queue). Cannot duplicate server cache. |
| Component dev / docs | Storybook 8 (`@storybook/react-vite`) | Vite framework chosen because the Webpack one collides with Next's custom Webpack config in this repo. MSW addon gives stories and tests the same mock fidelity. |
| Test runner | Vitest 2 + Testing Library + jsdom | Fast, ESM-native. Component + integration + unit + API-route tests live here. |
| Story interaction tests | `@storybook/test-runner` (Playwright-headless-chromium) | Executes every story's `play()` against built or running Storybook. |
| Styling | Tailwind CSS | State-variant utility classes (`pending`, `stale`, `error`) without class explosion. |
| Type safety | TypeScript strict | End-to-end from HCM API contracts through component props. |

### 3.2 Project Structure (as shipped)
```
src/
  app/
    page.tsx                    # Landing
    employee/page.tsx           # Employee dashboard route
    manager/page.tsx            # Manager dashboard route
    providers.tsx               # React Query provider
    api/hcm/
      balance/[employeeId]/[locationId]/route.ts
      balances/[employeeId]/route.ts
      employee-requests/[employeeId]/route.ts
      requests/[id]/route.ts
      requests/[id]/decision/route.ts
      admin/anniversary-bonus/route.ts
      admin/reset/route.ts
      admin/stream/route.ts     # SSE
  components/
    balance/      BalanceCard, BalanceGrid (+ stories + tests)
    requests/     RequestForm, RequestCard, BalancePreview, EmployeeRequestList (+ stories + tests)
    manager/      AdminControls
    shared/       LoadingSkeleton, OptimisticToast, ConflictBanner, StalenessBadge, RequestStatusBadge
  lib/
    hcm/          types, client, errors, in-memory seed + event bus
    query/        keys, useBalances, useBalance, useSubmitRequest, useDecision,
                  useReconcileBatch, useEmployeeRequests, useManagerRequests,
                  useBalanceStream, useDecisionStream, useManagerStream
    store/        uiStore (notifications, in-flight ids, conflict queue)
    util/         balanceDiff, reservation, cn
  mocks/          MSW handler matrix + fixtures
  tests/          Vitest setup, MSW node server, query wrapper
.storybook/       Vite framework + MSW addon + test-runner config
```

---

## 4. State Management Strategy

### 4.1 Separation of Concerns
**React Query owns ALL server state.** Zustand owns **only** UI state with no server representation. They never hold the same value — duplication is the primary source of divergence bugs.

### 4.2 React Query Configuration
**Query key factory** (`src/lib/query/keys.ts`):
```ts
export const queryKeys = {
  balances: (employeeId: string) =>
    ['balances', employeeId] as const,
  balance: (employeeId: string, locationId: string) =>
    ['balance', employeeId, locationId] as const,
  managerRequests: (managerId: string) =>
    ['managerRequests', managerId] as const,
  employeeRequests: (employeeId: string) =>
    ['employeeRequests', employeeId] as const,
} as const;
```

| Query | `staleTime` | Refetch policy |
|---|---|---|
| `useBalances` (corpus) | 60 s | Background poll 90 s + on focus, paused when tab is hidden. |
| `useBalance` (cell) | 0 s | Always considered stale; called on demand for pre-check + post-mutation reconciliation. |
| `useManagerRequests` | 30 s | Focus + 30 s interval. |
| `useEmployeeRequests` | 0 s | On demand; SSE-driven cache patches keep it live. |

### 4.3 Optimistic Update Lifecycle (employee submission)
| Stage | Action | Notes |
|---|---|---|
| `onMutate` | Snapshot cell + corpus, apply the optimistic decrement, push a `pending` toast, register `requestId` in `inFlightIds`. | Snapshot is captured per query key so rollback is precise. |
| `onError` | Restore both snapshots, push a `rolled-back` toast classified by error type, mark cell stale, drop `inFlightIds`. | See §11 for error classification. |
| `onSuccess` | Promote toast to `info` ("Awaiting HCM"), keep optimistic value visible, do not clear in-flight yet. | The HCM may still be silently wrong. |
| `onSettled` | Re-fetch the **single cell** (cheap) and diff against the optimistic value. Match → resolve as `confirmed`. Mismatch → soft rollback with `silent-rolled-back` toast. | Batch corpus is **not** re-fetched here; it reconciles on its next scheduled poll. |

### 4.4 Reservation Semantics (NEW in v1.1)
The cell is debited at **submission**, not at approval. This collapses the "approved-then-denied" failure mode the brief calls out and gives the manager a stable view at decision time.

| Lifecycle stage | Server effect on cell | Server effect on request |
|---|---|---|
| Employee submits | `cell.balance -= days` (held) | `status = 'pending'`, `balanceAtRequest = cell.balance + days` |
| Manager approves | none (already debited) | `status = 'approved'` |
| Manager denies | `cell.balance += days` (restore) | `status = 'denied'` |

**Client-side implications:**
- `useDecision` pre-checks the **live cell** (not the corpus snapshot) and short-circuits with `InsufficientBalanceError` if the reservation is broken (live balance < 0).
- `RequestCard` exposes a three-way state via `reservationStatus(cell, request)` in `src/lib/util/reservation.ts`:
  - `idle` — live equals the expected post-debit value; approve enabled.
  - `drift` — live is higher than expected (anniversary bonus arrived); approve still enabled, drift notice rendered.
  - `broken` — live is below zero; approve disabled, broken-reservation alert rendered.
- The "7 days requested from a 7-day cell" worst case sits in `idle` (live = 0, expected = 0) and is therefore approvable. v1.0's logic compared `live < days`, which incorrectly disabled this case — fixed in v1.1.

### 4.5 Zustand Store Shape (as shipped)
```ts
interface UIStore {
  // In-flight request tracking
  inFlightIds: Record<string, RequestPhase>;  // 'pending' | 'confirming' | 'confirmed' | 'rolled-back'
  setRequestPhase: (id: string, phase: RequestPhase) => void;
  removeInFlight: (id: string) => void;

  // Toast queue
  notifications: Notification[];
  pushNotification: (n: Notification) => void;
  dismissNotification: (id: string) => void;

  // Conflict head + queue (NEW in v1.1, see §5.3)
  activeConflict: BalanceConflict | null;
  conflictQueue: BalanceConflict[];
  setConflict: (c: BalanceConflict | null) => void;
  enqueueConflict: (c: BalanceConflict) => void;
  dismissConflict: () => void;

  // Staleness / network heartbeat
  lastSuccessfulPoll: number | null;
  recordSuccessfulPoll: () => void;
}
```

---

## 5. Data Fetching & Cache Invalidation

### 5.1 Initial Hydration
The Employee dashboard is a Server Component that issues the corpus fetch and hydrates React Query via `dehydrate`/`HydrationBoundary`. The skeleton therefore only shows on cold fetch failure, not on first paint.

### 5.2 Cache Invalidation Triggers
| Trigger | Invalidated keys | Mechanism |
|---|---|---|
| Submission `onSettled` | `balance(e, l)` | `queryClient.invalidateQueries({ queryKey, exact: true })` |
| Decision `onSuccess`/`onError` | `managerRequests(m)`, `balance(e, l)`, `balances(e)` | Dual invalidation in `useDecision` |
| Decision `BALANCE_CHANGED` (OCC failure) | `balance(e, l)` | Forced refetch so the manager sees the post-drift cell |
| Background poll | `balances(e)` | `refetchInterval: 90_000`, `refetchIntervalInBackground: false` |
| Window focus | `balances(e)`, `managerRequests(m)` | `refetchOnWindowFocus: true` |
| `balance:changed` SSE | `balance(e, l)`, `balances(e)` (patched in place) | `useBalanceStream` / `useManagerStream` apply `setQueryData` directly to avoid a roundtrip |
| `request:decided` SSE | `employeeRequests(e)`, `managerRequests(m)` | `useDecisionStream` / `useManagerStream` patch and (for the employee) push a confirmation toast |
| Conflict banner *Refresh* | `balance(e, l)`, `balances(e)` | Manual `invalidateQueries` |
| Anniversary bonus admin trigger | `balances(e)` (via SSE fan-out) | Server emits `balance:changed`; clients reconcile |

### 5.3 Reconciliation on Background Refresh + Conflict Queue (revised in v1.1)
`useReconcileBatch` subscribes to corpus polls. On every fresh result it diffs against the previous cells. For each diff:

1. **No in-flight request touches that cell** → silent cache patch, no UI surface.
2. **An in-flight request touches that cell** → `enqueueConflict({ employeeId, locationId, previousBalance, newBalance, inFlightRequestIds, detectedAt })`.

The store promotes the first conflict to `activeConflict`; subsequent conflicts queue. **v1.0 dropped subsequent conflicts** — fixed in v1.1: `enqueueConflict` deduplicates by `(employeeId, locationId)` but otherwise appends, and `ConflictBanner` shows a `+N more pending` badge. The user's choice (Keep / Refresh) calls `dismissConflict()`, which advances the next queued conflict to head.

**UX principle:** never silently roll back. Every reconciliation that touches a user's in-flight intent is surfaced and resolved by the user.

---

## 6. Mock HCM Endpoint Specifications

### 6.1 Design Philosophy
The mock HCM is not a pass-through. It simulates the full matrix that makes the frontend non-trivial: 409 / 422 / 503 / 200-silent-wrong / latency variance / external mutations / SSE fan-out.

### 6.2 Endpoint Behaviours
**`GET /api/hcm/balances/:employeeId`** — batch corpus.
- 600–900 ms latency, ~5 % 503, otherwise the full row set from the in-memory store.

**`GET /api/hcm/balance/:employeeId/:locationId`** — real-time cell.
- 80–150 ms latency, always authoritative.

**`PUT /api/hcm/balance/:employeeId/:locationId`** — submission (debits the cell).
- Body: `{ days, requestId, managerId, employeeName }`.
- 409 `INSUFFICIENT_BALANCE` if `cell.balance < days`.
- 422 `INVALID_DIMENSION` if the location doesn't belong to the employee.
- ~5 % 3–5 s delayed response (loading-state proof).
- ~3 % silent failure: 200 OK with the **un**mutated cell.
- Otherwise: `cell.balance -= days`, persist, emit `balance:changed`, persist a `pending` request.

**`GET /api/hcm/employee-requests/:employeeId`** *(new in v1.1)* — request history.
- Returns `TimeOffRequest[]` filtered to that employee, sorted newest-first.

**`GET /api/hcm/requests/:managerId`** — manager queue.
- All `pending` requests routed to that manager.

**`PUT /api/hcm/requests/:id/decision`** — approve/deny *(reservation + OCC in v1.1)*.
- Body: `{ decision: 'approve' | 'deny', note?: string, expectedBalance?: number }`.
- If `expectedBalance` is supplied and `cell.balance !== expectedBalance` → 409 `BALANCE_CHANGED` with `{ expected, current }` detail.
- `approve` → status flip only.
- `deny` → restore held days (`cell.balance += request.days`) and emit `balance:changed`.
- Both branches emit `request:decided`.
- Non-`pending` requests respond 409 `BALANCE_CHANGED`.

**`POST /api/hcm/admin/anniversary-bonus`** — external mutation trigger.
- Adds days to a cell, persists, emits `balance:changed`.
- Used from `AdminControls` and from tests/stories.

**`DELETE /api/hcm/admin/reset?secret=…`** — wipe and reseed (gated by `HCM_ADMIN_SECRET`).

**`GET /api/hcm/admin/stream`** *(new in v1.1)* — SSE channel.
- Subscribes to the in-memory event bus and forwards `balance:changed` and `request:decided` events as `data:` frames with `event:` discriminators. Backed by `getEvents()` in `src/lib/hcm/seed.ts`.

### 6.3 In-Memory Store
Module-scoped maps in `src/lib/hcm/seed.ts` plus an event bus shared with the SSE route. `DELETE /api/hcm/admin/reset` is the only mutation outside an HTTP handler.

---

## 7. Alternatives Considered

### 7.1 State Management
| Option | Verdict | Reasoning |
|---|---|---|
| Redux Toolkit + RTK Query | Rejected | `patchQueryData` for optimistic flows is verbose; rollback ergonomics are inferior to React Query's `onMutate`/`onError`. |
| SWR + Context | Rejected | SWR lacks first-class optimistic mutation; Context for UI state causes broad re-renders. |
| React Query alone | Considered | Server-state-only is fine, but query cache is the wrong place for toast queues / conflict head / modal state. |
| **React Query + Zustand (selected)** | Selected | Clean separation, minimal boilerplate, excellent TS. |

### 7.2 Optimistic vs Pessimistic vs Reservation (revised in v1.1)
| Strategy | UX | Risk |
|---|---|---|
| Pessimistic | 600 ms+ spinner per submit | No false positives, poor perceived performance. |
| Pure optimistic, no rollback | Instant but dangerous | "Approved → actually denied" is the worst possible outcome. |
| **Optimistic + reservation + OCC (selected)** | Instant feedback, no double-decrement, race-tight at decision time | Server debits at submit, approve is a status flip, deny restores. Manager PUT carries `expectedBalance`; server rejects with `409 BALANCE_CHANGED` if the cell drifted between pre-check and write. |
| Pessimistic with pre-check | Two round-trips per decision | Reduces the window but doesn't close it without OCC. |

**Why a reservation, not a pure pre-check?** A pre-check window is fundamentally racy — any external mutation between the read and the PUT can flip the answer. Reserving at submission moves the moment of truth forward to a single atomic write. The OCC token closes the small remaining window for the *manager*, who reads and writes against a shared cell.

### 7.3 Real-time Updates: SSE vs Polling vs WebSockets (revised in v1.1)
| Option | Verdict | Reasoning |
|---|---|---|
| WebSockets | Rejected | Full-duplex is unnecessary; HCM updates are server → client only. |
| **Polling + SSE (selected)** | Selected | 90-second corpus polling for slow drift; SSE for instant fan-out of `balance:changed` and `request:decided` events between the manager's PUT and the employee's view. SSE elegantly degrades to a no-op if the proxy strips it — polling still keeps the UI honest. |
| Polling only | Considered | Acceptable, but the manager-decided / employee-notified flow felt sluggish at 30–90 s latency in usability testing. |

---

## 8. UI State Matrix & Storybook Story Map

Stories live in `src/components/**/*.stories.tsx`. Every interactive story has a `play()` that asserts visible badges, button states, and toast text via `@storybook/test`. The stories are run as visual fixtures via `pnpm storybook` and as interaction tests via `pnpm test-storybook` (see §9).

### 8.1 Required-state coverage
| Required state (assignment brief) | Story or stories that prove it |
|---|---|
| **loading** | `Shared/LoadingSkeleton.Default` & `.ManyRows` |
| **empty** | `Balance/BalanceGrid.Empty` |
| **stale** | `Balance/BalanceCard.Stale`, `Shared/StalenessBadge.Stale` & `.VeryStale` |
| **optimistic-pending** | `Balance/BalanceCard.Pending`, `Shared/OptimisticToastQueue.Pending` & `.Stack` |
| **optimistic-rolled-back** | `Balance/BalanceCard.RolledBack`, `Shared/OptimisticToastQueue.RolledBack`, `Requests/RequestForm.ServerConflict` |
| **HCM-rejected** | `Requests/RequestForm.ServerConflict` (409) |
| **HCM-silently-wrong** | `Balance/BalanceCard.SilentRolledBack`, `Shared/OptimisticToastQueue.SilentRolledBack`, `Requests/RequestForm.SilentFailure` |
| **balance-refreshed-mid-session** | `Shared/ConflictBanner.BalanceIncreased` / `.BalanceDecreased` / `.KeepDismissesBanner`, `Requests/RequestCard.PendingDrift`, `Requests/RequestForm.ConflictLocked` |

### 8.2 Manager review states
`Requests/RequestCard.{PendingHealthyBalance, PendingExactReservation, PendingReservationBroken, PendingDrift, ApproveSuccess, DenyFlow, Approved, Denied}`. The exact-reservation story documents the v1.1 fix for the "7 of 7 days held" approval bug.

---

## 9. Test Strategy (revised in v1.1)

### 9.1 Philosophy
The test suite is the primary defence against future contributors silently breaking the optimistic-and-reservation pipeline. Every stage that has an observable UX effect (`onMutate`, `onError`, `onSettled`, reconciliation, OCC, SSE) has a test that fails on regression.

### 9.2 Layers (as shipped)
| Layer | Tool | Files | What it guards |
|---|---|---|---|
| Unit | Vitest | `src/lib/{query/keys,util/balanceDiff,util/reservation,hcm/errors,store/uiStore}.test.ts` | Pure logic — query-key factory, balance diff, reservation classifier, error mapping, store reducers + queue. |
| Component | Vitest + Testing Library + MSW | `src/components/**/*.test.tsx` | Each UI state in isolation, MSW driving network. Includes the v1.1 `EmployeeRequestList.test`, `AdminControls.test`, and the reservation-aware `RequestCard.test`. |
| Integration (hooks) | Vitest + MSW + QueryClient | `src/lib/query/{useSubmitRequest,useDecision,useReconcileBatch,useBalanceStream,useDecisionStream,useEmployeeRequests,useBalances}.test.tsx` | Whole optimistic lifecycle, OCC `BALANCE_CHANGED` flow, reconciliation conflict queue, SSE-driven cache patches. |
| API route | Vitest | `src/app/api/hcm/{requests/[id]/decision,employee-requests/[employeeId]}/route.test.ts` | Server semantics: reservation restore on deny, OCC rejection, employee scoping. |
| Story interaction | `@storybook/test-runner` (Playwright headless) | every `*.stories.tsx` with `play()` | Visible states render; clicks produce expected toasts/badges; CI-runnable via `pnpm test-storybook` (see §12.4). |

### 9.3 Critical test cases mapped to risk
| Risk if regressed | Test file |
|---|---|
| Approve double-debits the cell | `decision/route.test.ts` (`approve does not double-debit`) |
| Deny silently keeps the days held | `decision/route.test.ts` (`deny restores balance and emits balance:changed`) |
| Manager approves stale data | `useDecision.test.tsx` (`sends expectedBalance`, `surfaces BALANCE_CHANGED with refetch`) |
| Reservation classifier flips the worst-case approval | `reservation.test.ts` (`7-of-7 stays idle`) |
| Conflict #2 disappears | `useReconcileBatch.test.tsx` (`enqueues every conflict`), `uiStore.test.ts` (`enqueueConflict / dismissConflict`) |
| SSE silently no-ops | `useBalanceStream.test.tsx`, `useDecisionStream.test.tsx` |
| Silent HCM failure leaves an optimistic balance | `useSubmitRequest.test.tsx` (`silent failure soft-rolls back`) |
| Employee sees another employee's requests | `employee-requests/[employeeId]/route.test.ts` |

### 9.4 MSW Handler Matrix
Composable handlers in `src/mocks/handlers.ts` are the contract surface every test layer agrees on:

```
balanceSingleSuccess, balanceBatchSuccess, balanceBatchError,
balanceSubmitSuccess, balanceSubmitConflict, balanceSubmitInvalidDimension,
balanceSubmitSilentFailure, balanceSubmitDelayed,
managerRequestsSuccess,
employeeRequestsSuccess, employeeRequestsEmpty, employeeRequestsError,
decisionApproveSuccess, decisionApproveCapture, decisionDenySuccess,
decisionConflict, decisionInvalidStatus,
anniversaryBonusEcho, resetSuccess, resetUnauthorized
```

### 9.5 Coverage Targets & Actuals (from latest `pnpm test:coverage`)
| Metric | Target | Actual |
|---|---|---|
| Statements | > 80 % | **90.27 %** (1661 / 1840) |
| Branches | > 75 % | **82.46 %** (348 / 422) |
| Functions | > 80 % | **92.30 %** (108 / 117) |
| Lines | > 80 % | **90.27 %** (1661 / 1840) |
| Optimistic lifecycle / reconciliation / store | 100 % | 100 % (verified per-file) |

---

## 10. Component Tree & Responsibility Map (revised in v1.1)

### 10.1 Employee Route
```tsx
<EmployeeDashboard>                 // RSC-hydrated initial corpus
  useBalances(employeeId)           // Batch corpus + 90 s poll
  useReconcileBatch(...)            // Diff polls → enqueueConflict
  useBalanceStream(employeeId)      // SSE → patch single cell + corpus
  useDecisionStream(employeeId)     // SSE → patch employeeRequests + push toast
  <ConflictBanner />                // Reads activeConflict + conflictQueue
  <BalanceGrid>
    <BalanceCard locationId="NYC" />
    ...
  </BalanceGrid>
  <RequestForm>
    useSubmitRequest()              // Optimistic + reservation
    <BalancePreview />
    <SubmitButton />
  </RequestForm>
  <EmployeeRequestList>             // NEW in v1.1
    useEmployeeRequests(employeeId) // Pending + approved + denied + manager note
  </EmployeeRequestList>
  <OptimisticToastQueue />          // Reads UI store notifications
  <StalenessBadge />                // Reads lastSuccessfulPoll
</EmployeeDashboard>
```

### 10.2 Manager Route
```tsx
<ManagerDashboard>
  useManagerRequests(managerId)     // 30 s stale, focus refetch
  useManagerStream(managerId)       // SSE → patch managerRequests + per-cell balances
  <RequestList>
    <RequestCard requestId="...">
      useBalance(employeeId, locationId)  // Live cell
      reservationStatus(cell, request)    // idle | drift | broken
      <BalanceContext />                  // Live balance + held chip + drift/broken alert
      <DecisionButtons>
        <ApproveButton />            // Pre-check + expectedBalance OCC
        <DenyButton />
      </DecisionButtons>
    </RequestCard>
  </RequestList>
  <AdminControls>                   // NEW in v1.1
    Anniversary bonus form, Reset store (two-step confirm)
  </AdminControls>
  <ConflictBanner />
  <OptimisticToastQueue />
</ManagerDashboard>
```

---

## 11. Error Handling & Degraded States

### 11.1 Error Classification
All HCM errors are classified in `src/lib/hcm/errors.ts` before reaching the UI:
| Error class | HTTP / source | UI behaviour |
|---|---|---|
| `InsufficientBalanceError` | 409 `INSUFFICIENT_BALANCE` | Roll back optimistic; inline form error + rolled-back toast. |
| `BalanceChangedError` *(v1.1)* | 409 `BALANCE_CHANGED` | Refetch the live cell; toast "Balance changed since you opened the request"; keep the request in queue. |
| `InvalidDimensionError` | 422 `INVALID_DIMENSION` | Roll back; form error "This location is not valid for your employment record." |
| `SilentFailureError` | 200 OK + post-fetch mismatch | Soft rollback; non-blocking toast "Your request could not be verified. The balance has been refreshed." |
| `HCMUnavailableError` | 503 / network | Roll back; persistent banner "HCM is temporarily unavailable." Retry button on the dashboard. |
| `UnknownHCMError` | Any 5xx | Roll back; generic error with `requestId` for support reference. |

### 11.2 Graceful Degradation
- Corpus 503 on hydration → skeleton + retry button (not stale/empty data).
- Real-time pre-check failure on manager approval → block the action and surface the reason explicitly.
- Polling failure (network blip) → mark cache stale via `lastSuccessfulPoll`; `StalenessBadge` after 120 s.
- SSE disconnect → `EventSource` auto-reconnects; `useReconcileBatch` polling is the safety net.
- All retries use React Query's exponential backoff (max 3, 1 s/2 s/4 s).

---

## 12. Project Setup & Development Guide

### 12.1 Prerequisites
- Node.js 20+
- pnpm 9+ (preferred)

### 12.2 Install
```bash
pnpm install
pnpm exec playwright install chromium    # one-time, for test-storybook
```

### 12.3 Environment Variables
| Var | Default | Purpose |
|---|---|---|
| `NEXT_PUBLIC_HCM_BASE_URL` | `/api/hcm` | Base URL for HCM client |
| `NEXT_PUBLIC_HCM_BATCH_DELAY` | `800` | Simulated batch latency (ms) |
| `NEXT_PUBLIC_HCM_SILENT_FAILURE_RATE` | `0.03` | PUT silent-failure probability |
| `NEXT_PUBLIC_HCM_POLL_INTERVAL` | `90000` | Corpus polling interval |
| `HCM_ADMIN_SECRET` | `dev-secret` | Gate for admin reset endpoint |

### 12.4 Scripts (as shipped in `package.json`)
| Script | Command | Purpose |
|---|---|---|
| `dev` | `next dev` | Next.js dev server with the mock HCM. |
| `build` / `start` | `next build` / `next start` | Production build. |
| `lint` | `next lint` | ESLint. |
| `test` | `vitest run` | Full Vitest pyramid (unit + component + integration + API route). |
| `test:watch` | `vitest` | Watch mode. |
| `test:coverage` | `vitest run --coverage` | LCOV + HTML report under `coverage/`. |
| `storybook` | `storybook dev -p 6006` | Storybook dev server. |
| `build-storybook` | `storybook build` | Static bundle under `storybook-static/`. |
| `test-storybook` | `test-storybook --url http://127.0.0.1:6006` | Playwright-headless run of every story's `play()`. Requires Storybook running on 6006. |
| `test-storybook:ci` | `concurrently … build → serve → wait → test-storybook` | One-shot CI variant. |

---

## 13. Non-Functional Requirements
| Requirement | Target | Implementation |
|---|---|---|
| Perceived submit latency | < 200 ms | Optimistic decrement applied before any network round-trip. |
| Corpus initial load | < 1.5 s | RSC prefetch; skeleton only on cold failure. |
| Real-time cell load | < 250 ms | 80–150 ms simulated latency. |
| Staleness threshold | 120 s | `StalenessBadge` after 2 minutes without a successful poll. |
| Accessibility | WCAG 2.1 AA | Keyboard-navigable; ARIA live regions for optimistic state changes. |
| TypeScript coverage | 100 % strict | `tsc --noEmit` clean; no implicit `any`. |
| Test coverage | > 80 % statements | 90.27 % statements / 92.30 % functions (current). Optimistic + reconciliation modules at 100 %. |

---

## 14. Open Questions & Risks
| Item | Risk | Resolution |
|---|---|---|
| HCM duplicate `requestId` across sessions | Medium | Client-generated UUID prefix; tracked in Zustand `inFlightIds`. |
| SSE blocked by intermediate proxy | Low | Polling is the safety net; SSE is graceful-degrade. |
| Two managers approve simultaneously | Medium | OCC `expectedBalance` token: first writer wins, second receives `409 BALANCE_CHANGED`. |
| Large queue of conflicts overwhelms the user | Low | Conflict queue with deduplication by `(employee, location)`; banner shows pending-count badge. |
| React Query devtools shipped to production | Low | Wrapped in `process.env.NODE_ENV === 'development'`. |

---

## 15. Revision History
| Version | Date | Changes |
|---|---|---|
| 1.0 | April 2025 | Initial release. Architecture, state-management, mock HCM, test strategy, Storybook matrix. |
| **1.1** | **April 2026** | **Reservation semantics; OCC `expectedBalance` token; SSE channel for `balance:changed` + `request:decided`; conflict queue with deduplication; component-tree additions (`EmployeeRequestList`, `AdminControls`, three SSE hooks, `reservation` helper); honest test-layer description with `@storybook/test-runner`; revised metrics from latest coverage run.** |

---

*End of document. v1.1 is the authoritative spec; v1.0 is preserved as `.docs/ExampleHR_TimeOff_TRD_v1.docx` for historical reference.*
