import type {
  BenefitEnrollment,
  BenefitProgram,
} from '@/types/benefits';

import type { ProgramFormState } from './types';

export const DEFAULT_PROGRAM_FORM: ProgramFormState = {
  name: '',
  description: '',
  sessionsAllowed: '6',
  priority: '0',
  validFrom: '',
  validUntil: '',
  isActive: true,
};

export function toDateInputValue(value: string) {
  return value.slice(0, 10);
}

export function startOfDayIso(date: string) {
  return `${date}T00:00:00.000Z`;
}

export function endOfDayIso(date: string) {
  return `${date}T23:59:59.999Z`;
}

export function formatDate(
  value: string | null | undefined
) {
  if (!value) {
    return 'Not available';
  }

  return new Date(value).toLocaleDateString();
}

export function formatDateTime(value: string) {
  return new Date(value).toLocaleString();
}

export function formatPercent(value: number) {
  return `${value.toFixed(1).replace('.0', '')}%`;
}

export function formatMonth(value: string) {
  const [year, month] = value.split('-').map(Number);

  return new Date(
    Date.UTC(year, month - 1, 1)
  ).toLocaleDateString(undefined, {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function formatCategoryLabel(value: string) {
  return value
    .split('_')
    .filter(Boolean)
    .map(
      (part) =>
        part.charAt(0).toUpperCase() +
        part.slice(1).toLowerCase()
    )
    .join(' ');
}

export function sortPrograms(
  programs: BenefitProgram[]
) {
  return [...programs].sort((a, b) => {
    if (a.isActive !== b.isActive) {
      return Number(b.isActive) - Number(a.isActive);
    }

    if (a.priority !== b.priority) {
      return b.priority - a.priority;
    }

    return a.validUntil.localeCompare(b.validUntil);
  });
}

export function sortEnrollments(
  enrollments: BenefitEnrollment[]
) {
  return [...enrollments].sort((a, b) => {
    const memberCompare = (
      a.memberFullName ?? a.memberEmail
    ).localeCompare(
      b.memberFullName ?? b.memberEmail
    );

    if (memberCompare !== 0) {
      return memberCompare;
    }

    if (
      a.isCurrentlyActive !==
      b.isCurrentlyActive
    ) {
      return (
        Number(b.isCurrentlyActive) -
        Number(a.isCurrentlyActive)
      );
    }

    if (a.selectedAt !== b.selectedAt) {
      return (b.selectedAt ?? '').localeCompare(
        a.selectedAt ?? ''
      );
    }

    if (
      a.programPriority !== b.programPriority
    ) {
      return (
        b.programPriority -
        a.programPriority
      );
    }

    return a.validUntil.localeCompare(
      b.validUntil
    );
  });
}

export function upsertEnrollment(
  current: BenefitEnrollment[],
  nextEnrollment: BenefitEnrollment
) {
  const existingIndex = current.findIndex(
    (item) => item.id === nextEnrollment.id
  );

  if (existingIndex === -1) {
    return sortEnrollments([
      ...current,
      nextEnrollment,
    ]);
  }

  const next = [...current];

  next[existingIndex] = nextEnrollment;

  return sortEnrollments(next);
}

export function removeEnrollment(
  current: BenefitEnrollment[],
  enrollmentId: string
) {
  return current.filter(
    (item) => item.id !== enrollmentId
  );
}

export function getProgramFormFromProgram(
  program: BenefitProgram
): ProgramFormState {
  return {
    name: program.name,
    description: program.description ?? '',
    sessionsAllowed: String(
      program.sessionsAllowed
    ),
    priority: String(program.priority),
    validFrom: toDateInputValue(
      program.validFrom
    ),
    validUntil: toDateInputValue(
      program.validUntil
    ),
    isActive: program.isActive,
  };
}

export function validateProgramForm(
  form: ProgramFormState
) {
  if (
    !form.name.trim() ||
    !form.validFrom ||
    !form.validUntil ||
    !form.sessionsAllowed.trim() ||
    !form.priority.trim()
  ) {
    return 'Fill in all required program fields.';
  }

  const parsedSessionsAllowed = Number(
    form.sessionsAllowed
  );

  const parsedPriority = Number(
    form.priority
  );

  if (
    !Number.isInteger(parsedSessionsAllowed) ||
    parsedSessionsAllowed <= 0
  ) {
    return 'Sessions allowed must be a positive whole number.';
  }

  if (
    !Number.isInteger(parsedPriority) ||
    parsedPriority < 0
  ) {
    return 'Priority must be zero or a positive whole number.';
  }

  if (
    new Date(
      endOfDayIso(form.validUntil)
    ).getTime() <=
    new Date(
      startOfDayIso(form.validFrom)
    ).getTime()
  ) {
    return 'Valid until must be after valid from.';
  }

  return null;
}