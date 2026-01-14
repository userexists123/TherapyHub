# ADR 0003 – Database & Multi-Tenancy Strategy: PostgreSQL + Shared Schema

## Status

Accepted

## Date

2025-12-27

## Context

TherapyHub needs to store and query data for:

- Users, organizations, roles.
- Therapists, patients, employees.
- Availability slots and appointments.
- Corporate benefit programs and per-employee quotas.
- Anonymous usage events for HR analytics.
- Operational data (metrics, Web Vitals summaries).

Core requirements:

1. **Strong consistency** for bookings

   - No double booking of the same therapist/time slot.
   - Appointments and quota usage must update atomically.

2. **Relational queries**

   - Multi-table joins for:
     - Appointments by therapist/patient/org.
     - Usage analytics by org, department, therapy type, time range.
   - Aggregations for HR dashboards and clinic-level stats.

3. **Multi-tenancy**

   - Distinct organizations:
     - `clinic` (multi-therapist clinics/hospitals),
     - `company` (corporate customers),
     - `solo` (freelance therapists).
   - Each org must be logically isolated:
     - One clinic cannot see another clinic’s data;
     - One company cannot see another company’s data;
     - Corporate employees are scoped to their company.

4. **Early-stage simplicity**
   - Single database is acceptable in v1.
   - Easy local development setup.
   - Easy to host on managed Postgres (Supabase/Neon/RDS-like).

Database options considered:

1. **PostgreSQL – shared schema, multi-tenant rows with `org_id`**
2. PostgreSQL – schema-per-tenant
3. NoSQL (e.g. MongoDB) as primary store
4. Hybrid (Postgres for core, NoSQL for some domains) – overkill for v1

## Decision

We choose:

- **PostgreSQL** as the **primary database**.
- A **shared-schema multi-tenancy** model:
  - Single logical database.
  - Single set of tables.
  - Multi-tenant tables include an `org_id` column (foreign key to `organizations`).
- Application-layer enforcement of tenant isolation:
  - Every tenant-scoped query includes `org_id`.
  - Role + org checks in middleware and services.

## Rationale

### 1. Strong consistency and transactions for bookings

- Booking is a core domain that needs:
  - Unique constraints (e.g., no overlapping appointments for the same therapist/time).
  - Atomic updates:
    - Create appointment,
    - Mark slot as taken,
    - Update corporate quota (if applicable).
- PostgreSQL provides:
  - ACID transactions,
  - Unique constraints and foreign keys,
  - Row-level locking if needed.

This is a more natural fit than a document store (e.g. MongoDB) for this kind of transactional, relational workload.

### 2. Relational queries and reporting

TherapyHub needs:

- Complex queries like:
  - “Show all appointments for therapist X in org Y between dates A and B.”
  - “Total mental health sessions used by employees in department Z this quarter.”
  - “Usage by therapy type per company.”
- PostgreSQL is strong at:
  - Joins and aggregations.
  - Window functions (if needed).
  - Efficient grouping and filtering when properly indexed.

Trying to implement these reports on top of a NoSQL database would increase complexity and make queries more awkward.

### 3. Shared schema multi-tenancy is a good starting point

We need multi-tenancy but not extreme isolation per tenant for v1.

**Shared schema model:**

- Single database, single set of tables.
- Multi-tenant tables include an `org_id` column.
- Tenant isolation is enforced at:
  - Application level (via auth middleware, services),
  - And implicitly via query conventions.

Benefits:

- **Simplicity of migrations**:
  - One schema to migrate for all tenants.
- **Simpler analytics**:
  - Easy to run cross-tenant queries (e.g., for internal reporting or future features).
- **Lower operational overhead**:
  - No need to manage separate schemas/DBs per org.

**Schema-per-tenant model** (one schema per company/clinic) was rejected because:

- It adds complexity in:
  - Migrations,
  - Connection management,
  - Query tooling.
- It only becomes necessary when:
  - There are very large numbers of tenants,
  - Or strict isolation (e.g. per-tenant DB) is legally required.

For a learning project + early-stage product, shared schema is the best trade-off.

### 4. Industry-standard and interview-friendly

- PostgreSQL is widely used in production for:
  - Appointment systems,
  - SaaS products,
  - Multi-tenant B2B platforms.
- Many system design interviews expect:
  - Relational DB for transactional workloads like bookings.
  - Understanding of multi-tenancy patterns with `org_id` keys.

Using PostgreSQL (instead of a NoSQL primary) aligns with how many real companies build similar systems.

### 5. Clear data model for corporate benefits

Corporate quotas and usage analytics require:

- **Benefit programs**:
  - Per org, per therapy type, per period.
- **Enrollments**:
  - Per employee, per program, per year.
- **Usage events**:
  - Per appointment (anonymized/pseudonymized for HR analytics).
- **Aggregations**:
  - Sessions used vs allocated,
  - Usage per department, therapy type, and time period.

These map naturally to relational tables and SQL queries.

## Consequences

### Positive

- Strong relational and transactional support for:
  - Booking,
  - Quota updates,
  - Multi-tenant data.
- Simple to reason about and debug.
- Easy to create analytics queries for HR and clinic admins.
- Standard stack for full-stack JS roles (Node/Express/Next + Postgres + Redis).

### Negative / Trade-offs

- Horizontal sharding is not addressed in v1:
  - If the system grows massively, we may need to:
    - Partition tables,
    - Or shard by tenant.
- Strict tenant isolation is mostly enforced at the **application layer**:
  - Requires discipline in always scoping queries by `org_id`.
  - Mis-scoped queries could potentially leak data if not carefully tested and reviewed.

### Mitigations

- Adopt consistent patterns in repository methods:
  - Tenant-scoped queries always take an explicit `orgId`.
- Write tests that:
  - Create data for multiple orgs,
  - Ensure no cross-org leakage via API.
- Add DB indexes on:
  - `org_id` and frequently used composite keys (e.g., `org_id, therapist_id, start_at`).

## Implementation outline

- Core entities:

  - `organizations(id, name, type, ...)`
  - `users(id, org_id, role, email, password_hash, ...)`
  - `therapists(id, org_id, user_id, ...)`
  - `patients(id, user_id, ...)` (org_id derived via user if needed)
  - `employees(id, org_id, user_id, employee_ref, department, ...)`
  - `availability_slots(id, org_id, therapist_id, start_at, end_at, ...)`
  - `appointments(id, org_id, patient_id, therapist_id, therapy_type, start_at, end_at, payer, status, ...)`
  - `benefit_programs(id, org_id, therapy_type, sessions_per_year, valid_from, valid_to, ...)`
  - `employee_benefit_enrollments(id, employee_id, benefit_program_id, year, sessions_used, ...)`
  - `usage_events(id, org_id, therapy_type, date, employee_ref, department, ...)`
  - `therapy_notes(id, appointment_id, therapist_id, content_encrypted, ...)`

- All tenant-scoped queries must include `org_id` explicitly (or derive from current user’s org context in the service layer).

## Status & future changes

- For v1, PostgreSQL with shared-schema multi-tenancy is the committed strategy.
- If usage patterns evolve or regulatory requirements change, future options include:
  - Moving some heavy analytical workloads to a dedicated warehouse (e.g., BigQuery/Redshift/Snowflake).
  - Introducing schema-per-tenant or DB-per-tenant only for the largest or most regulated customers.
  - Using PostgreSQL partitioning for large tables (appointments, usage_events) if needed.

For now, the chosen approach balances **simplicity, correctness, and realism** for a senior-level full-stack project.
