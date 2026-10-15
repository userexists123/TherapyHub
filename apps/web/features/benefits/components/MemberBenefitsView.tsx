import { SummaryCard } from '@/components/ui/SummaryCard';

import type {
  BenefitFundingChoice,
  CurrentMemberBenefitSummary,
} from '@/types/benefits';

import { formatDate } from '../utils';

function FundingChoiceCard({
  choice,
}: {
  choice: BenefitFundingChoice;
}) {
  return (
    <article
      className={`rounded-2xl border p-4 ${
        choice.available
          ? 'border-[#D8E4D1] bg-[#F3F8EF]'
          : 'border-[#E8CFCF] bg-[#FBECEC]'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-semibold text-[#4A4036]">
          {choice.label}
        </h3>

        <span className="rounded-full bg-white px-2.5 py-1 text-xs text-[#6B5F53]">
          {choice.available
            ? 'Available'
            : 'Unavailable'}
        </span>
      </div>

      {choice.type ===
      'ORG_BENEFIT' ? (
        <div className="mt-3 space-y-1 text-sm text-[#6B5F53]">
          <p>
            Program:{' '}
            {choice.programName ??
              'No selected benefit'}
          </p>

          <p>
            Remaining:{' '}
            {choice.sessionsRemaining === null
              ? 'Not available'
              : choice.sessionsRemaining}
          </p>

          <p>
            Current window:{' '}
            {formatDate(
              choice.windowStartsAt
            )}{' '}
            to{' '}
            {formatDate(
              choice.windowEndsAt
            )}
          </p>
        </div>
      ) : (
        <p className="mt-3 text-sm text-[#6B5F53]">
          Personal booking remains available
          even when company benefit quota is
          missing or exhausted.
        </p>
      )}

      {choice.reason ? (
        <p className="mt-3 text-sm text-[#9B4B4B]">
          {choice.reason}
        </p>
      ) : null}
    </article>
  );
}

export function MemberBenefitsView({
  memberSummary,
}: {
  memberSummary:
    | CurrentMemberBenefitSummary
    | null;
}) {
  const activeEnrollment =
    memberSummary?.selectedEnrollment ??
    null;

  const remainingSessions =
    memberSummary?.sessionsRemaining ?? 0;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-3">
        <SummaryCard
          title="Remaining sessions"
          value={String(
            remainingSessions
          )}
          helper="Sessions still available under your selected benefit window."
        />

        <SummaryCard
          title="Current status"
          value={
            memberSummary?.isCurrentlyActive
              ? 'Active'
              : 'Inactive'
          }
          helper="Whether your selected benefit is currently usable."
        />

        <SummaryCard
          title="Selected program"
          value={
            activeEnrollment?.programName ||
            'None'
          }
          helper="The program used first for benefit-funded booking."
        />
      </div>

      <section className="rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-[#4A4036]">
          Booking funding choices
        </h2>

        <p className="mt-1 text-sm text-[#7B6F63]">
          You can use an available organization
          benefit or book personally. Personal
          booking stays available even when
          benefit quota is exhausted.
        </p>

        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {(
            memberSummary?.fundingChoices ??
            []
          ).map((choice) => (
            <FundingChoiceCard
              key={`${choice.type}-${choice.enrollmentId ?? 'personal'}`}
              choice={choice}
            />
          ))}

          {!memberSummary ||
          memberSummary.fundingChoices
            .length === 0 ? (
            <p className="text-sm text-[#7B6F63]">
              Funding choices are not available
              yet.
            </p>
          ) : null}
        </div>
      </section>

      <section className="rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-[#4A4036]">
          Current benefit windows
        </h2>

        <p className="mt-1 text-sm text-[#7B6F63]">
          These are your currently active quota
          windows across assigned programs.
        </p>

        {!memberSummary ||
        memberSummary.currentWindows
          .length === 0 ? (
          <p className="mt-4 text-sm text-[#7B6F63]">
            You do not have a current quota
            window right now.
          </p>
        ) : (
          <div className="mt-4 grid gap-4">
            {memberSummary.currentWindows.map(
              (enrollment) => (
                <article
                  key={enrollment.id}
                  className="rounded-2xl border border-[#E5DDD2] bg-white p-4 text-sm text-[#6B5F53]"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-semibold text-[#4A4036]">
                      {
                        enrollment.programName
                      }
                    </h3>

                    {enrollment.selectedAt ? (
                      <span className="rounded-full bg-[#F3F8EF] px-2.5 py-1 text-xs text-[#4E6B46]">
                        Selected for booking
                      </span>
                    ) : null}

                    <span className="rounded-full bg-[#F6F1E8] px-2.5 py-1 text-xs text-[#6B5F53]">
                      Priority{' '}
                      {
                        enrollment.programPriority
                      }
                    </span>
                  </div>

                  <div className="mt-3 grid gap-3 sm:grid-cols-4">
                    <p>
                      <span className="font-medium text-[#4A4036]">
                        Window:
                      </span>{' '}
                      {formatDate(
                        enrollment.currentWindowStartsAt
                      )}{' '}
                      to{' '}
                      {formatDate(
                        enrollment.currentWindowEndsAt
                      )}
                    </p>

                    <p>
                      <span className="font-medium text-[#4A4036]">
                        Used:
                      </span>{' '}
                      {enrollment.currentWindowSessionsUsed ??
                        0}{' '}
                      of{' '}
                      {enrollment.currentWindowSessionsAllowed ??
                        enrollment.sessionsAllowed}
                    </p>

                    <p>
                      <span className="font-medium text-[#4A4036]">
                        Remaining:
                      </span>{' '}
                      {enrollment.currentWindowSessionsRemaining ??
                        enrollment.sessionsRemaining}
                    </p>

                    <p>
                      <span className="font-medium text-[#4A4036]">
                        Status:
                      </span>{' '}
                      {enrollment.isCurrentlyActive
                        ? 'Active'
                        : 'Inactive'}
                    </p>
                  </div>
                </article>
              )
            )}
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-[#4A4036]">
          My benefit programs
        </h2>

        {!memberSummary ||
        memberSummary.enrollments.length ===
          0 ? (
          <p className="mt-4 text-sm text-[#7B6F63]">
            You do not have an assigned benefit
            program yet.
          </p>
        ) : (
          <div className="mt-4 space-y-4">
            {memberSummary.enrollments.map(
              (enrollment) => (
                <article
                  key={enrollment.id}
                  className="rounded-2xl border border-[#E5DDD2] bg-white p-4 text-sm text-[#6B5F53]"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-semibold text-[#4A4036]">
                      {
                        enrollment.programName
                      }
                    </h3>

                    {enrollment.selectedAt ? (
                      <span className="rounded-full bg-[#F3F8EF] px-2.5 py-1 text-xs text-[#4E6B46]">
                        Selected for booking
                      </span>
                    ) : null}

                    <span className="rounded-full bg-[#F6F1E8] px-2.5 py-1 text-xs text-[#6B5F53]">
                      Priority{' '}
                      {
                        enrollment.programPriority
                      }
                    </span>
                  </div>

                  <div className="mt-3 grid gap-3 sm:grid-cols-3">
                    <p>
                      <span className="font-medium text-[#4A4036]">
                        Lifetime used:
                      </span>{' '}
                      {enrollment.sessionsUsed}{' '}
                      of{' '}
                      {
                        enrollment.sessionsAllowed
                      }
                    </p>

                    <p>
                      <span className="font-medium text-[#4A4036]">
                        Current window remaining:
                      </span>{' '}
                      {enrollment.currentWindowSessionsRemaining ??
                        enrollment.sessionsRemaining}
                    </p>

                    <p>
                      <span className="font-medium text-[#4A4036]">
                        Status:
                      </span>{' '}
                      {enrollment.isCurrentlyActive
                        ? 'Active'
                        : 'Inactive'}
                    </p>
                  </div>

                  <p className="mt-3">
                    <span className="font-medium text-[#4A4036]">
                      Program validity:
                    </span>{' '}
                    {formatDate(
                      enrollment.validFrom
                    )}{' '}
                    to{' '}
                    {formatDate(
                      enrollment.validUntil
                    )}
                  </p>

                  {enrollment.programDescription ? (
                    <p className="mt-3">
                      <span className="font-medium text-[#4A4036]">
                        Notes:
                      </span>{' '}
                      {
                        enrollment.programDescription
                      }
                    </p>
                  ) : null}
                </article>
              )
            )}
          </div>
        )}
      </section>
    </div>
  );
}