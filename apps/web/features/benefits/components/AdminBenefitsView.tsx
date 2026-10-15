import type { FormEvent } from 'react';

import { SummaryCard } from '@/components/ui/SummaryCard';

import type {
  BenefitEnrollment,
  BenefitProgram,
  BenefitUsageLedger,
  ConsumerOrgPrivacySafeAnalytics,
  OrgBenefitMember,
} from '@/types/benefits';

import type { ProgramFormState } from '../types';

import {
  formatDate,
  formatDateTime,
} from '../utils';

import { BenefitsAnalyticsDashboard } from './BenefitsAnalyticsDashboard';
import { ProgramForm } from './ProgramForm';

type AdminBenefitsViewProps = {
  programs: BenefitProgram[];
  activePrograms: BenefitProgram[];
  members: OrgBenefitMember[];
  enrollments: BenefitEnrollment[];
  analytics:
    | ConsumerOrgPrivacySafeAnalytics
    | null;

  programForm: ProgramFormState;
  editingProgramId: string;
  submittingProgram: boolean;

  onProgramFormChange: (
    next: ProgramFormState
  ) => void;

  onProgramSubmit: (
    event: FormEvent<HTMLFormElement>
  ) => Promise<void>;

  onCancelProgramEdit: () => void;

  onStartProgramEdit: (
    program: BenefitProgram
  ) => void;

  selectedMemberMembershipId: string;

  onSelectedMemberChange: (
    membershipId: string
  ) => void;

  selectedProgramId: string;

  onSelectedProgramChange: (
    programId: string
  ) => void;

  selectedMemberEnrollments:
    BenefitEnrollment[];

  selectedMemberHasSelectedProgram: boolean;

  submittingEnrollment: boolean;

  onAssignEnrollment: (
    event: FormEvent<HTMLFormElement>
  ) => Promise<void>;

  expandedEnrollmentId: string;

  ledgerByEnrollmentId: Record<
    string,
    BenefitUsageLedger[]
  >;

  selectingEnrollmentId: string;
  loadingLedgerEnrollmentId: string;
  deletingEnrollmentId: string;

  onSelectEnrollment: (
    enrollment: BenefitEnrollment
  ) => Promise<void>;

  onToggleLedger: (
    enrollment: BenefitEnrollment
  ) => Promise<void>;

  onUnassignEnrollment: (
    enrollment: BenefitEnrollment
  ) => Promise<void>;
};

