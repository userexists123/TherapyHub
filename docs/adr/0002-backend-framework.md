# ADR 0002 – Backend framework: Express.js + TypeScript

## Status

Accepted

## Date

2025-12-27

## Context

TherapyHub requires an HTTP API backend that:

- Serves multiple clients:
  - The Next.js web frontend (primary),
  - Potential future integrations (e.g., internal tools, mobile apps, partner APIs).
- Implements all domain logic for:
  - Authentication and authorization,
  - Multi-tenancy and RBAC,
  - Therapist profiles and availability,
  - Appointment booking and cancellation,
  - Corporate benefit programs and quotas,
  - Anonymous HR usage analytics,
  - Metrics and Web Vitals ingestion.
- Integrates with:
  - PostgreSQL as the primary relational database,
  - Redis for caching, rate limiting, and distributed locking,
  - Socket.IO for real-time events.

We want a solution that:

- Is **widely used in the Node.js ecosystem**.
- Has a **simple mental model** (routes + middleware).
- Lets us design our own modular architecture (controllers/services/repositories).
- Plays nicely with TypeScript.
- Reflects what many companies (especially in India) still use in production today.

Framework options considered:

1. **Express.js + TypeScript** (with a custom modular structure).
2. **NestJS** (opinionated, Angular-inspired framework).

## Decision

We will use **Express.js with TypeScript** as the primary backend framework for TherapyHub.

We will apply a **modular layering pattern** on top of Express (routes/controllers → services → repositories → infrastructure) instead of using a heavier full-stack framework.

## Rationale

### 1. Simple and familiar mental model

- Express is:
  - Minimal, unopinionated, and widely known.
  - Based on simple concepts: middleware, routing, request/response objects.
- For learning and interviews, Express helps demonstrate:
  - Clear understanding of HTTP and middleware,
  - Ability to design architecture without relying on heavy framework magic.

NestJS is powerful but adds:

- Decorators, modules, DI containers, and conventions that can obscure fundamentals for a portfolio project.

### 2. Full control over architecture

- With Express, we are responsible for:
  - Defining the layering (routes/controllers, services, repositories),
  - Enforcing clear domain boundaries,
  - Choosing how to integrate validation, logging, metrics, and error handling.
- This forces us to **think and design like a senior engineer**, not just follow framework defaults.

Frameworks like Nest provide structure but can:
- Hide some details of how routing, modules, and lifecycles work.

### 3. TypeScript integration

- Express has solid community patterns for TypeScript:
  - Type-safe request/response types,
  - Type-safe middlewares,
  - Integration with validation libraries (e.g. Zod, Joi).
- We can incrementally improve type safety:
  - Shared DTO types between frontend and backend,
  - Typed repository interfaces.

NestJS also has strong TypeScript support, but:

- The learning curve is higher,
- The structure is heavier than needed for a single-service modular monolith.

### 4. Socket.IO and Redis integration

- TherapyHub uses Socket.IO heavily for:
  - Live schedule updates (therapist and clinic admin),
  - Real-time notifications (new bookings, cancellations),
  - Appointment presence (optional).
- Express + Socket.IO on the same server is:
  - Straightforward and well documented,
  - Easy to align with custom auth middleware and tenant context.

Express does not impose constraints on how we mount Socket.IO; we fully control:

- Namespaces,
- Authentication logic,
- Integration with Redis adapter.

### 5. Ecosystem relevance

- Express remains one of the most widely used Node.js frameworks in production.
- Many full-stack JavaScript roles (especially in India) list:
  - Node.js + Express + React/Next + Postgres/Mongo/Redis.
- Using Express demonstrates:
  - Skills that map directly to existing codebases,
  - Ability to work with minimal frameworks and still produce clean, maintainable services.

## Consequences

### Positive

- Very **flexible**: we can introduce any libraries (ORM/query builders, validation, logging) as needed.
- Great for **learning and interviews**:
  - We can explain every layer and middleware clearly.
- Minimal framework lock-in:
  - Future migration to Nest/Fastify or microservices is easier because the core logic is in services/repositories, not tied to framework decorators.

### Negative / Trade-offs

- We must **design and maintain our own structure**:
  - No built-in DI container (we can keep things simple or add one later if needed).
  - No out-of-the-box module system like NestJS.
- More work to:
  - Standardize error handling,
  - Standardize validation,
  - Wire up metrics/logging consistently.

### Alternatives rejected

- **NestJS**

  - Pros:
    - Strong structure, decorators, DI, testing utilities.
    - Feels “enterprisey”, used in many modern Node backends.
  - Cons for this project:
    - Adds complexity and magic that may distract from core learning goals.
    - Makes it harder to show _fundamental_ understanding of HTTP and middleware.
    - Framework-specific knowledge less transferable to plain Node/Express codebases.

## Status & future changes

- For v1, the API will be built on Express.js + TypeScript with a clear internal architecture.
- If the project grows or if a future refactor is desired:
  - Domain services and repositories can be reused in a NestJS or Fastify-based application.
  - The current design intentionally keeps business logic decoupled from Express-specific details where possible.
