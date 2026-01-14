# TherapyHub – System Architecture (v1)

This document describes the high-level technical architecture of TherapyHub: major components, how they interact, and key design decisions. It is intentionally backend- and infrastructure-focused to support system design discussions and guide implementation.

---

## 1. Architecture Overview

TherapyHub is a **modular monolith** with a TypeScript-based web frontend and API backend, sharing a single PostgreSQL database and a Redis instance.

### 1.1 Major components

- **Web App (Frontend)**

  - Next.js (App Router) + React + TypeScript.
  - Tailwind CSS for styling.
  - Responsible for all user-facing interfaces for:
    - Individuals, Employees, Therapists, Clinic admins, HR admins, Platform admins.
  - Uses HTTP(S) to talk to the API.
  - Uses Socket.IO client to subscribe to real-time updates.
  - Reports Web Vitals to the API.

- **API Server (Backend)**

  - Node.js + Express + TypeScript.
  - Exposes RESTful endpoints for:
    - Auth, organizations, therapists, patients, availability, bookings, corporate benefits, HR analytics, metrics.
  - Hosts the Socket.IO server for real-time events.
  - Uses PostgreSQL as the system of record.
  - Uses Redis for:
    - Caching,
    - Rate limiting,
    - Distributed locks,
    - Socket.IO pub/sub,
    - Simple background job queues.

- **PostgreSQL (Primary Database)**

  - Relational database.
  - Single logical DB with **shared-schema multi-tenancy**:
    - Multi-tenant tables include an `org_id` column.
  - Stores:
    - Users, organizations, therapists, employees, patients,
    - Availability slots, appointments,
    - Benefit programs, employee enrollments, usage events,
    - Metrics summaries and Web Vitals aggregates (for demo).

- **Redis (Cache & Infra Store)**

  - In-memory data store.
  - Used for:
    - Caching read-heavy queries (therapist search, availability),
    - Rate limiting (per IP/user),
    - Distributed locks for booking to avoid double-booking,
    - Socket.IO adapter (enabling multiple API instances),
    - Simple delayed jobs (appointment reminders, daily analytics rollups).

- **Observability / Ops**

  - No separate external observability stack in v1; instead:
    - Structured logs from the API (JSON),
    - Metrics exposed via an API endpoint,
    - Web Vitals stored in PostgreSQL,
    - An Ops dashboard in the web app for Platform admins.

- **Deployment**
  - Frontend and backend deployed as separate services.
  - Access to PostgreSQL and Redis via managed services when possible.

---

## 2. Component Responsibilities & Boundaries

### 2.1 Web App (Next.js frontend)

**Responsibilities:**

- Render all role-based UIs:
  - Patient dashboards and booking flows.
  - Therapist schedule and availability management.
  - Clinic admin schedule and therapist management.
  - HR benefit configuration and usage analytics.
  - Platform admin Ops dashboards.
- Handle client-side interactions and state using React and (likely) React Query/TanStack Query.
- Integrate with Socket.IO for real-time updates.
- Capture Web Vitals via Next.js `reportWebVitals` and send them to the API.

**Non-responsibilities:**

- Business logic for bookings, quotas, or multi-tenancy.
- Security decisions beyond client-side checks (authorization is enforced by API).
- Direct access to database or Redis.

---

### 2.2 API Server (Express backend)

**Responsibilities:**

- Expose REST endpoints to the frontend and (potentially) other clients.
- Enforce:
  - Authentication (JWT or cookie),
  - Role-based access control (RBAC),
  - Tenant isolation (org-level scoping),
  - Input validation.
- Implement all domain logic for:
  - Auth & user management,
  - Organization & role management,
  - Therapist profiles & availability,
  - Appointment booking & cancellation,
  - Corporate benefit programs & quota checks,
  - Anonymized HR usage analytics,
  - Metrics & Web Vitals ingestion.
- Host Socket.IO server:
  - Manage real-time rooms (per therapist, per org, per appointment).
  - Broadcast relevant events for bookings and schedule updates.
- Integrate with PostgreSQL and Redis.

**Non-responsibilities:**

- Presentation/UI decisions (done in frontend).
- Long-running batch processing beyond simple cron/queue jobs.

---

### 2.3 PostgreSQL (Data layer)

**Responsibilities:**

- Store all critical, durable business data.

**Key tables (conceptual):**

