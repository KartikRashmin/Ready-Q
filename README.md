# Ready Q Canteen — Canteen Ordering & Management System

A canteen ordering system for a college: students browse **today's published menu** with live stock, maintain a persistent cart, check out transactionally, pay (simulated/counter), and collect with an **opaque pickup QR code**. Admins manage the catalog, daily/future menus with stock, the order queue, counter payments, pickup verification, and a daily sales summary.

**Stack:** React 18 (JavaScript) + Vite + Tailwind + shadcn/ui (JS) · Spring Boot 4 / Java 21 · PostgreSQL (Flyway) · Docker Compose · GitHub Actions CI

## Architecture

```mermaid
flowchart LR
    subgraph Browser
        R[React SPA<br/>React Router, SSE stream]
    end
    subgraph Docker / Hosting
        N[Nginx<br/>static + SPA fallback]
        B[Spring Boot API<br/>JWT auth, validation]
        DB[(PostgreSQL<br/>Flyway V1-V3)]
    end
    R -->|static bundle| N
    R -->|HTTPS JSON + Bearer JWT| B
    R <-.->|SSE: order-ready| B
    B --> DB
```

| Layer | Highlights |
|---|---|
| Auth | JWT (subject=email) + **DB-loaded `CustomUserPrincipal` per request** — role/deactivation changes apply immediately, no stale role claims |
| Schema | Flyway V1 core → V2 daily menus/stock/DB cart → V3 payments/pickup tokens; Hibernate `validate` only (never mutates) |
| Checkout | Single transaction: cart-row lock → today's menu `FOR SHARE` → items sorted by id → **atomic conditional stock decrement** (`stock >= qty` in the `UPDATE`) → server-priced total + name/price snapshots → clear cart. Any failure rolls back everything |
| Payments | Separate `payments` table (amount/method/status/mode) with `orders.payment_status` as a same-transaction mirror; simulated (demo) and pay-at-counter flows |
| Pickup | Opaque `RQ-XXXXXX` codes (zero personal data), generated at placement; admin verify is atomic (`USED`+`COLLECTED`) so duplicate scans get 409 |
| Realtime | SSE `order-ready` fired **after commit** via transaction synchronization; stale-tab-safe emitter management |

## Run locally (bare metal)

Prerequisites: Java 21, Node 20, PostgreSQL.

```bash
# 1) Database
psql -U postgres -c "CREATE DATABASE canteen_db OWNER <you>;"
#    point backend at it via apps/api/src/main/resources/application-local.properties
#    (see apps/api/src/main/resources/application-local.properties.example)

# 2) Backend (local profile seeds admin/student + today's menu)
cd apps/api && SPRING_PROFILES_ACTIVE=local ./mvnw spring-boot:run   # :8080

# 3) Frontend
cd apps/web && npm install && npm run dev                          # :5173
```

Seeded logins (local profile only, passwords from `app.seed.*` in your local config): `admin@canteen.local`, `student@canteen.local`.

## Run with Docker (one command)

```bash
cp .env.example infra/docker/.env
# edit infra/docker/.env: set a real JWT_SECRET (openssl rand -hex 32), DB_PASSWORD,
# and SEED_ADMIN_PASSWORD / SEED_STUDENT_PASSWORD (or no demo logins are seeded)
docker compose -f infra/docker/docker-compose.yml up --build
```

- Frontend: http://localhost:5173 · Backend: http://localhost:8080 · Health: http://localhost:8080/actuator/health
- The compose stack runs the backend with the `local` profile so demo accounts and today's menu are seeded. **Dev only** — see Deployment.

## Deployment

Split hosting works out of the box: run **backend + PostgreSQL** on a container host (Render/Railway/Fly) with env vars, and the **frontend static build** on Cloudflare Pages/Vercel with `VITE_API_BASE_URL` set **at build time** to your public backend URL (it is baked into the JS bundle and called from the browser — never a service name). Set `CORS_ALLOWED_ORIGINS` on the backend to your frontend's public origin(s).

**Promoting the first admin (fresh production DB):** register a student account first, then run:
```sql
UPDATE users SET role = 'ADMIN' WHERE email = 'you@example.com';
```
Roles are loaded from the DB on every request, so this takes effect immediately — no re-login needed.

Health probes: `GET /actuator/health` is publicly permitted (details hidden); no other actuator endpoint is exposed.

## API overview

| Area | Endpoints |
|---|---|
| Auth | `POST /api/auth/register`, `POST /api/auth/login` → `{token, role, name}` |
| Menu (public) | `GET /api/menu/today` (structured empty state when unpublished), `GET /api/menu`, `GET /api/menu/categories` |
| Student | `GET/POST /api/student/cart/**` (CartResponse), `POST /api/student/orders/place`, `GET /api/student/orders[/{id}]`, `POST …/{id}/pay-simulated`, `POST …/{id}/cancel`, `GET /api/student/notifications/stream` (SSE) |
| Admin | Categories & menu-item CRUD (`/api/admin/categories`, `/api/admin/menu`), daily menus (`/api/admin/daily-menus/**`, publish/unpublish), order queue + status actions + `confirm-payment` + cancel (`/api/admin/orders/**`), pickup verify (`POST /api/admin/pickup/verify`), summary (`GET /api/admin/summary/today`) |

Order lifecycle: `PLACED → ACCEPTED → PREPARING → READY → COLLECTED` (`CANCELLED` only from PLACED/ACCEPTED, restocks + refunds). Errors are consistent JSON: `{timestamp, status, error, message, fieldErrors}`.

## Project structure

```
apps/api/   Spring Boot API (config, controller, service, dto, entity, repository, exception)
apps/web/   React SPA (context, lib, components/ui, pages/{auth,student,admin})
packages/   Shared code/contracts (reserved for future shared libs)
infra/docker/docker-compose.yml · .env.example · .github/workflows/ci.yml · docs/
```

## CI

GitHub Actions runs backend tests against a PostgreSQL service container and the frontend production build on every push/PR to `main` (`.github/workflows/ci.yml`).

## Known limitations

- **Payments are simulated / pay-at-counter only** — no real gateway integration.
- **Pickup codes are 6 chars (~30 bits)** with no verify rate-limiting (admin-only endpoint today).
- **SSE is single-instance in-memory** — no multi-tab fan-out beyond latest-connection-per-user, no Redis/pub-sub.
- **Fresh production DBs have no admin** until promoted via SQL (see Deployment); local seeding is dev-only.
- Cart operations don't yet validate against today's stock at add-time (checkout enforces it atomically).
- No frontend test runner yet — verification is `npm run build` + manual smoke; backend has a full integration suite (incl. real-thread concurrency races).

## Verify

```bash
cd apps/api && ./mvnw test       # against canteen_test (TEST_DB_* envs, see application-test.properties)
cd apps/web && npm run build
docker compose -f infra/docker/docker-compose.yml up --build   # full-stack smoke
```
