# TherapyHub – Roles & Flows (v1)

This document describes the main roles in TherapyHub and the core end-to-end flows for each. It is intentionally product-focused but precise enough to drive database design, API contracts, and authorization logic.

---

## 1. Roles Overview

- **Visitor**

  - Unauthenticated user browsing the public site.
  - Can view marketing content and a limited public therapist directory, but cannot book.

- **Individual patient**

  - A user with no organization affiliation (`org_id = null`).
  - Books and manages self-paid therapy sessions as a private individual.

- **Corporate employee**

  - A user linked to a company organization (`org_type = 'company'`, role `Employee`).
  - Uses company-paid, anonymous therapy benefits with per-therapy quotas, and can also book self-paid sessions.

- **Therapist**

  - A practitioner who may be:
    - Freelance (linked to a `solo` organization), or
    - Clinic-based (linked to a `clinic` organization).
  - Manages their profile, availability, and caseload.

- **Clinic admin**

  - Admin for a `clinic` organization.
  - Manages therapists, clinic profile, and clinic-wide schedule and analytics.

- **HR admin**

  - Admin for a `company` organization.
  - Configures benefit programs, onboards employees, and views anonymous usage analytics.

- **Platform admin**
  - Global admin for the entire platform.
  - Manages organizations, global settings, and monitors operational health.

---

## 2. Core Flows by Role

### 2.1 Individual patient

#### 2.1.1 Sign up & login

**Goal**  
Allow a new individual to create an account and access their personal dashboard. Allow existing users to log in securely.

**Preconditions**

- User is not logged in.
- User is not following a corporate invite link (no `org_id` context).

**Main steps**

1. **[User]** Visits TherapyHub and selects “Sign up as individual”.
2. **[System]** Shows sign-up form:
   - Required: name, email, password.
   - Optional: basic preferences (therapy type interest, language, mode).
3. **[User]** Submits the form.
4. **[System]**
   - Validates input (format, password strength).
   - Checks that email is not already in use.
   - Creates a `User` record with:
     - `role = 'Patient'`,
     - `org_id = null`.
   - (Optional) Sends verification email.
5. **[System]** Creates an authenticated session (JWT or httpOnly cookie) and redirects to the patient dashboard.
6. **[User]** On subsequent visits:
   - Clicks “Login”, provides email + password.
7. **[System]**
   - Verifies credentials.
   - Creates/refreshes session and redirects to dashboard.

**Postconditions**

- A new `User` exists with no organization association and role `Patient`.
- User is authenticated and can access patient-only pages.
- Login and sign-up flows are auditable (logs, failed attempts counted for rate limiting).

---

#### 2.1.2 Book a self-paid session

**Goal**  
Allow an individual patient to find a suitable therapist and book a self-paid therapy session.

**Preconditions**

- User is logged in as an individual patient (`role = 'Patient'`, `org_id = null`).
- Therapist profiles and availability slots already exist in the system.

**Main steps**

1. **[User]** Navigates to “Book a session”.
2. **[System]** Displays search/filter UI:
   - Therapy type (mental, speech, physio),
   - Mode (online / in-person),
   - Language, gender preference (optional),
   - Location (for in-person).
3. **[User]** Applies filters and submits search.
4. **[System]**
   - Queries therapists matching filters.
   - Returns a paginated list.
5. **[User]** Selects a therapist to view their profile and availability.
6. **[System]**
   - Fetches availability slots for that therapist (for selected date range).
7. **[User]** Selects a time slot and clicks “Continue”.
8. **[System]**
   - Validates that the slot:
     - Exists,
     - Is still available,
     - Belongs to the selected therapist.
9. **[User]**
   - Reviews summary (therapist, date/time, modality).
   - Confirms booking.
10. **[System]** (within a transactional boundary):
    - Creates an `Appointment` with:
      - `patient_id = current user`,
      - `therapist_id = chosen therapist`,
      - `org_id = therapist.org_id` (clinic/solo),
      - `payer = 'self'`,
      - `status = 'confirmed'`.
    - Marks the slot as occupied (or removes it).
11. **[System]**
    - Emits real-time events to relevant rooms:
      - `therapist:<therapistId>`,
      - `org:<orgId>:schedule`.
    - Sends confirmation email/notification (later phases).
12. **[User]** Sees the appointment appear in “Upcoming sessions”.

**Postconditions**

- A new `Appointment` exists with `payer = 'self'` and `status = 'confirmed'`.
- The chosen slot is no longer available for others.
- Therapist schedule views reflect the new appointment (via real-time update or on reload).

