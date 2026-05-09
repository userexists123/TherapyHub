# Phase 7 Context and Role Architecture

Phase 7 changes TherapyHub authorization from a single-role organization model to a context-aware, roles-array model.

The goal is to express product intent in authorization code instead of relying only on generic role checks.

## Core model

A signed-in user has an active organization context.

Today, the active context is still stored in the existing session user shape:

- `orgId`
- `membershipId`
- `roles`

Phase 8 will move this toward an explicit `activeContext` session object with:

- `orgId`
- `membershipId`
- `kind`
- `category`
- `roles`

Until that session migration is complete, backend guards derive context kind from the active organization record.

## Organization kinds

Allowed organization kinds:

- `personal_consumer`
- `consumer_org`
- `provider_org`
- `solo_provider`

### personal_consumer

A hidden personal context for an individual service recipient.

Expected roles:

- `Member`

Allowed product capabilities:

- Discover providers.
- Request appointments.
- View own appointments.
- Use personal or self-pay booking flows when available.

Not allowed:

- Benefit administration.
- Invites.
- Provider team management.
- Provider schedule management.

### consumer_org

A consumer-side organization that sponsors or organizes access to services.

Expected roles:

- Member: `["Member"]`
- Admin who can also receive services: `["OrgAdmin", "Member"]`

Allowed product capabilities:

- Members can discover providers and request appointments.
- Admins can manage consumer-side benefits.
- Admins can manage eligible consumer-side invites.
- Admins can see organization-level aggregate statistics once analytics are implemented.

Not allowed:

- Provider profile or availability management.
- Provider team operations.
- Access to individual member appointment details through admin surfaces.
- Access to private notes or outcomes.

### provider_org

A provider-side organization that supplies therapy services.

Expected roles:

- Admin: `["OrgAdmin"]`
- Therapist: `["Therapist"]`
- Admin who also provides services: `["OrgAdmin", "Therapist"]`

Allowed product capabilities:

- Provider admins can manage provider-side organization settings and team operations.
- Provider admins can manage provider-side invites.
- Therapists can manage their own therapist profile and availability.
- Therapists can view and act on their own appointment requests.

Not allowed:

- Consumer benefit administration.
- Browsing full consumer organization directories.
- Access to unrelated provider or consumer data.

### solo_provider

A hidden solo provider context for an individual therapist.

Expected roles:

- `["OrgAdmin", "Therapist"]`

Allowed product capabilities:

- Manage own therapist profile.
- Manage own availability.
- View and act on own appointments and requests.

Not allowed:

- Invites.
- Benefits.
- Provider team management.
- HR analytics.

## Roles-array helpers

Use the roles-array helpers for authorization logic:

- `hasRole`
- `hasAnyRole`
- `hasAllRoles`
- `normalizeOrgRoles`

Avoid writing new business logic that depends on a long-term single `role` string.

Temporary compatibility with `role` is acceptable only where older session or migration code still requires it.

## Context-specific guards

Use context-specific guards for route authorization.

### `requireServiceRecipient`

Allowed contexts:

- `personal_consumer`
- `consumer_org`

Required role:

- `Member`

Use for:

- Provider discovery.
- Member appointment requests.
- Member appointment listing.
- Member appointment cancellation.
- Member benefit summary.

### `requireConsumerAdmin`

Allowed contexts:

- `consumer_org`

Required role:

- `OrgAdmin`

Use for:

- Benefit programs.
- Benefit enrollments.
- Consumer-side benefit member management.
- Future aggregate HR analytics.

Do not use this guard for provider orgs, solo providers, or personal consumers.

### `requireProviderAdmin`

Allowed contexts:

- `provider_org`

Required role:

- `OrgAdmin`

Use for provider-organization admin surfaces that should not be available to solo providers.

Examples:

- Provider team management.
- Provider organization admin operations.
- Future provider-side admin reporting.

### `requireProviderTherapist`

Allowed contexts:

- `provider_org`
- `solo_provider`

Required role:

- `Therapist`

Use for:

- Therapist profile management.
- Therapist availability management.
- Therapist appointment schedule.
- Therapist appointment request confirmation or decline.

### `requireManagedOrganizationAdmin`

Allowed contexts:

- `consumer_org`
- `provider_org`
- `solo_provider`

Required role:

- `OrgAdmin`

Use for organization settings that are safe for managed contexts.

Do not use this for invite management because solo providers must not manage invites.

### `requireInviteManagingAdmin`

Allowed contexts:

- `consumer_org`
- `provider_org`

Required role:

- `OrgAdmin`

