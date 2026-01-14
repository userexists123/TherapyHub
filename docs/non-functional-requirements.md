# TherapyHub – Non-Functional Requirements (v1)

This document describes the non-functional requirements (NFRs) for TherapyHub. These define the quality bar for performance, scalability, availability, security, privacy, observability, and maintainability. They are meant to guide architecture and implementation decisions, not to be mathematically strict SLAs.youtube

## 1. Performance

### 1.1 Web performance (Core Web Vitals)

**Goal:** Booking and dashboard experiences should feel fast and responsive on typical Indian broadband and 4G connections.

- For the **main booking page** (search → select therapist → slot view), target **p75** metrics in production:
  - Largest Contentful Paint (LCP) ≤ 2.5s
  - Interaction to Next Paint (INP) ≤ 200ms
  - Cumulative Layout Shift (CLS) ≤ 0.1
- Use:
  - Next.js App Router with server components where appropriate.
  - `next/image` for responsive images.
  - Code-splitting and lazy loading for heavy components (e.g. analytics charts, admin views).
  - Avoid heavy blocking JS on initial load.

### 1.2 API performance

**Goal:** Keep core APIs responsive under normal load.

- Under normal expected load (small/medium pilot deployments), target:
  - `POST /appointments` (booking):
    - p95 latency < 300ms
  - `GET /therapists` (search):
    - p95 latency < 200ms
  - `GET /appointments/my` (user’s own schedule):
    - p95 latency < 250ms
- Paging is mandatory for list endpoints (therapists, appointments, usage reports).

### 1.3 Database performance

- All frequently queried tables must have appropriate indexes:
  - On `org_id` for multi-tenant filters.
  - On `(org_id, therapist_id, start_at)` for appointments/slots.
  - On `(org_id, employee_ref, therapy_type, date)` for usage analytics.
- Use server-side pagination and avoid unbounded `SELECT *` queries on large tables.

---

## 2. Scalability

TherapyHub v1 is a **modular monolith** designed to scale **horizontally** at the API tier, not a microservices architecture.

### 2.1 Application scalability

- The API must be **stateless**:
  - No session data kept only in process memory.
  - Authentication via JWT or httpOnly cookie sessions that can be validated by any instance.
- Redis must be used as the shared infrastructure component for:
  - Rate limiting.
  - Distributed locks for booking.
  - Cache for read-heavy queries.
  - Socket.IO adapter (pub/sub between instances).

### 2.2 Database scalability

- Single PostgreSQL instance (or managed cluster) is acceptable for v1.
- Shared schema multi-tenancy:
  - All multi-tenant tables have an `org_id` column.
  - All queries must filter by `org_id` when accessing tenant-scoped data.
- Vertical scaling (bigger DB instance) is acceptable for early stages.
- Heavy analytical queries should use:
  - Derived/reporting tables (e.g. `usage_events`) instead of scanning raw appointment tables repeatedly.


## 3. Availability & Reliability

### 3.1 Availability target

- Target **~99% uptime** for the core API during business hours for initial pilots.
- Booking and viewing schedules must keep working even if:
  - Auxiliary features (analytics dashboards, email notifications) are degraded.

### 3.2 Consistency & correctness

- **No double booking**:
  - The system must guarantee that a single therapist slot cannot be booked by two patients concurrently.
  - Achieved via:
    - Database-level constraints (unique keys on slot/time combinations), and
    - Redis-based distributed locks in the booking flow.
- Booking API must be **idempotent**:
  - Repeated calls with the same idempotency key must not create multiple appointments.
- Corporate quotas must be **atomically updated**:
  - Appointment creation and benefit usage increments must happen in a single transaction.

### 3.3 Graceful degradation

- If Redis is temporarily unavailable:
  - Booking should degrade safely:
    - Prefer failing fast with an error over allowing inconsistent bookings.
  - Non-critical features (caching, rate limiting) may be disabled temporarily with clear logs.

---

## 4. Security & Privacy

TherapyHub handles sensitive health-related data and corporate benefit usage, so security and privacy are core.

### 4.1 Authentication & authorization

- Passwords:
  - Stored using a strong one-way hash (e.g. bcrypt with appropriate cost factor).
- Sessions:
  - JWT (short expiry) or httpOnly, secure cookies.
  - Refresh or re-login required after expiry.
- Authorization:
  - Role-based access control (RBAC) enforced at the API layer.
  - Every tenant-scoped operation must verify:
    - The user’s `org_id` matches the resource’s `org_id` (where applicable).
    - The user’s role allows the action (e.g. `HRAdmin`, `ClinicAdmin`, `Therapist`, `Employee`).

### 4.2 Multi-tenancy isolation

- No user should be able to access data belonging to another organization:
  - All sensitive queries must include `org_id` filters.
  - Access to `usage_events` is restricted to HR admins of that company only, and always aggregated.
- Platform admin is the exception for operational reasons, but access should be logged.

### 4.3 Corporate employee anonymity

- HR must not see:
  - Named employees’ session details.
  - Therapy notes.
- Usage analytics:
  - Based on aggregated `usage_events` with pseudonymous `employee_ref`.
  - Only aggregated reports (per therapy type, department, time range) may be shown to HR.