---

#### 2.1.3 Manage existing appointments

**Goal**  
Allow an individual patient to review and manage their appointments, including cancellation rules.

**Preconditions**

- User is logged in as a patient.
- Appointments exist for this user.

**Main steps**

1. **[User]** Navigates to “My appointments”.
2. **[System]**
   - Displays two lists:
     - Upcoming appointments.
     - Past appointments.
3. **[User]** Clicks an upcoming appointment for details.
4. **[System]**
   - Shows appointment details:
     - Therapist, therapy type, date/time, mode, location.
     - Status (`confirmed`, `pending`, etc.).
5. **[User]** If within allowed cancellation window, clicks “Cancel appointment”.
6. **[System]**
   - Validates:
     - Appointment belongs to this user.
     - Appointment is cancellable (not already started/past or too close to start time based on policy).
7. **[System]** Updates:
   - `Appointment.status = 'cancelled'`.
   - Frees the slot (and possibly makes it visible again for booking).
   - Emits real-time events to:
     - `therapist:<therapistId>`,
     - `org:<orgId>:schedule`.
8. **[User]** Sees the appointment moved to cancelled state, and it no longer appears as active.

**Postconditions**

- Appointment status reflects any changes made by the user.
- Therapist/clinic views reflect cancellations in real-time or on refresh.
- Cancellation policy is consistently enforced.

---

### 2.2 Corporate employee

#### 2.2.1 Activate account with company benefits

**Goal**  
Allow an employee to activate their TherapyHub account with company benefits so that quotas and anonymity rules apply.

**Preconditions**

- A `company` organization exists.
- HR has either:
  - Imported employee records (with email and employee code/department), or
  - Generated invite links tied to that company.
- Benefit programs for the company may already exist but are not required for account activation.

**Main steps**

1. **[User]** Receives an email invite or portal link from HR.
2. **[User]** Clicks the link:
   - Link contains a token referencing the company and optionally an employee record stub.
3. **[System]**
   - Validates token (not expired, not already consumed).
   - Resolves `org_id` and any known employee metadata (department, level, employee code).
4. **[System]** Shows “Activate your account” form:
   - Name, email (pre-filled if known), password.
5. **[User]** Submits the form.
6. **[System]**
   - Creates or updates the `User` with:
     - `role = 'Employee'`,
     - `org_id = company.org_id`.
   - Creates/links an `Employee` record:
     - `employee_ref` / `employee_code`,
     - department, level, etc.
   - Links the employee to active benefit programs via `employee_benefit_enrollments` (with starting `sessions_used = 0` per therapy type).
7. **[System]** Logs the activation event and signs the user in.
8. **[User]** Lands on the **Employee Dashboard**, with a “Benefits” card summarising free sessions per therapy type.

**Postconditions**

- The user is authenticated and linked to their company (`org_id`).
- The user has one or more benefit enrollments (if configured by HR).
- The UI can show current quotas and usage per therapy type.

---

#### 2.2.2 Book a company-paid session (uses quota)

**Goal**  
Allow a corporate employee to book a session where the company pays via a predefined benefit program, while maintaining anonymous HR analytics.

**Preconditions**

- User is logged in as `Employee` with `org_type = 'company'`.
- At least one active `benefit_program` exists for this org and the chosen therapy type.
- The employee has an `employee_benefit_enrollment` for that program/year with remaining sessions.

**Main steps**

1. **[User]** Navigates to “Book a session”.
2. **[System]**
   - Recognizes user as `Employee` of a `company`.
   - Displays available therapy types indicating which are covered by company benefits.
3. **[User]** Selects a therapy type that is included in a benefit program.
4. **[System]**
   - Resolves applicable `benefit_program` and `employee_benefit_enrollment` for the current year.
   - Checks remaining `sessions_used < sessions_per_year`.
5. **[User]** Searches and selects a therapist, then chooses a slot (similar to individual flow).
6. **[System]** On “Confirm booking”:
   - Starts a transaction and (optionally) a Redis lock on the slot.
   - Validates:
     - Slot availability.
     - Benefit program validity (dates, active flag).
     - Remaining employee quota.
   - Creates an `Appointment` with:
     - `org_id = company.org_id` (as payer org),
     - `therapist_id`, `patient_id` as usual,
     - `therapy_type`,
     - `payer = 'org'`,
     - `status = 'confirmed'`.
   - Increments `employee_benefit_enrollment.sessions_used` for that therapy type/year.
   - Inserts a `usage_event` record containing:
     - `org_id`, `therapy_type`, date, department, and a pseudonymous `employee_ref`.
     - No personally identifiable name/email.
   - Commits the transaction and releases any lock.
