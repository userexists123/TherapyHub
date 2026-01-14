# TherapyHub – Product Brief (v1)

## 1. Problem

### For individuals

- Accessing reliable mental health, speech therapy, and physiotherapy is fragmented across different apps, clinics, and WhatsApp numbers.
- Booking, rescheduling, and tracking sessions is often manual and messy, leading to missed appointments and poor continuity of care.
- Many people want discreet access to therapy without involving their employer or family, but still struggle with discovery and convenience.

### For corporate employees & HR

- Employers want to offer therapy benefits (especially mental health) but need:
  - Anonymous usage reporting (to protect employee privacy),
  - Evidence of adoption and impact (to justify budget),
  - A predictable quota model (e.g. X sessions per employee per year).
- Most EAP/benefit setups are opaque: HR either gets almost no data, or too much sensitive data.
- Managing different providers for mental health, physio, and speech therapy across locations is operationally heavy.

### For therapists, clinics, and freelancers

- Freelance therapists and small clinics often juggle calls, spreadsheets, and messaging apps to manage bookings, reminders, and cancellations.
- There is no single platform where:
  - Freelancers and clinics can list services,
  - Corporate employees can redeem company-paid sessions anonymously,
  - Individual self-pay clients can also book easily.
- Existing platforms are often brand-centric (one clinic network) or focus on a single therapy domain, limiting reach and flexibility.

---

## 2. Proposed Solution

TherapyHub is a multi-tenant therapy booking platform for individuals, companies, and therapists. It supports mental health, speech therapy, and physiotherapy sessions delivered by freelance therapists and clinics. Individual users can search and book sessions directly. Corporate employees can use company-paid therapy benefits with fixed, per-therapy quotas, while HR only sees anonymous, aggregated usage data. Therapists (freelance or clinic-based) manage their availability, schedules, and sessions in one place. The platform is built as a SaaS-style, multi-tenant system with real-time scheduling, strict tenant isolation, and production-grade engineering practices (caching, rate limiting, observability).

---

## 3. Users & Roles

- **Visitor** – Unauthenticated user browsing public pages and high-level therapist information.
- **Individual patient** – A user not linked to any organization; books and manages self-paid sessions.
- **Corporate employee** – A user linked to a company organization; can book sessions using company-paid benefits (anonymous from HR’s perspective) and also self-pay beyond quotas.
- **Therapist** – A practitioner who can be freelance (solo org) or part of a clinic; manages profile, availability, and sessions.
- **Clinic admin** – Admin for a clinic organization; manages therapists, schedules, and basic clinic-level analytics.
- **HR admin** – Admin for a company organization; configures benefit programs, onboards employees, and views anonymous usage analytics.
- **Platform admin** – Global admin for the platform; manages organizations, monitors system health, and handles operational tasks.

---

## 4. Core Use Cases (per user type)

### Individual patient

- Sign up and maintain a personal profile and preferences.
- Browse therapists by therapy type, specialization, language, mode (online/clinic), and location.
- View therapist availability and book, reschedule, or cancel sessions.
- See upcoming and past appointments in a dashboard.
- (Later phase) Pay for sessions via integrated payment methods.

### Corporate employee

- Sign up or activate an account via company invitation; automatically linked to their company organization.
- See a “Benefits” view showing available free sessions per therapy type (e.g. 6 mental / 4 physio per year).
- Book sessions in the same way as an individual user, with the system automatically applying company-paid quotas where applicable.
- Continue to use the platform for self-paid sessions after quotas are exhausted.
- Trust that HR sees only anonymized usage, not identifiable details or therapy notes.

### Therapist (freelance or clinic)

- Create and maintain a therapist profile (qualifications, focus areas, languages, fees, online/clinic locations).
- Define and update availability slots (recurring and one-off).
- View a calendar of upcoming sessions (including corporate and self-pay bookings).
- Receive real-time updates when new appointments are booked or cancelled.
- Before a session, access relevant intake information; after a session, add private notes (never shared with HR).

### Clinic admin

- Create and manage a clinic organization.
- Invite and manage therapists within the clinic.
- Configure which therapists are publicly discoverable.
- View the clinic-wide schedule, with live updates for bookings and cancellations.
- See basic clinic-level analytics (e.g., sessions per therapist, cancellations, popular therapy types).

### HR admin (company)

