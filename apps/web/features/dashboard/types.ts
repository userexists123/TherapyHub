import type {
  AppointmentNote,
  AppointmentNoteVisibility,
  AppointmentOutcome,
  AppointmentOutcomeVisibility,
} from '@/types/appointment';

export type DashboardAppointmentRole =
  | 'Member'
  | 'Therapist'
  | 'ProviderAdmin';

export type DocumentationState = {
  expanded: boolean;
  loading: boolean;
  loaded: boolean;
  saving: boolean;
  error: string;
  notes: AppointmentNote[];
  outcomes: AppointmentOutcome[];
  noteContent: string;
  noteVisibility: AppointmentNoteVisibility;
  outcomeSummary: string;
  outcomeRecommendation: string;
  outcomeVisibility: AppointmentOutcomeVisibility;
};

export const DEFAULT_DOCUMENTATION_STATE: DocumentationState = {
  expanded: false,
  loading: false,
  loaded: false,
  saving: false,
  error: '',
  notes: [],
  outcomes: [],
  noteContent: '',
  noteVisibility: 'PRIVATE_PROVIDER',
  outcomeSummary: '',
  outcomeRecommendation: '',
  outcomeVisibility: 'PROVIDER_ORG',
};