- **Multi-tenant / org-scoped entities**

  - `organizations` – includes type: `clinic`, `company`, `solo`.
  - `users` – includes `org_id`, `role`, auth details.
  - `therapists`, `patients`, `employees`.
  - `availability_slots` – therapist schedule building blocks.
  - `appointments` – bookings.
  - `benefit_programs`.
  - `employee_benefit_enrollments`.
  - `usage_events` – denormalized records for HR analytics (anonymous/pseudonymous).
  - `therapy_notes` – clinical notes, only accessible to therapists/patients.

- **Cross-cutting / operational**
  - `api_metrics` (optional): aggregated metrics snapshots, if not kept purely in memory.
  - `web_vitals` (or similar): per-page or per-session metric samples for key flows.

**Design style:**

- Shared schema with `org_id` on all relevant tables.
- Relational constraints and foreign keys to maintain data integrity.
- Transactions used for:
  - Appointment creation + quota updates,
  - Any multi-step updates that must succeed or fail atomically.

---

### 2.4 Redis (cache, locks, rate limiting, queues)

**Responsibilities:**

- **Caching**

  - Cache responses for heavy read endpoints:
    - Therapist search results (`therapistSearch:<hash>` keys).
    - Availability for a therapist/date (`availability:<therapistId>:<date>`).
  - Keys have short TTL (e.g. 30–300 seconds) to keep data reasonably fresh.

- **Rate limiting**

  - Store counters for API rate limiting:
    - `rate:<route>:<userId>` or `rate:<route>:<ip>`.
  - Enforce limits on:
    - Login attempts.
    - Booking endpoints.
    - Potential abuse-sensitive endpoints.

- **Distributed locking**

  - Provide locks to ensure safe booking:
    - Key pattern: `lock:slot:<therapistId>:<startAt>`.
  - Ensures only one booking transaction can proceed for a given slot.

- **Real-time adapter**

  - Used by Socket.IO for pub/sub between different API instances:
    - Ensures real-time events can fan out regardless of which instance handled the request.

- **Queue / async work (simple)**
  - Optionally use a light queue (e.g. BullMQ) backed by Redis for:
    - Appointment reminders,
    - Daily analytics aggregation jobs.

---

## 3. Application Layering (Backend)

The backend uses a common clean/modular layering approach:

### 3.1 Layers

1. **Routing / Controllers**

   - Express route handlers.
   - Map HTTP requests to application services.
   - No direct DB access.

2. **Services (Domain logic)**

   - Contain business logic for each domain:
     - `AuthService`
     - `BookingService`
     - `BenefitsService`
     - `TherapistService`
     - `AnalyticsService`
   - Compose repositories and infrastructure helpers (Redis, etc.).
   - Implement use-cases like “Book appointment with org-paid benefits”.

3. **Repositories**

   - Encapsulate database access (SQL queries).
   - Operate on Postgres via a chosen library (e.g. node-postgres, Prisma, or Knex).
   - No business logic; only persistence operations.

4. **Infrastructure / Utilities**

   - Redis client wrappers (cache, lock, rate limiter).
   - Logger.
   - Metrics collector.
   - Email sending stubs/integration (if added later).

5. **Middlewares**
   - Auth middleware:
     - Decodes JWT / cookie, attaches current user/context.
   - Org/role guard middleware:
     - Ensures correct `org_id` access and role checks.
   - Rate limiting middleware:
     - Uses Redis to allow/reject requests.
   - Metrics middleware:
     - Measures latency, counts, errors.
   - Validation middleware:
     - Uses schemas (e.g. Zod) to validate request payloads.

### 3.2 Why this layering?

- Clear separation of concerns:
  - Easier unit testing (services without HTTP).
  - Easier to change DB library if needed (only repositories).
- Helps explain architecture in interviews clearly:
  - “Routes → services → repositories, with Redis/logging/metrics as infrastructure.”

---

## 4. Multi-Tenancy Model

TherapyHub uses a **single database, shared schema, org-scoped rows**.

### 4.1 Organizations

- `organizations` has types:
  - `clinic` – clinics/hospitals with multiple therapists.
  - `company` – corporate customers for employee benefits.
  - `solo` – freelance therapist’s solo practice.

### 4.2 Tenant scoping

- Most core tables have `org_id`:

  - `users`
  - `therapists`, `patients`, `employees`
  - `appointments`
  - `availability_slots`
  - `benefit_programs`
  - `employee_benefit_enrollments`
  - `usage_events`

- Backend rules:
  - Every request operates under an **org context**, derived from:
    - The user’s `org_id`, or
    - Platform admin overrides.
  - Queries for tenant-scoped data must filter by `org_id`.
  - HR admins see only data for their `company` org; clinic admins see only data for their `clinic` org.