7. **[System]**
   - Emits real-time events to:
     - `therapist:<therapistId>`,
     - `org:<therapyProviderOrgId>:schedule` (clinic/solo),
     - (Optionally) `org:<companyOrgId>` if HR dashboards need near-real-time updates.
8. **[User]** Sees the confirmed appointment on their dashboard and updated “Benefits” counts.

**Postconditions**

- A confirmed appointment exists with `payer = 'org'`.
- Employee’s quota is reduced correctly and atomically.
- An anonymized `usage_event` exists for HR analytics.
- No double booking occurs for the chosen slot.

---

#### 2.2.3 Book a self-paid session after quota is exhausted

**Goal**  
Allow a corporate employee to continue using TherapyHub as an individual once their company-paid quota is exhausted.

**Preconditions**

- User is logged in as `Employee`.
- Benefit program exists but their **remaining sessions for the chosen therapy type are 0** for the current year.

**Main steps**

1. **[User]** Goes to “Book a session” and picks a therapy type.
2. **[System]**
   - Checks benefit program and enrollment for that therapy type/year.
   - Determines that the employee has no remaining quota.
3. **[System]**
   - Indicates in the UI that:
     - Company-paid quota is exhausted,
     - New bookings for this therapy type will be self-paid (clear messaging).
4. **[User]** Continues as normal:
   - Chooses therapist,
   - Picks slot,
   - Clicks “Confirm booking”.
5. **[System]**
   - Runs the same validations as a normal patient booking:
     - Slot availability,
     - Therapist status.
   - Creates an `Appointment` with:
     - `patient_id = user`,
     - `therapist_id = chosen therapist`,
     - `org_id = therapist.org_id` (clinic/solo),
     - `payer = 'self'`,
     - `status = 'confirmed'`.
   - (Later phase) Initiates payment flow if configured.
   - Does **not** update `employee_benefit_enrollment` or create a company benefit `usage_event` for this appointment.
6. **[User]** Sees the appointment listed, clearly marked as self-paid in their history.

**Postconditions**

- A confirmed, self-paid appointment exists (`payer = 'self'`), independent of corporate quota.
- Company benefit usage and HR analytics remain unchanged by this booking.

---

### 2.3 Therapist (freelance or clinic)

#### 2.3.1 Sign up as a freelance therapist

**Goal**  
Enable a practitioner to sign up as a freelance therapist with their own `solo` organization.

**Preconditions**

- Therapist is not logged in.
- No existing account is tied to their email (or the system will guide them to link).

**Main steps**

1. **[User]** Selects “Sign up as therapist”.
2. **[System]** Shows therapist sign-up form:
   - Personal details, qualifications, license info.
   - Therapy types offered, languages, fees.
3. **[User]** Submits the form.
4. **[System]**
   - Validates data.
   - Creates a new `Organization` with:
     - `type = 'solo'`.
   - Creates a `User` linked to that org with:
     - `role = 'Therapist'`.
   - Creates a `Therapist` profile entity linked to the user + org.
5. **[System]** Logs the sign-up and authenticates the therapist.
6. **[User]** Lands on the **Therapist Dashboard** and is prompted to set up availability.

**Postconditions**

- A `solo` organization exists for this therapist.
- The therapist can start adding availability and receiving bookings.

---

#### 2.3.2 Join a clinic as a therapist

**Goal**  
Allow a therapist to be associated with an existing clinic organization rather than a solo practice.

**Preconditions**

- A `clinic` organization already exists.
- Clinic admin has sent an invite or the therapist applied to join.

**Main steps**

1. **[Clinic admin]** Sends an invite to a therapist’s email from clinic admin UI.
2. **[System]** Creates a pending invite tied to `org_id = clinic.id` and email.
3. **[Therapist]** Receives invite and clicks the link.
4. **[System]**
   - If the therapist already has a user account:
     - Offers to link their existing therapist profile to the clinic.
   - Otherwise, shows sign-up form as in 2.3.1.
5. **[System]**
   - On acceptance:
     - Links the therapist user to the `clinic` org as a therapist.
     - Optionally keeps the `solo` org for private practice, or migrates fully depending on design (for v1 you can choose one).
