# RapidDispatch

Emergency ambulance dispatch backend API and live dispatcher dashboard for **Hyderabad**, built for the RED.Health take-home assignment.

---

## Quick Start (One Command via Docker Compose)

```bash
docker compose up --build
```

Once running:
- **Dispatcher Web Page**: http://localhost:3000
- **Backend REST API**: http://localhost:4000
- **PostgreSQL**: `localhost:5432` (`postgres/postgres`, database `rapiddispatch`)

The backend automatically applies `backend/db/schema.sql` and seeds 12 Hyderabad ambulances (`backend/db/seed.sql`) idempotently on startup.

---

## Local Development & Running Tests

### Backend
```bash
cd backend
npm install
npm run typecheck
npm test
npm run dev
```

- `npm test` runs the Vitest unit and integration suite (`tests/stateMachine.test.ts` and `tests/dispatch.integration.test.ts`).
- By default `tests/` runs against an in-memory PostgreSQL engine (`pg-mem`). To run the exact same suite against a live PostgreSQL database:
  ```bash
  TEST_DATABASE_URL=postgres://postgres:postgres@localhost:5432/rapiddispatch npm test
  ```

### Frontend
```bash
cd frontend
npm install
npm run typecheck
npm run build
npm run dev
```

---

## API Reference

| Method | Path | Description |
| :--- | :--- | :--- |
| `POST` | `/bookings` | Create a booking (`patientName`, `phone`, `pickupLat`, `pickupLng`, `destinationHospital`, `priority`). Returns `201`, or `400` on invalid input. |
| `GET` | `/bookings` | List bookings with optional `status`, `priority`, `page`, and `limit` query params. Sorted with `critical` bookings first. |
| `GET` | `/bookings/:id` | Fetch a single booking with its assigned ambulance and chronological `statusHistory` timestamps. |
| `POST` | `/bookings/:id/assign` | Atomically assign the nearest available ambulance (`ALS` prioritized for `critical` bookings with `BLS` fallback) and estimate ETA. |
| `PATCH` | `/bookings/:id/status` | Advance a booking to its next valid status (`en_route` -> `at_pickup` -> `to_hospital` -> `completed`) or `cancelled` (only before `to_hospital`). Returns `409` on invalid moves. |
| `GET` | `/ambulances` | List all 12 seeded Hyderabad ambulances and their live availability. |
| `GET` | `/analytics/daily-summary` | *(Bonus)* Daily booking counts per status and average elapsed seconds from `requested` to `at_pickup`. |
| `GET` | `/health` | Health check verifying PostgreSQL connectivity. |

---

## Design Choices

1. **PostgreSQL Row-Level Concurrency Control (`FOR UPDATE SKIP LOCKED`)**
   - `POST /bookings/:id/assign` executes inside an explicit database transaction (`pg`).
   - First, the booking row is locked with `SELECT ... FOR UPDATE` so two simultaneous clicks on the same booking cannot double-assign it.
   - Next, the single nearest qualifying ambulance is selected and locked with `ORDER BY ... LIMIT 1 FOR UPDATE SKIP LOCKED`, followed by a guarded `UPDATE ambulances SET status = 'busy' WHERE id = $1 AND status = 'available'`.
   - Locking only the chosen row (`LIMIT 1`) rather than the entire available pool avoids blocking unrelated concurrent dispatches while guaranteeing two dispatchers can never claim the same ambulance at the same instant.

2. **Explicit SQL (`pg`) + Audit Fields on Every Model**
   - Every table (`ambulances`, `bookings`, `booking_status_history`) includes `is_active`, `created_at`, and `updated_at`.
   - Using `pg` directly instead of a heavy ORM keeps transaction boundaries, row locks, and distance ordering completely transparent.