- Create and configure benefit programs per therapy type (e.g. 6 mental health sessions/year/employee).
- Import or invite employees to the platform and link them to benefit programs.
- See anonymous, aggregated usage analytics:
  - Sessions used vs allocated per therapy type and date range.
  - Adoption by department, location, or level (based on non-sensitive employee metadata).
- Monitor high-level utilization and renewal needs without accessing individual identities or notes.

### Platform admin

- Create, approve, and manage organizations (clinics, companies, and solo practices).
- Manage global settings and feature flags.
- View operational dashboards for:
  - API latency and error rates,
  - Key Web Vitals metrics from the booking flows.
- Troubleshoot issues using structured logs and metrics.

---

## 5. In-Scope for v1

### Product scope (features)

- Authentication and authorization with roles:
  - Individual, Employee, Therapist, Clinic admin, HR admin, Platform admin.
- Multi-tenancy:
  - Organizations of type `clinic`, `company`, and `solo` (freelance).
  - All key data entities scoped by `org_id`.
- Therapist profiles and availability management.
- Booking flows for:
  - Individual, self-pay users.
  - Corporate employees with company-paid quotas.
- Corporate benefit programs:
  - Per-therapy-type annual session quotas per employee.
  - Anonymous usage tracking for HR (aggregated analytics only).
- Real-time updates (Socket.IO):
  - Live schedule updates for therapists and clinic admins.
  - Real-time notifications for new/cancelled bookings.
- Redis-backed infrastructure:
  - Caching for therapist search and availability.
  - Rate limiting for sensitive endpoints (login, booking).
  - Distributed locks to prevent double bookings.
- Basic payments (later phase in v1):
  - Self-pay flow for individual bookings.
  - Simple tracking of company session consumption vs purchased capacity.
- Observability basics:
  - Metrics middleware for key API endpoints (count, latency, errors).
  - Web Vitals collection from booking page(s).
  - Internal Ops dashboard exposing these metrics.

### Engineering scope (practices & stack)

- TypeScript across frontend and backend.
- Next.js (App Router) on the frontend with Tailwind CSS.
- Node.js + Express.js backend with a modular architecture.
- PostgreSQL as the primary relational database.
- Redis as cache, rate limit store, lock store, and simple queue backend.
- Socket.IO for real-time features (with Redis adapter for scaling).
- ESLint and Prettier enforcing consistent code style.
- Jest (+ React Testing Library and Supertest) for unit and integration tests.
- GitHub Actions CI pipeline running lint, tests, and builds on each push/PR.
- Containerization with Docker for local development and deployment.

---

## 6. Out-of-Scope for v1

- AI-driven features (e.g. automated triage, summaries, personalization).
- Built-in video or audio calling; v1 assumes sessions happen outside the platform or via generic links.
- Insurance claim processing or complex medical billing workflows.
- Deep clinical record-keeping or EMR-level functionality.
- Regulatory compliance automation beyond basic security and privacy best practices.
- Native mobile applications (Android/iOS); v1 is web-only, mobile-responsive.
- Multi-region deployments or active-active disaster recovery; v1 targets a single region with reasonable backups.
- Integration with external HRIS/payroll systems; v1 assumes manual import/export for HR.

---

## 7. Success Criteria (for v1)

For TherapyHub v1 to be considered successful as an engineering and portfolio project:

- A user can sign up, log in, and complete a full booking flow (search → select therapist → pick slot → confirm) as an individual.
- A corporate employee can see their anonymous benefits (per therapy type), book sessions that consume their quota, and continue as self-pay after quota is exhausted.
- A therapist can define availability, receive bookings, and see live updates to their schedule without refreshing the page.
- A clinic admin can see a clinic-wide schedule and basic usage stats scoped to their organization.
- An HR admin can view anonymous, aggregated usage analytics per therapy type and time range, without accessing identifiable patient information or notes.
- The system enforces multi-tenant isolation correctly (no cross-org data leakage) and prevents double booking of a therapist’s slot through idempotent booking logic and locks.
- Redis is effectively used for caching, rate limiting, and booking locks, and these behaviors can be demonstrated and explained.
- The app is deployed to a public environment with:
  - Automated CI (lint, tests, build),
  - Basic metrics available via an Ops dashboard,
  - At least a minimal level of test coverage for critical flows.