6. **[Therapist]** Can now:
   - See clinic schedule,
   - Receive bookings routed via the clinic.

**Postconditions**

- Therapist is associated with the clinic organization as a `Therapist`.
- Booking and schedule views include clinic appointments for this therapist.

---

#### 2.3.3 Define & manage availability

**Goal**  
Allow therapists to specify when they are available for bookings and adjust this over time.

**Preconditions**

- User is logged in as `Therapist`.

**Main steps**

1. **[User]** Opens “Availability” settings.
2. **[System]** Shows:
   - Current recurring slots,
   - One-off overrides (if any).
3. **[User]** Creates or edits availability:
   - Selects day(s) of week, time ranges, mode (online/clinic).
   - Optionally sets validity period (start/end dates).
4. **[System]**
   - Validates ranges (no negative durations, etc.).
   - Saves data in `availability_slots` or a normalized structure used to generate slots.
5. **[User]** Can remove or adjust future availability without affecting past appointments.

**Postconditions**

- The system can derive available time slots for the therapist for any given date range.
- Future booking searches use this availability.

---

#### 2.3.4 Handle bookings (view, prepare, follow-up)

**Goal**  
Allow therapists to manage their schedule and interact with individual appointments.

**Preconditions**

- Therapist has existing appointments.

**Main steps**

1. **[User]** Opens “Schedule” page.
2. **[System]**
   - Joins Socket.IO rooms:
     - `therapist:<therapistId>`,
     - `org:<orgId>:schedule`.
   - Loads current appointments for the selected date range.
3. **[System]** Listens for real-time events:
   - New bookings,
   - Cancellations,
   - Reschedules (if supported).
4. **[User]**
   - Clicks an appointment to view:
     - Patient info (as allowed),
     - Therapy type, date/time, mode.
     - Pre-session intake info.
5. **[User]** After the session:
   - Adds private notes (stored in `therapy_notes` linked to appointment).
6. **[System]**
   - Saves notes with proper access control (only therapist + maybe patient, never HR).
   - Sends any necessary follow-up reminders (future enhancement).

**Postconditions**

- Therapists always see an up-to-date view of their schedule.
- Notes are securely stored and isolated from HR analytics.

---

### 2.4 Clinic admin

#### 2.4.1 Create and manage a clinic organization

**Goal**  
Allow a clinic admin to register a clinic on TherapyHub and maintain its profile.

**Preconditions**

- User is not linked to any existing organization (or is explicitly choosing to create a new clinic org).

**Main steps**

1. **[User]** Selects “Sign up as clinic” or “Create clinic organization”.
2. **[System]** Shows a form:
   - Clinic name, address, contact info.
3. **[User]** Submits the form.
4. **[System]**
   - Creates an `Organization` with `type = 'clinic'`.
   - Creates a `User` (if needed) with `role = 'ClinicAdmin'`, linked to this org.
5. **[System]** Redirects to **Clinic Admin Dashboard**.

**Postconditions**

- A new `clinic` org exists.
- Clinic admin can start inviting therapists and configuring clinic settings.

---

#### 2.4.2 Invite and manage therapists

**Goal**  
Allow clinic admins to manage the therapists who belong to their clinic.

**Preconditions**

- User is logged in as `ClinicAdmin`.

**Main steps**

1. **[User]** Navigates to “Therapists” management.
2. **[System]** Shows current list of therapists (if any).
3. **[User]** Clicks “Invite therapist” and enters therapist email and optional message.
4. **[System]**
   - Creates an invite record with `org_id = clinic.id`.
   - Sends email with activation link.
5. **Therapist** accepts invite (as in 2.3.2), and once done:
   - Appears in the clinic’s therapist list.
6. **Clinic admin** can:
   - Deactivate therapists,
   - Control visibility (public search or not).

**Postconditions**

- Clinic has a set of therapist accounts linked to its organization.
- Only active therapists show up in patient searches for that clinic.

---

#### 2.4.3 Monitor clinic schedule

**Goal**  
Provide the clinic admin a global view of all upcoming sessions.

**Preconditions**

- Clinic has therapists and scheduled appointments.

**Main steps**

1. **[User]** Opens “Clinic schedule”.
2. **[System]**
   - Joins `org:<clinicOrgId>:schedule` room via Socket.IO.
   - Loads appointments for all therapists in that org for the selected date range.
3. **System** listens for:
   - New appointments,
   - Cancellations,
   - Reschedules.
4. **[User]**
   - Filters by therapist, therapy type, date.
   - Clicks appointments for high-level details (not notes).