3. **Strict State Machine & Resource Release**
   - Transitions are enforced in `backend/src/utils/stateMachine.ts`:
     `requested -> assigned -> en_route -> at_pickup -> to_hospital -> completed`
   - Cancellation is allowed only from `requested`, `assigned`, `en_route`, or `at_pickup`. Any other move returns `409 Conflict`.
   - Reaching `completed` or `cancelled` atomically flips the assigned ambulance back to `available`.

4. **Queue Abstraction (`InMemoryEventQueue` + Swappable `SqsEventQueue`)**
   - `backend/src/queue/types.ts` defines an `EventQueue` interface decoupled from `BookingService` and `NotificationConsumer`.
   - **Why In-Memory by default?** It eliminates LocalStack startup flakiness and AWS credential setup during single-command `docker compose up --build` evaluation while keeping asynchronous event publishing (`booking.assigned`, `booking.completed`) and SMS logging decoupled.
   - Swapping to AWS SQS / LocalStack requires only setting `QUEUE_DRIVER=sqs`, `SQS_QUEUE_URL`, and `AWS_ENDPOINT_URL` (implemented in `backend/src/queue/sqsQueue.ts`).

5. **Straight-Line Distance & Simple ETA *(Bonus)***
   - Candidate ranking orders by straight-line Euclidean distance scaled for Hyderabad's latitude (`cos^2(17.4°) ≈ 0.91`), and `etaMinutes` uses Haversine great-circle distance at an assumed 30 km/h urban speed (2-minute floor).

6. **Live Dispatcher Dashboard (Next.js + Strict TypeScript)**
   - Polls `/bookings`, `/ambulances`, and `/analytics/daily-summary` every 3 seconds without full-page reloads (with pause/manual refresh controls), pins `critical` bookings at the top, provides Hyderabad quick-fill presets, and surfaces backend `400`/`409` errors clearly.

---

## Known Gaps & What I Would Improve With More Time

- **Straight-Line Distance vs Road Routing**: Ambulance selection and ETA use straight-line Haversine/scaled-Euclidean distance at a fixed 30 km/h speed rather than live road-network routing (OSRM/Google Distance Matrix) or PostGIS spatial indexing.
- **In-Memory Queue Default**: While `SqsEventQueue` (`@aws-sdk/client-sqs`) is implemented, the default `InMemoryEventQueue` runs in-process without durable persistence or a Dead-Letter Queue (DLQ) across restarts; production would run a standalone SQS/Lambda consumer with retries and DLQ.
- **Polling vs Push Updates**: The dashboard polls every 3 seconds instead of using WebSockets or Server-Sent Events (SSE) backed by PostgreSQL `LISTEN/NOTIFY`.
- **No Dispatcher Authentication / RBAC**: Endpoints and UI are currently unauthenticated; production would add JWT/RBAC and record `actor_id` on each `booking_status_history` row.
- **Test Harness & Local Docker**: Integration tests run against `pg-mem` by default (normalizing `FOR UPDATE SKIP LOCKED` in-memory); running against live PostgreSQL requires setting `TEST_DATABASE_URL`, and `docker compose up --build` requires Docker installed on the host.
- **Live Ambulance GPS Ingestion**: Ambulance coordinates are static seeded hubs rather than updated from live vehicle GPS streams.

---

## How AI Tools Were Used

- Used an AI coding assistant to draft the initial implementation plan, project scaffolding, SQL schema, TypeScript interfaces, and boilerplate React/Express modules.
- Reviewed and refined the PostgreSQL concurrency strategy (`SELECT ... FOR UPDATE` on bookings combined with `ORDER BY ... LIMIT 1 FOR UPDATE SKIP LOCKED` on ambulances) so concurrent dispatchers cannot double-assign vehicles or block unrelated dispatches.
- Iteratively verified strict TypeScript checks, unit/integration tests (catching SQL compatibility issues and missing path aliases), and refactored the frontend into a RED.Health crimson theme with immutable state updates and externalized event handlers.
- Audited every requirement manually against the assignment specification, including status transition rules, cancellation cutoffs, audit columns (`is_active`, `created_at`, `updated_at`), and documentation.