### 4.3 Global vs tenant-scoped entities

- Global:

  - Platform admin user.
  - Some global config tables (if introduced later).

- Tenant-scoped:
  - Everything else, including corporate benefit usage.

---

## 5. Real-Time Architecture (Socket.IO)

### 5.1 Channels / rooms

TherapyHub uses Socket.IO to implement live features:

- `therapist:<therapistId>` – a room for each therapist.

  - Receives events:
    - `booking:created`,
    - `booking:cancelled`,
    - `booking:updated`.

- `org:<orgId>:schedule` – per-organization schedule room.

  - Used by clinic admins or group views to see all therapists’ schedules.

- `appointment:<appointmentId>` – optional room for appointment presence.
  - Used for “patient joined” / “therapist joined” indicators.

### 5.2 Event flow

Example: booking created by a patient:

1. HTTP `POST /appointments` hits API.
2. API runs booking logic (DB transaction, Redis lock, etc.).
3. On success:
   - Emits Socket.IO events:
     - `booking:created` to `therapist:<therapistId>`.
     - `booking:created` to `org:<providerOrgId>:schedule`.
4. Connected clients subscribed to these rooms update their UIs in real-time.

### 5.3 Scaling with Redis

- Socket.IO configured with a Redis adapter:
  - Multiple API instances share subscription state via Redis.
  - Any instance can publish an event; Redis broadcasts to all.

---

## 6. Observability Architecture

### 6.1 Logging

- Backend logs via a structured logger (e.g. pino/winston):

  - Each request log includes:
    - `requestId`, `userId`, `orgId`, route, status, latency.
  - Domain logs include:
    - Booking success/failure,
    - Quota updates,
    - Lock acquisition failures.

- Logs can be streamed to:
  - Console in dev,
  - Cloud log service or file sink in prod (outside scope for now).

### 6.2 Metrics

- API uses a metrics middleware to collect:

  - Request counts, latency (e.g. histograms or aggregated).
  - Error counts.

- Metrics are:
  - Exposed at an endpoint like `/metrics` for scraping or consumed internally by Ops dashboard.
  - Optionally aggregated, with snapshots stored in Postgres for history.

### 6.3 Web Vitals

- Next.js `reportWebVitals` sends metrics to an API endpoint.
- Backend stores metrics (raw or aggregated) in a dedicated table.
- Ops dashboard shows:
  - LCP, INP, CLS stats for booking flows over time.

---

## 7. Deployment Architecture (v1)

### 7.1 Environments

- **Local development**

  - Web: Next.js dev server.
  - API: Express dev server.
  - Postgres & Redis: via Docker (docker-compose) or local installs.

- **Staging / Production**
  - Web app:
    - Deployed to Vercel/Netlify or containerized deployment.
  - API:
    - Deployed to Render/Fly.io/Railway or containerized on a VM.
  - Datastores:
    - Managed PostgreSQL (e.g. Supabase/Neon/RDS-like).
    - Managed Redis (Upstash/Redis Cloud).
  - CI/CD:
    - GitHub Actions:
      - On push to main: run lint, tests, build.
      - Optionally auto-deploy to staging/production if build is green.

### 7.2 Networking

- Web app and API are both exposed over HTTPS.
- The web app calls the API via an HTTPS base URL.
- API accesses DB and Redis within a private network (as supported by the hosting provider).

---

## 8. Trade-Offs & Future Evolution

### 8.1 Why modular monolith vs microservices?

- Simpler to develop, test, and deploy as a solo engineer.
- Domain boundaries are still enforced at the code level (modules/services).
- Easier to reason about transactions and consistency (especially for booking + quotas).
- Future: specific modules (e.g. analytics, notifications) could be extracted into services if needed.

### 8.2 Why Postgres + Redis only?

- Covers most needs:
  - Strong relational consistency for bookings and quotas.
  - Fast in-memory operations for cache/locks/rate limiting.
- Avoids early complexity of:
  - Kafka,
  - Multiple databases,
  - Heavy event sourcing.

### 8.3 Future extensions

- Dedicated analytics pipeline (event stream + warehouse).
- More sophisticated background processing (separate worker service).
- External observability (Prometheus/Grafana/Datadog).
- Multi-region deployment and DR.

For v1, this architecture is deliberately kept **simple but production-flavored** and is sufficient to demonstrate senior-level design and implementation skills.