5. (Future) **[User]** may export or print daily schedules.

**Postconditions**

- Clinic admin can always view an up-to-date global schedule.

---

### 2.5 HR admin (company)

#### 2.5.1 Create and configure benefit programs

**Goal**  
Allow HR admins to configure therapy benefit programs with per-therapy quotas and anonymity rules.

**Preconditions**

- HR admin is logged in as `HRAdmin` for a `company` org.

**Main steps**

1. **[User]** Opens “Benefits” or “Programs” section.
2. **[System]** Shows list of existing programs (if any).
3. **[User]** Clicks “Create program”.
4. **[System]** Presents form:
   - Program name (e.g. “2025 Mental Health Support”),
   - Therapy type(s),
   - Sessions per year per employee,
   - Validity dates.
   - Anonymity mode (for v1 this is always “anonymous to HR”).
5. **[User]** Submits program.
6. **[System]**
   - Creates `benefit_program` record linked to the company.
   - Does not yet allocate to specific employees (that’s handled via enrollments/import).

**Postconditions**

- One or more benefit programs exist, ready to be linked to employees.

---

#### 2.5.2 Onboard employees (import/invite)

**Goal**  
Let HR onboard employees into TherapyHub and link them to benefit programs.

**Preconditions**

- At least one benefit program exists.

**Main steps**

1. **[User]** Opens “Employees” or “Enrollment” section.
2. **[System]** Offers:
   - CSV import template (employee_code, department, level, email),
   - Manual add,
   - Or invite via email address.
3. **[User]** Uploads CSV or adds employees.
4. **[System]**
   - Validates data (emails, duplicates, etc.).
   - Creates `Employee` records and “pending” user/linkage entries.
   - For each employee, creates `employee_benefit_enrollments` for relevant programs/year.
   - Generates invite tokens, if using email invites.
5. **[System]** Sends activation emails.
6. **Employees** activate their accounts (flow 2.2.1).

**Postconditions**

- Employee records and benefit enrollments exist.
- Employees can activate and see their benefits.

---

#### 2.5.3 View anonymous usage analytics

**Goal**  
Allow HR admins to see how benefits are being used without exposing individual identities or clinical details.

**Preconditions**

- Employees have booked and attended some company-paid sessions.
- `usage_events` have been recorded.

**Main steps**

1. **[User]** Opens “Usage analytics” section.
2. **[System]**
   - Provides filters:
     - Date range,
     - Therapy type,
     - Department, location (from employee metadata).
   - Queries aggregated `usage_events`:
     - Total sessions,
     - Unique pseudonymous employees,
     - Count by therapy type, department, etc.
3. **[System]** Displays:
   - Charts/tables like:
     - Sessions used vs allocated by therapy type,
     - Adoption by department,
     - Trend of usage over time.
4. **[User]** Interprets usage to:
   - Justify renewals,
   - Adjust program design.

**Postconditions**

- HR sees only aggregated and pseudonymous data.
- No direct access to named patients or therapy notes.

---

### 2.6 Platform admin

#### 2.6.1 Manage organizations

**Goal**  
Allow platform admins to manage all organizations (clinics, companies, solo practices).

**Preconditions**

- User is logged in as `PlatformAdmin`.

**Main steps**

1. **[User]** Opens “Organizations” admin view.
2. **[System]** Lists organizations with type, status, metadata.
3. **[User]**
   - Can create new organizations,
   - Edit details,
   - Suspend or deactivate organizations.
4. **[System]** Enforces:
   - Deactivated orgs cannot create new appointments,
   - Users of deactivated orgs are restricted appropriately.

**Postconditions**

- Organization lifecycle is under admin control.

---

#### 2.6.2 Monitor system health & metrics

**Goal**  
Provide an internal Ops view to monitor key health indicators.

**Preconditions**

- Metrics middleware and Web Vitals reporting are implemented.

**Main steps**

1. **[User]** Opens “Ops dashboard”.
2. **[System]**
   - Queries metrics store for:
     - Request counts,
     - p95 latency,
     - Error rates per key endpoint.
   - Queries stored Web Vitals data for main flows (e.g. booking).
3. **[System]** Displays:
   - Charts for latency and errors over time,
   - Web Vitals summaries (LCP/INP/CLS).
4. **[User]** Uses this view to:
   - Spot regressions,
   - Validate performance improvements.

**Postconditions**

- Platform admin has visibility into real-world performance and can prioritize improvements.
