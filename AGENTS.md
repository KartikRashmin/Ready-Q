# AGENTS.md — Canteen Management System

## Project Overview
- **Architecture:** Modular monolith in a monorepo layout (`apps/api/` Java Spring Boot + PostgreSQL, `apps/web/` React, `packages/` shared code, `infra/docker/` compose).
- **MVP Roles:** `STUDENT` and `ADMIN` only. Do not add extra roles without explicit approval.
  - Roles: `STUDENT` (`/api/student/**`) and `ADMIN` (`/api/admin/**`).
- **Core Rule:** Preserve existing working functionality. Do not rewrite or expand scope without approval.
- **Order lifecycle:** `PLACED -> ACCEPTED -> PREPARING -> READY -> COLLECTED` (`CANCELLED` allowed only from `PLACED` or `ACCEPTED`).
- **Frontend UI system (Day 4):** React 18 + JavaScript + Tailwind + `shadcn/ui` (JS mode) + `sonner` + `react-router-dom` + `qrcode.react` (do not rewrite to TypeScript during the 5-day MVP).

## Repository Commands
- Backend run: `cd apps/api && SPRING_PROFILES_ACTIVE=local ./mvnw spring-boot:run`
- Backend test: `cd apps/api && ./mvnw test`
- Backend compile check: `cd apps/api && ./mvnw -q test-compile`
- Frontend dev: `cd apps/web && npm run dev`
- Frontend build: `cd apps/web && npm run build`
- Docker stack: `docker compose -f infra/docker/docker-compose.yml up --build`

## Non-Negotiable Engineering Rules
1. **Inspect before editing:** Always read existing code, configs, and schemas before proposing or making changes.
2. **Backend is the source of truth:** Validate authentication, authorization, stock, availability, order status transitions, and pickup tokens on the backend.
3. **Never trust client money data:** Never accept prices, totals, or payment confirmation from the frontend. Keep `paymentStatus` separate from `orderStatus`.
4. **Transactional integrity:** Wrap checkout, stock decrement, and pickup confirmation in proper database transactions with concurrency protection. Preserve item name and unit price snapshots in order items.
5. **Pickup QR/token hygiene:** Never embed personal user data in QR codes or tokens. Prevent duplicate collection.
6. **Keep architecture simple:** Do not introduce microservices, Redis, Kafka, or RabbitMQ unless explicitly approved.
7. **Testing honesty:** Add tests for critical business logic. Never claim tests or builds passed unless you actually executed them and inspected the output.
8. **No silent fixes:** Never silently fix independent code-review findings or modify unrelated files. Wait for approval before significant changes.

## Mandatory 8-Step Feature Workflow
For every meaningful feature:
1. **Understand:** Inspect existing code and identify files involved.
2. **Plan:** Present problem, solution, file/DB/API changes, risks, and verification steps. **Wait for explicit user approval before editing.**
3. **Implement:** Execute only the approved plan; report every file added or modified.
4. **Explain:** Explain what was built, why, what each key file does, end-to-end data flow (frontend → API → service → DB), and core concepts to study.
5. **Verify:** Provide exact test/run commands, expected behavior, actual output, and manual verification steps.
6. **Independent Review:** Run the read-only `code-reviewer` agent against the actual `git diff`.
7. **Fix & Reverify:** Explain findings before fixing, rerun tests, and inspect the updated diff.
8. **Git Gate:** Show `git status`, `git diff --stat`, `git diff`, and test results before any commit. Never commit or push without approval.