### 4.4 Data protection & input handling

- Validate and sanitize all external input:
  - Use schema validation (e.g. Zod/Yup) at API boundaries.
  - Avoid directly constructing SQL from raw user input.
- Logging:
  - Do not log passwords, secrets, or raw therapy notes.
  - Avoid logging sensitive PII in clear text where not needed.
- Secrets:
  - Loaded from environment variables or secret management, never hard-coded.

### 4.5 Transport security

- All external communication must assume HTTPS:
  - For local development, this can be relaxed, but deployment environments must enforce TLS.
- When behind a proxy, respect `X-Forwarded-Proto` to enforce HTTPS redirects at the app level if necessary.

---

## 5. Observability (Logging, Metrics, Tracing-Lite)

### 5.1 Logging

- Use structured JSON logging on the backend (e.g. via pino/winston):
  - Each request log should include:
    - `timestamp`,
    - `requestId`,
    - `userId` (if authenticated),
    - `orgId` (if applicable),
    - HTTP method, path,
    - Status code,
    - Latency.
- Sensitive fields (passwords, tokens, notes) must never be logged.

### 5.2 Metrics

- Implement a metrics middleware in the API that records:
  - Request counts per endpoint.
  - Latency histograms (or at least p95/average) per endpoint.
  - Error counts per endpoint.
- Expose metrics via a secure endpoint:
  - Either in a Prometheus-compatible format or via simple JSON for the Ops dashboard.
- Track key SLO-oriented metrics in v1:
  - p95 latency for `POST /appointments`,
  - p95 latency for `GET /therapists`,
  - Error rate (% 5xx) per endpoint.

### 5.3 Frontend Web Vitals

- Use Next.js `reportWebVitals` to capture:
  - LCP, INP, CLS on key pages (booking, dashboard).
- Send Web Vitals to a backend endpoint and store summaries for display on the Ops dashboard.

---

## 6. Maintainability & Code Quality

### 6.1 Code organization

- Monorepo structure:
  - `apps/web` – Next.js frontend
  - `apps/api` – Express backend
  - `packages/shared` – shared TypeScript types/utilities (when needed)
- Backend must follow a modular pattern:
  - Separation of concerns between routes/controllers, services/use-cases, and repositories (DB access).
- Avoid spreading logic across unrelated modules; domain boundaries should be clear:
  - Auth, bookings, benefits, analytics, etc.

### 6.2 Code standards

- TypeScript required across frontend and backend.
- ESLint + Prettier enforced in CI:
  - Code that doesn’t pass linting or formatting should not be merged.
- Use consistent naming conventions for:
  - Files, modules, DB tables, and columns.

### 6.3 Testing

- Minimum expectations for v1:
  - Unit/integration tests for:
    - Booking logic (no double booking, correct payer, quota usage).
    - Benefit quota calculations.
    - Basic auth and role checks.
  - Component tests for critical frontend flows:
    - Booking UI (search + confirm),
    - Employee benefits display.
- Tests must run automatically in CI on every push/PR:
  - The default “green build” includes tests passing.

---

## 7. Operational Concerns

### 7.1 Deployment

- Initial deployment targets:
  - Frontend: Vercel/Netlify or similar.
  - Backend: Render/Fly.io/Railway or Docker on a VM.
  - PostgreSQL: Managed service (Supabase/Neon/RDS-like).
  - Redis: Managed service (Upstash/Redis Cloud).
- Deployment pipeline:
  - On push to main:
    - Run CI (lint + tests + build).
    - If green, deploy to staging/production (manual or automated depending on environment).

### 7.2 Backup & recovery

- Database:
  - Must have automated daily backups.
  - Manual restore tested at least once (manual process ok for v1).
- Redis:
  - Treated mainly as cache/infra store; losing it should not corrupt source-of-truth data.
- Recovery Time / Point:
  - Rough mental targets:
    - RTO (Recovery Time Objective): < 4 hours for DB restore in severe failure.
    - RPO (Recovery Point Objective): ≤ 24 hours of data loss in worst case (backed up daily).

---

## 8. UX & Accessibility

### 8.1 UX consistency

- Use consistent UI patterns for:
  - Forms,
  - Lists,
  - Detail views,
  - Modals/drawers.
- Keep flows simple:
  - Booking flows should not involve excessive steps or confusing options.

### 8.2 Accessibility (basic)

- Use semantic HTML where possible.
- Ensure:
  - Forms are navigable via keyboard.
  - Buttons and inputs have accessible labels.
  - Color contrasts are reasonable for text and key CTAs.
- Not aiming for full WCAG certification but for **sane, respectful defaults**.

---

## 9. Constraints & Assumptions

- v1 is designed for:
  - A small-to-medium number of organizations.
  - Hundreds to low thousands of active users, not millions.
- Multi-region deployment and extreme high-availability scenarios are not required for v1.
- Regulatory compliance:
  - v1 focuses on applying general best practices for privacy and security.
  - Specific legal/regulatory compliance (e.g. HIPAA-like regimes) is out-of-scope for this project but the design should not obviously violate common-sense privacy expectations.
