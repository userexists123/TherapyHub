# ADR 0001 – Frontend framework: Next.js (App Router)

## Status

Accepted

## Date

2025-12-27

## Context

TherapyHub needs a web frontend that:

- Serves both **marketing/public pages** (for individuals, therapists, clinics, companies).
- Provides **authenticated dashboards** for multiple roles:
  - Patients, corporate employees, therapists, clinic admins, HR admins, platform admins.
- Supports:
  - Good **performance and SEO** for therapist search and marketing content.
  - **Fast, interactive dashboards** for logged-in users.
  - A clean developer experience with **TypeScript** and **React**.

Candidate options considered:

1. **Plain React SPA with Vite or CRA**
2. **Next.js (App Router)**
3. **Remix Run** or other full-stack React frameworks

We want a framework that:

- Makes **SSR/SSG** straightforward for public pages and therapist listings.
- Has first-class **routing, data fetching, and code-splitting** support.
- Integrates well with **Tailwind, TypeScript**, and common tooling.
- Is widely adopted and recognized by hiring teams.

## Decision

I choose **Next.js (App Router)** as the frontend framework for TherapyHub.

## Rationale

### 1. Server-side rendering and SEO out of the box

- Public therapist directory and marketing pages benefit from **SSR/SSG**:
  - Faster first load for new visitors.
  - Better SEO for therapist and clinic discovery pages.
- Next.js provides:
  - Built-in SSR for dynamic routes.
  - Static generation where appropriate.
  - Automatic code splitting per route.

Plain React + Vite/CRA would require more custom setup for SSR or accept weaker SEO/performance for initial loads.

### 2. App Router and server components

- Next.js App Router provides:
  - **Server Components** for data fetching closer to the backend.
  - Layouts, nested routing, and streaming capabilities.
- This helps:
  - Reduce client-side data fetching boilerplate for many pages.
  - Improve performance on critical flows like booking and dashboards.
- It aligns with the current direction of the React ecosystem and what larger teams are adopting.

Remix also offers good data loading, but Next.js App Router is more widely adopted and better recognized.

### 3. Developer experience and ecosystem

- Next.js has:
  - Excellent TypeScript support.
  - First-class integration with Tailwind and popular libraries.
  - Rich documentation and community examples.
- Many production apps (including in India) use Next.js + React + Tailwind as the standard frontend stack, making the skills highly transferable.

Using plain React would require more decisions and boilerplate for routing, bundling, SSR, etc., without clear benefit for this project.

### 4. Clear separation of concerns with API backend

- TherapyHub will use an **Express API** as a separate backend.
- Next.js will:
  - Act as the frontend client for that API.
  - Handle routing, rendering, and UI state.
- This separation mirrors many real-world architectures (Next.js frontend + Node/Express/Nest or other backend).

Next.js also supports API routes, but we intentionally separate concerns and keep API logic in a dedicated backend service.

### 5. Industry relevance

- Next.js is a **de facto standard** in modern React full-stack jobs.
- Using it demonstrates:
  - Familiarity with server-rendered React.
  - Ability to work in a stack many companies already use.

Remix is promising but still less common; plain React SPA is now considered “bare minimum” rather than a strong differentiator.

## Consequences

### Positive

- We get:
  - Built-in SSR/SSG and routing.
  - Strong performance defaults for public pages.
  - Good DX with React, TypeScript, and Tailwind.
- The stack is very relevant to **full-stack JS roles** and **Next.js-centric** job descriptions.
- Easier to talk about **Core Web Vitals** and performance optimizations in a framework designed for it.

### Negative / Trade-offs

- Next.js App Router has a learning curve:
  - Distinction between server and client components.
  - Data fetching patterns differ from traditional SPA.
- Tying the frontend to Next.js means:
  - Some knowledge is framework-specific, not just “pure React”.
- For simple CRUD-only apps, Next.js might be more complex than necessary; however, TherapyHub’s mix of public and private pages justifies the choice.

### Alternatives rejected

- **React SPA (Vite/CRA)**

  - Simpler for a pure client app but weaker SEO and more SSR complexity.
  - Would require manual decisions around routing, code-splitting, and performance.

- **Remix**
  - Strong full-stack story and good data loading model.
  - Less widely adopted than Next.js, slightly weaker for signalling in interviews.
  - TherapyHub already uses an Express backend; Remix’s full-stack co-location is less of a win here.

## Status & future changes

- For v1, Next.js (App Router) is the committed frontend framework.
- If future needs require, we could:
  - Add more client components or SPA-like behavior where necessary.
  - Consider alternative frontends (e.g. mobile apps) that consume the same API, but they would supplement, not replace, the Next.js app.
