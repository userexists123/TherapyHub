import { formatLocalDateTime } from '@/lib/date-time';
import type {
  AppointmentNoteVisibility,
  AppointmentOutcomeVisibility,
} from '@/types/appointment';

import type { DashboardAppointmentRole, DocumentationState } from '../types';
import { getDocumentationVisibilityLabel } from '../utils';

export function DocumentationPanel({
  role,
  documentation,
  onToggle,
  onChange,
  onCreateNote,
  onCreateOutcome,
}: {
  role: DashboardAppointmentRole;
  documentation: DocumentationState;
  onToggle: () => void;
  onChange: (patch: Partial<DocumentationState>) => void;
  onCreateNote: () => Promise<void>;
  onCreateOutcome: () => Promise<void>;
}) {
  const canCreateDocumentation = role === 'Therapist';
  const canSeeNotes = role === 'Therapist' || role === 'ProviderAdmin';

  return (
    <div className="mt-5 rounded-2xl border border-[#E5DDD2] bg-[#FFFCF7] p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h4 className="text-sm font-semibold text-[#4A4036]">
            Notes and outcomes
          </h4>
          <p className="mt-1 text-xs text-[#7B6F63]">
            Private notes stay on the provider side. Member-safe summaries are shown
            only when explicitly marked as member-safe.
          </p>
        </div>

        <button
          type="button"
          onClick={onToggle}
          className="rounded-xl border border-[#E5DDD2] bg-white px-4 py-2 text-sm text-[#4A4036] transition hover:bg-[#F6F1E8]"
        >
          {documentation.expanded ? 'Hide documentation' : 'View documentation'}
        </button>
      </div>

      {documentation.expanded ? (
        <div className="mt-4 space-y-5">
          {documentation.error ? (
            <section className="rounded-xl border border-[#E8CFCF] bg-[#FBECEC] px-4 py-3 text-sm text-[#9B4B4B]">
              {documentation.error}
            </section>
          ) : null}

          {documentation.loading ? (
            <p className="text-sm text-[#7B6F63]">Loading documentation...</p>
          ) : (
            <>
              {canSeeNotes ? (
                <section className="space-y-3">
                  <h5 className="text-sm font-semibold text-[#4A4036]">
                    Provider notes
                  </h5>

                  {documentation.notes.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-[#D9CFC2] bg-white p-4 text-sm text-[#7B6F63]">
                      No provider notes have been added yet.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {documentation.notes.map((note) => (
                        <article
                          key={note.id}
                          className="rounded-xl border border-[#E5DDD2] bg-white p-4"
                        >
                          <div className="mb-2 flex flex-wrap items-center gap-2">
                            <span className="rounded-full bg-[#F6F1E8] px-3 py-1 text-xs text-[#6B5F53]">
                              {getDocumentationVisibilityLabel(note.visibility)}
                            </span>
                            <span className="text-xs text-[#8A7C70]">
                              {formatLocalDateTime(note.createdAt)}
                            </span>
                          </div>
                          <p className="whitespace-pre-wrap text-sm text-[#4A4036]">
                            {note.content}
                          </p>
                        </article>
                      ))}
                    </div>
                  )}
                </section>
              ) : null}

              <section className="space-y-3">
                <h5 className="text-sm font-semibold text-[#4A4036]">
                  Outcomes
                </h5>

                {documentation.outcomes.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-[#D9CFC2] bg-white p-4 text-sm text-[#7B6F63]">
                    No outcomes have been added yet.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {documentation.outcomes.map((outcome) => (
                      <article
                        key={outcome.id}
                        className="rounded-xl border border-[#E5DDD2] bg-white p-4"
                      >
                        <div className="mb-2 flex flex-wrap items-center gap-2">
                          <span className="rounded-full bg-[#EEF5FB] px-3 py-1 text-xs text-[#315E7C]">
                            {getDocumentationVisibilityLabel(outcome.visibility)}
                          </span>
                          <span className="text-xs text-[#8A7C70]">
                            {formatLocalDateTime(outcome.createdAt)}
                          </span>
                        </div>
                        <p className="whitespace-pre-wrap text-sm text-[#4A4036]">
                          {outcome.summary}
                        </p>
                        {outcome.recommendation ? (
                          <p className="mt-3 whitespace-pre-wrap border-t border-[#E5DDD2] pt-3 text-sm text-[#6B5F53]">
                            {outcome.recommendation}
                          </p>
                        ) : null}
                      </article>
                    ))}
                  </div>
                )}
              </section>

              {canCreateDocumentation ? (
                <div className="grid gap-4 lg:grid-cols-2">
                  <section className="rounded-xl border border-[#E5DDD2] bg-white p-4">
                    <h5 className="text-sm font-semibold text-[#4A4036]">
                      Add provider note
                    </h5>

                    <label className="mt-3 block text-sm text-[#4A4036]">
                      Visibility
                      <select
                        value={documentation.noteVisibility}
                        onChange={(event) =>
                          onChange({
                            noteVisibility: event.target
                              .value as AppointmentNoteVisibility,
                          })
                        }
                        className="mt-1 w-full rounded-xl border border-[#D8CFC4] bg-white px-3 py-2 text-sm outline-none focus:border-[#4A4036]"
                      >
                        <option value="PRIVATE_PROVIDER">Private provider</option>
                        <option value="PROVIDER_ORG">Provider org visible</option>
                      </select>
                    </label>

                    <label className="mt-3 block text-sm text-[#4A4036]">
                      Note
                      <textarea
                        value={documentation.noteContent}
                        onChange={(event) =>
                          onChange({ noteContent: event.target.value })
                        }
                        rows={5}
                        className="mt-1 w-full rounded-xl border border-[#D8CFC4] bg-white px-3 py-2 text-sm outline-none focus:border-[#4A4036]"
                        placeholder="Add session note, observation, or internal context."
                      />
                    </label>

                    <button
                      type="button"
                      onClick={() => void onCreateNote()}
                      disabled={documentation.saving}
                      className="mt-3 rounded-xl bg-[#4A4036] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#3E352D] disabled:cursor-not-allowed disabled:opacity-70"
                    >
                      {documentation.saving ? 'Saving...' : 'Save note'}
                    </button>
                  </section>

                  <section className="rounded-xl border border-[#E5DDD2] bg-white p-4">
                    <h5 className="text-sm font-semibold text-[#4A4036]">
                      Add outcome
                    </h5>

                    <label className="mt-3 block text-sm text-[#4A4036]">
                      Visibility
                      <select
                        value={documentation.outcomeVisibility}
                        onChange={(event) =>
                          onChange({
                            outcomeVisibility: event.target
                              .value as AppointmentOutcomeVisibility,
                          })
                        }
                        className="mt-1 w-full rounded-xl border border-[#D8CFC4] bg-white px-3 py-2 text-sm outline-none focus:border-[#4A4036]"
                      >
                        <option value="PRIVATE_PROVIDER">Private provider</option>
                        <option value="PROVIDER_ORG">Provider org visible</option>
                        <option value="MEMBER_SUMMARY">Member-safe summary</option>
                      </select>
                    </label>

                    <label className="mt-3 block text-sm text-[#4A4036]">
                      Summary
                      <textarea
                        value={documentation.outcomeSummary}
                        onChange={(event) =>
                          onChange({ outcomeSummary: event.target.value })
                        }
                        rows={4}
                        className="mt-1 w-full rounded-xl border border-[#D8CFC4] bg-white px-3 py-2 text-sm outline-none focus:border-[#4A4036]"
                        placeholder="Summarize the completed appointment."
                      />
                    </label>

                    <label className="mt-3 block text-sm text-[#4A4036]">
                      Recommendation, optional
                      <textarea
                        value={documentation.outcomeRecommendation}
                        onChange={(event) =>
                          onChange({
                            outcomeRecommendation: event.target.value,
                          })
                        }
                        rows={3}
                        className="mt-1 w-full rounded-xl border border-[#D8CFC4] bg-white px-3 py-2 text-sm outline-none focus:border-[#4A4036]"
                        placeholder="Add safe follow-up guidance where appropriate."
                      />
                    </label>

                    <button
                      type="button"
                      onClick={() => void onCreateOutcome()}
                      disabled={documentation.saving}
                      className="mt-3 rounded-xl bg-[#4A4036] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#3E352D] disabled:cursor-not-allowed disabled:opacity-70"
                    >
                      {documentation.saving ? 'Saving...' : 'Save outcome'}
                    </button>
                  </section>
                </div>
              ) : null}
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}