function LedgerPreview({
  ledger,
}: {
  ledger: BenefitUsageLedger[];
}) {
  if (ledger.length === 0) {
    return (
      <p className="mt-3 text-sm text-[#7B6F63]">
        No quota events have been recorded for
        this enrollment yet.
      </p>
    );
  }

  return (
    <div className="mt-3 space-y-2">
      {ledger.slice(0, 5).map((entry) => (
        <div
          key={entry.id}
          className="rounded-xl border border-[#E5DDD2] bg-[#FFFDF9] px-3 py-2 text-sm text-[#6B5F53]"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-medium text-[#4A4036]">
              {entry.eventType}
            </span>

            <span>
              {formatDateTime(
                entry.createdAt
              )}
            </span>
          </div>

          <p className="mt-1">
            Quantity {entry.quantity} · Balance
            after {entry.balanceAfter}
            {entry.reason
              ? ` · ${entry.reason}`
              : ''}
          </p>
        </div>
      ))}
    </div>
  );
}

export function AdminBenefitsView({
  programs,
  activePrograms,
  members,
  enrollments,
  analytics,

  programForm,
  editingProgramId,
  submittingProgram,

  onProgramFormChange,
  onProgramSubmit,
  onCancelProgramEdit,
  onStartProgramEdit,

  selectedMemberMembershipId,
  onSelectedMemberChange,

  selectedProgramId,
  onSelectedProgramChange,

  selectedMemberEnrollments,
  selectedMemberHasSelectedProgram,

  submittingEnrollment,
  onAssignEnrollment,

  expandedEnrollmentId,
  ledgerByEnrollmentId,

  selectingEnrollmentId,
  loadingLedgerEnrollmentId,
  deletingEnrollmentId,

  onSelectEnrollment,
  onToggleLedger,
  onUnassignEnrollment,
}: AdminBenefitsViewProps) {
  return (
    <>
      <div className="grid gap-4 md:grid-cols-3">
        <SummaryCard
          title="Programs"
          value={String(programs.length)}
          helper="All benefit programs created for this company org."
        />

        <SummaryCard
          title="Active programs"
          value={String(
            activePrograms.length
          )}
          helper="Programs currently marked as active and assignable."
        />

        <SummaryCard
          title="Enrollment records"
          value={String(
            enrollments.length
          )}
          helper="Members can hold more than one benefit enrollment."
        />
      </div>

      {analytics ? (
        <BenefitsAnalyticsDashboard
          analytics={analytics}
        />
      ) : null}

      <section className="grid gap-6 lg:grid-cols-2">
        <ProgramForm
          title={
            editingProgramId
              ? 'Edit benefit program'
              : 'Create benefit program'
          }
          description={
            editingProgramId
              ? 'Update quota, priority, validity window, or active state without recreating the program.'
              : 'Define a quota template. Members can be eligible for overlapping programs.'
          }
          form={programForm}
          onChange={
            onProgramFormChange
          }
          onSubmit={onProgramSubmit}
          submitLabel={
            editingProgramId
              ? 'Save changes'
              : 'Create program'
          }
          submitting={submittingProgram}
          isEditing={Boolean(
            editingProgramId
          )}
          onCancelEdit={
            onCancelProgramEdit
          }
        />

        <form
          onSubmit={(event) =>
            void onAssignEnrollment(
              event
            )
          }
          className="space-y-4 rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-6 shadow-sm"
        >
          <div>
            <h2 className="text-lg font-semibold text-[#4A4036]">
              Assign member benefit
            </h2>

            <p className="mt-1 text-sm text-[#7B6F63]">
              Attach one or more active programs
              to the same member. The selected
              program is preferred for
              benefit-funded bookings.
            </p>
          </div>

          <div>
            <label className="text-sm text-[#6B5F53]">
              Member
            </label>

            <select
              value={
                selectedMemberMembershipId
              }
              onChange={(event) =>
                onSelectedMemberChange(
                  event.target.value
                )
              }
              className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] transition focus:border-[#D6C3AE] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]"
            >
              <option value="">
                Select member
              </option>

              {members.map((member) => (
                <option
                  key={
                    member.membershipId
                  }
                  value={
                    member.membershipId
                  }
                >
                  {member.fullName?.trim() ||
                    member.email}{' '}
                  · {member.email}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-sm text-[#6B5F53]">
              Program
            </label>

            <select
              value={selectedProgramId}
              onChange={(event) =>
                onSelectedProgramChange(
                  event.target.value
                )
              }
              className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] transition focus:border-[#D6C3AE] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]"
            >
              <option value="">
                Select program
              </option>

              {activePrograms.map(
                (program) => (
                  <option
                    key={program.id}
                    value={program.id}
                  >
                    {program.name} · priority{' '}
                    {program.priority} ·{' '}
                    {
                      program.sessionsAllowed
                    }{' '}
                    sessions
                  </option>
                )
              )}
            </select>
          </div>

          {selectedMemberEnrollments.length >
          0 ? (
            <div className="rounded-2xl border border-[#E5DDD2] bg-white p-4 text-sm text-[#6B5F53]">
              <p className="font-medium text-[#4A4036]">
                Current enrollments for this
                member
              </p>

              <div className="mt-3 space-y-2">
                {selectedMemberEnrollments.map(
                  (enrollment) => (
                    <div
                      key={enrollment.id}
                      className="rounded-xl border border-[#E5DDD2] bg-[#FFFDF9] px-3 py-2"
                    >
                      <p className="font-medium text-[#4A4036]">
                        {
                          enrollment.programName
                        }
                        {enrollment.selectedAt
                          ? ' · selected'
                          : ''}
                      </p>

                      <p className="mt-1">
                        Current window
                        remaining:{' '}
                        {enrollment.currentWindowSessionsRemaining ??
                          enrollment.sessionsRemaining}
                      </p>
                    </div>
                  )
                )}
              </div>
            </div>
          ) : (
            <p className="text-sm text-[#7B6F63]">
              This member does not have a
              benefit enrollment yet.
            </p>
          )}

          <button
            type="submit"
            disabled={
              submittingEnrollment ||
              members.length === 0 ||
              activePrograms.length === 0
            }
            className="rounded-xl border border-[#E5DDD2] bg-white px-4 py-2 text-sm font-semibold text-[#4A4036] transition hover:bg-[#F6F1E8] disabled:opacity-60"
          >
            {submittingEnrollment
              ? 'Saving...'
              : selectedMemberHasSelectedProgram
                ? 'Refresh enrollment'
                : 'Assign and select benefit'}
          </button>
        </form>
      </section>

      <section className="rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-[#4A4036]">
          Programs
        </h2>

        <p className="mt-1 text-sm text-[#7B6F63]">
          Higher priority programs are preferred
          after explicit member selection rules
          are applied.
        </p>

        <div className="mt-4 grid gap-4">
          {programs.length === 0 ? (
            <p className="text-sm text-[#7B6F63]">
              No benefit programs yet.
            </p>
          ) : (
            programs.map((program) => (
              <article
                key={program.id}
                className="rounded-2xl border border-[#E5DDD2] bg-white p-4"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-semibold text-[#4A4036]">
                        {program.name}
                      </h3>

                      <span className="rounded-full bg-[#F6F1E8] px-2.5 py-1 text-xs text-[#6B5F53]">
                        {program.isActive
                          ? 'Active'
                          : 'Inactive'}
                      </span>

                      <span className="rounded-full bg-[#F6F1E8] px-2.5 py-1 text-xs text-[#6B5F53]">
                        Priority{' '}
                        {program.priority}
                      </span>
                    </div>

                    {program.description ? (
                      <p className="mt-1 text-sm text-[#7B6F63]">
                        {
                          program.description
                        }
                      </p>
                    ) : null}
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      onStartProgramEdit(
                        program
                      )
                    }
                    className="rounded-xl border border-[#E5DDD2] bg-white px-3 py-1.5 text-sm text-[#4A4036] transition hover:bg-[#F6F1E8]"
                  >
                    Edit
                  </button>
                </div>

                <div className="mt-3 grid gap-3 text-sm text-[#6B5F53] sm:grid-cols-4">
                  <div>
                    <p className="font-medium text-[#4A4036]">
                      Quota
                    </p>

                    <p>
                      {program.sessionsAllowed}{' '}
                      sessions
                    </p>
                  </div>

                  <div>
                    <p className="font-medium text-[#4A4036]">
                      Period
                    </p>

                    <p>
                      {program.quotaPeriodUnit.toLowerCase()}
                    </p>
                  </div>

                  <div>
                    <p className="font-medium text-[#4A4036]">
                      Valid from
                    </p>

                    <p>
                      {formatDate(
                        program.validFrom
                      )}
                    </p>
                  </div>

                  <div>
                    <p className="font-medium text-[#4A4036]">
                      Valid until
                    </p>

                    <p>
                      {formatDate(
                        program.validUntil
                      )}
                    </p>
                  </div>
                </div>
              </article>
            ))
          )}
        </div>
      </section>

      <section className="rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-[#4A4036]">
          Enrollments
        </h2>

        <p className="mt-1 text-sm text-[#7B6F63]">
          Each member can hold multiple active
          or overlapping programs. Used sessions
          are summarized for fast reads, while
          the ledger stores quota history.
        </p>

        <div className="mt-4 grid gap-4">
          {enrollments.length === 0 ? (
            <p className="text-sm text-[#7B6F63]">
              No enrolled members yet.
            </p>
          ) : (
            enrollments.map(
              (enrollment) => {
                const isExpanded =
                  expandedEnrollmentId ===
                  enrollment.id;

                const ledger =
                  ledgerByEnrollmentId[
                    enrollment.id
                  ] ?? [];

                return (
                  <article
                    key={enrollment.id}
                    className="rounded-2xl border border-[#E5DDD2] bg-white p-4"
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-semibold text-[#4A4036]">
                            {enrollment.memberFullName?.trim() ||
                              enrollment.memberEmail}
                          </h3>

                          <span className="rounded-full bg-[#F6F1E8] px-2.5 py-1 text-xs text-[#6B5F53]">
                            {
                              enrollment.programName
                            }
                          </span>

                          {enrollment.selectedAt ? (
                            <span className="rounded-full bg-[#F3F8EF] px-2.5 py-1 text-xs text-[#4E6B46]">
                              Selected
                            </span>
                          ) : null}

                          {!enrollment.isCurrentlyActive ? (
                            <span className="rounded-full bg-[#FBECEC] px-2.5 py-1 text-xs text-[#9B4B4B]">
                              Not bookable
                            </span>
                          ) : null}
                        </div>

                        <p className="mt-1 text-sm text-[#7B6F63]">
                          {
                            enrollment.memberEmail
                          }
                        </p>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            void onSelectEnrollment(
                              enrollment
                            )
                          }
                          disabled={
                            Boolean(
                              enrollment.selectedAt
                            ) ||
                            selectingEnrollmentId ===
                              enrollment.id
                          }
                          className="rounded-xl border border-[#E5DDD2] bg-white px-3 py-1.5 text-sm text-[#4A4036] transition hover:bg-[#F6F1E8] disabled:opacity-60"
                        >
                          {selectingEnrollmentId ===
                          enrollment.id
                            ? 'Selecting...'
                            : enrollment.selectedAt
                              ? 'Selected'
                              : 'Set selected'}
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            void onToggleLedger(
                              enrollment
                            )
                          }
                          disabled={
                            loadingLedgerEnrollmentId ===
                            enrollment.id
                          }
                          className="rounded-xl border border-[#E5DDD2] bg-white px-3 py-1.5 text-sm text-[#4A4036] transition hover:bg-[#F6F1E8] disabled:opacity-60"
                        >
                          {loadingLedgerEnrollmentId ===
                          enrollment.id
                            ? 'Loading ledger...'
                            : isExpanded
                              ? 'Hide ledger'
                              : 'View ledger'}
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            void onUnassignEnrollment(
                              enrollment
                            )
                          }
                          disabled={
                            deletingEnrollmentId ===
                            enrollment.id
                          }
                          className="rounded-xl border border-[#E5DDD2] bg-white px-3 py-1.5 text-sm text-[#4A4036] transition hover:bg-[#F6F1E8] disabled:opacity-60"
                        >
                          {deletingEnrollmentId ===
                          enrollment.id
                            ? 'Removing...'
                            : 'Unassign'}
                        </button>
                      </div>
                    </div>

                    <div className="mt-3 grid gap-3 text-sm text-[#6B5F53] sm:grid-cols-4">
                      <div>
                        <p className="font-medium text-[#4A4036]">
                          Current window
                        </p>

                        <p>
                          {formatDate(
                            enrollment.currentWindowStartsAt
                          )}{' '}
                          to{' '}
                          {formatDate(
                            enrollment.currentWindowEndsAt
                          )}
                        </p>
                      </div>

                      <div>
                        <p className="font-medium text-[#4A4036]">
                          Window used
                        </p>

                        <p>
                          {enrollment.currentWindowSessionsUsed ??
                            0}{' '}
                          of{' '}
                          {enrollment.currentWindowSessionsAllowed ??
                            enrollment.sessionsAllowed}
                        </p>
                      </div>

                      <div>
                        <p className="font-medium text-[#4A4036]">
                          Window remaining
                        </p>

                        <p>
                          {enrollment.currentWindowSessionsRemaining ??
                            enrollment.sessionsRemaining}
                        </p>
                      </div>

                      <div>
                        <p className="font-medium text-[#4A4036]">
                          Validity
                        </p>

                        <p>
                          {formatDate(
                            enrollment.validFrom
                          )}{' '}
                          to{' '}
                          {formatDate(
                            enrollment.validUntil
                          )}
                        </p>
                      </div>
                    </div>

                    {isExpanded ? (
                      <LedgerPreview
                        ledger={ledger}
                      />
                    ) : null}
                  </article>
                );
              }
            )
          )}
        </div>
      </section>
    </>
  );
}