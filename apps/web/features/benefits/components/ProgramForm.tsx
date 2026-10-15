import type { FormEvent } from 'react';

import type { ProgramFormState } from '../types';

type ProgramFormProps = {
  title: string;
  description: string;
  form: ProgramFormState;
  onChange: (
    next: ProgramFormState
  ) => void;
  onSubmit: (
    event: FormEvent<HTMLFormElement>
  ) => Promise<void>;
  submitLabel: string;
  submitting: boolean;
  isEditing: boolean;
  onCancelEdit: () => void;
};

export function ProgramForm({
  title,
  description,
  form,
  onChange,
  onSubmit,
  submitLabel,
  submitting,
  isEditing,
  onCancelEdit,
}: ProgramFormProps) {
  return (
    <form
      onSubmit={(event) =>
        void onSubmit(event)
      }
      className="space-y-4 rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-6 shadow-sm"
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-[#4A4036]">
            {title}
          </h2>

          <p className="mt-1 text-sm text-[#7B6F63]">
            {description}
          </p>
        </div>

        {isEditing ? (
          <button
            type="button"
            onClick={onCancelEdit}
            className="rounded-xl border border-[#E5DDD2] bg-white px-3 py-1.5 text-sm text-[#4A4036] transition hover:bg-[#F6F1E8]"
          >
            Cancel
          </button>
        ) : null}
      </div>

      <div>
        <label className="text-sm text-[#6B5F53]">
          Program name
        </label>

        <input
          type="text"
          value={form.name}
          onChange={(event) =>
            onChange({
              ...form,
              name: event.target.value,
            })
          }
          className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] transition focus:border-[#D6C3AE] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]"
          placeholder="Employee Wellness 2026"
        />
      </div>

      <div>
        <label className="text-sm text-[#6B5F53]">
          Description
        </label>

        <textarea
          value={form.description}
          onChange={(event) =>
            onChange({
              ...form,
              description: event.target.value,
            })
          }
          rows={3}
          className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] transition focus:border-[#D6C3AE] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]"
          placeholder="Optional internal note or plan description"
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-4">
        <div>
          <label className="text-sm text-[#6B5F53]">
            Sessions allowed
          </label>

          <input
            type="number"
            min={1}
            step={1}
            value={form.sessionsAllowed}
            onChange={(event) =>
              onChange({
                ...form,
                sessionsAllowed:
                  event.target.value,
              })
            }
            className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] transition focus:border-[#D6C3AE] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]"
          />
        </div>

        <div>
          <label className="text-sm text-[#6B5F53]">
            Priority
          </label>

          <input
            type="number"
            min={0}
            step={1}
            value={form.priority}
            onChange={(event) =>
              onChange({
                ...form,
                priority:
                  event.target.value,
              })
            }
            className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] transition focus:border-[#D6C3AE] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]"
          />
        </div>

        <div>
          <label className="text-sm text-[#6B5F53]">
            Valid from
          </label>

          <input
            type="date"
            value={form.validFrom}
            onChange={(event) =>
              onChange({
                ...form,
                validFrom:
                  event.target.value,
              })
            }
            className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] transition focus:border-[#D6C3AE] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]"
          />
        </div>

        <div>
          <label className="text-sm text-[#6B5F53]">
            Valid until
          </label>

          <input
            type="date"
            value={form.validUntil}
            onChange={(event) =>
              onChange({
                ...form,
                validUntil:
                  event.target.value,
              })
            }
            className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] transition focus:border-[#D6C3AE] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]"
          />
        </div>
      </div>

      <p className="rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-sm text-[#7B6F63]">
        Higher priority programs are selected
        first for benefit-funded bookings unless
        the member has explicitly selected
        another eligible program.
      </p>

      <label className="flex items-center gap-3 rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-sm text-[#4A4036]">
        <input
          type="checkbox"
          checked={form.isActive}
          onChange={(event) =>
            onChange({
              ...form,
              isActive:
                event.target.checked,
            })
          }
          className="h-4 w-4 rounded border-[#D0C3B5]"
        />

        Program is active and available for
        assignments
      </label>

      <div className="flex flex-wrap gap-3">
        <button
          type="submit"
          disabled={submitting}
          className="rounded-xl bg-[#8B6B55] px-4 py-2 text-sm font-semibold text-[#FFF8F1] transition hover:bg-[#7B5E4B] disabled:opacity-60"
        >
          {submitting
            ? 'Saving...'
            : submitLabel}
        </button>

        {isEditing ? (
          <button
            type="button"
            onClick={onCancelEdit}
            className="rounded-xl border border-[#E5DDD2] bg-white px-4 py-2 text-sm font-semibold text-[#4A4036] transition hover:bg-[#F6F1E8]"
          >
            Keep existing values
          </button>
        ) : null}
      </div>
    </form>
  );
}