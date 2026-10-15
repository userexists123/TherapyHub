import type { Appointment } from '@/types/appointment';

import {
  DEFAULT_DOCUMENTATION_STATE,
  type DashboardAppointmentRole,
  type DocumentationState,
} from '../types';
import { AppointmentItem } from './AppointmentItem';

export function AppointmentSection({
  title,
  description,
  emptyTitle,
  emptyDescription,
  appointments,
  role,
  actionId,
  documentationByAppointmentId,
  onCancel,
  onTherapistAction,
  onComplete,
  onPaymentSubmitted,
  onPaymentDismissed,
  onPaymentError,
  onToggleDocumentation,
  onDocumentationChange,
  onCreateNote,
  onCreateOutcome,
}: {
  title: string;
  description: string;
  emptyTitle: string;
  emptyDescription: string;
  appointments: Appointment[];
  role: DashboardAppointmentRole;
  actionId: string;
  documentationByAppointmentId: Record<string, DocumentationState>;
  onCancel: (appointmentId: string) => Promise<void>;
  onTherapistAction: (
    appointmentId: string,
    action: 'confirm' | 'decline'
  ) => Promise<void>;
  onComplete: (appointmentId: string) => Promise<void>;
  onPaymentSubmitted: (appointmentId: string) => Promise<void>;
  onPaymentDismissed: (appointmentId: string) => Promise<void>;
  onPaymentError: (appointmentId: string, message: string) => void;
  onToggleDocumentation: (appointmentId: string) => Promise<void>;
  onDocumentationChange: (
    appointmentId: string,
    patch: Partial<DocumentationState>
  ) => void;
  onCreateNote: (appointmentId: string) => Promise<void>;
  onCreateOutcome: (appointmentId: string) => Promise<void>;
}) {
  return (
    <section className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-[#4A4036]">{title}</h2>
        <p className="mt-1 text-sm text-[#7B6F63]">{description}</p>
      </div>

      {appointments.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#D9CFC2] bg-[#FFFDF9] p-6 shadow-sm">
          <h3 className="text-base font-medium text-[#4A4036]">{emptyTitle}</h3>
          <p className="mt-2 text-sm text-[#7B6F63]">{emptyDescription}</p>
        </div>
      ) : (
        <div className="grid gap-4">
          {appointments.map((appointment) => (
            <AppointmentItem
              key={appointment.id}
              appointment={appointment}
              role={role}
              actionId={actionId}
              documentation={
                documentationByAppointmentId[appointment.id] ??
                DEFAULT_DOCUMENTATION_STATE
              }
              onCancel={onCancel}
              onTherapistAction={onTherapistAction}
              onComplete={onComplete}
              onPaymentSubmitted={onPaymentSubmitted}
              onPaymentDismissed={onPaymentDismissed}
              onPaymentError={onPaymentError}
              onToggleDocumentation={onToggleDocumentation}
              onDocumentationChange={onDocumentationChange}
              onCreateNote={onCreateNote}
              onCreateOutcome={onCreateOutcome}
            />
          ))}
        </div>
      )}
    </section>
  );
}