Use for invite creation and future invite lifecycle endpoints.

Do not allow:

- `personal_consumer`
- `solo_provider`

## Route mapping after May 8

### Appointments

Service recipient routes:

- `POST /appointments/request`
- `GET /appointments/me`
- `POST /appointments/:appointmentId/cancel`

Provider therapist routes:

- `GET /appointments/me/schedule`
- `GET /appointments/me/requests`
- `POST /appointments/:appointmentId/confirm`
- `POST /appointments/:appointmentId/decline`

### Therapists

Service recipient routes:

- `GET /therapists`

Provider therapist routes:

- `GET /therapists/me`
- `POST /therapists/me`
- `PATCH /therapists/me`
- `GET /therapists/me/availability`
- `POST /therapists/me/availability`
- `PATCH /therapists/me/availability/:slotId`
- `DELETE /therapists/me/availability/:slotId`

### Benefits

Service recipient routes:

- `GET /benefits/me`

Consumer admin routes:

- `GET /benefits/programs`
- `POST /benefits/programs`
- `PATCH /benefits/programs/:programId`
- `GET /benefits/members`
- `GET /benefits/enrollments`
- `POST /benefits/enrollments`
- `DELETE /benefits/enrollments/:enrollmentId`

### Organization

Managed organization admin routes:

- `PATCH /org/settings`

Read-only current organization route:

- `GET /org/me`

### Invites

Public or auth-neutral invite routes:

- `GET /invites/:token`
- `POST /invites/accept`

Invite-managing admin routes:

- `POST /invites`

### Audit logs

Managed organization admin routes:

- `GET /audit-logs`

### Observability

Platform-admin-only routes:

- `GET /observability/summary`

Observability is platform operational data and must not be exposed to ordinary organization admins.

## Migration rollback review

### Organization context fields migration

Adds:

- `Organization.kind`
- `Organization.category`
- `Organization.isInternal`

Backfill behavior:

- `company` maps to `consumer_org` and `company`
- `clinic` maps to `provider_org` and `clinic`
- `solo` maps to `solo_provider` and `solo`
- unknown or remaining rows map to `provider_org` and `other`

Rollback removes:

- context indexes
- context check constraints
- `isInternal`
- `category`
- `kind`

Expected rollback tradeoff:

- Rolling back removes the new context metadata.
- Legacy `Organization.type` remains intact.

### OrgMembership roles migration

Adds:

- `OrgMembership.roles`

Backfill behavior:

- existing single `role` is copied into a one-element `roles` array

Rollback behavior:

- recreates `role`
- copies the first value from `roles` into `role`
- removes roles check constraint
- drops `roles`

Expected rollback tradeoff:

- Multi-role memberships lose extra roles on rollback because the legacy schema can store only one role.
- This is expected and should be accepted only when intentionally rolling back Phase 7.

## Test coverage added in Phase 7

The context guard test suite covers:

- personal consumer member service-recipient access
- consumer admin with `["OrgAdmin", "Member"]` service-recipient access
- consumer admin benefit/admin eligibility
- provider admin eligibility
- provider admin plus therapist eligibility
- solo provider therapist eligibility
- solo provider invite rejection
- personal consumer admin rejection
- provider context service-recipient rejection
- missing active context rejection
- missing organization rejection

## Pre-Phase-8 checklist

Before starting Phase 8, confirm:

- `npm test -- --runInBand` passes in `apps/api`
- `npm run build` passes in `apps/api`
- `npm run lint` passes in `apps/api`
- existing login still returns roles array
- service-recipient routes reject provider contexts
- consumer benefit admin routes reject provider and solo provider contexts
- invite creation rejects solo provider contexts
- provider therapist routes allow provider therapists and solo provider therapists
- provider admin routes do not accidentally grant solo providers provider-org-only powers

## Guard selection rule

When adding or changing backend routes, choose the guard based on the product action, not just the user role.

Use this order:

1. Is the actor receiving services?
   - Use `requireServiceRecipient`.

2. Is the actor administering consumer benefits or consumer analytics?
   - Use `requireConsumerAdmin`.

3. Is the actor administering a provider organization team or provider-org-only operation?
   - Use `requireProviderAdmin`.

4. Is the actor acting as a therapist?
   - Use `requireProviderTherapist`.

5. Is the actor managing a general organization setting?
   - Use `requireManagedOrganizationAdmin`.

6. Is the actor managing invites?
   - Use `requireInviteManagingAdmin`.

Avoid using generic `requireRole` or `requireAnyRole` for new business routes when context kind matters.