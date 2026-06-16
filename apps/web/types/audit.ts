export type AuditAction =
  | 'invite.created'
  | 'invite.accepted'
  | 'invite.resent'
  | 'invite.revoked'
  | 'invite.email_sent'
  | 'invite.email_failed'
  | 'therapist.created'
  | 'therapist.updated'
  | 'availability.created'
  | 'availability.updated'
  | 'availability.deleted'
  | 'availability_rule.created'
  | 'availability_rule.updated'
  | 'availability_rule.deleted'
  | 'availability_rule_exception.upserted'
  | 'appointment.created'
  | 'appointment.confirmed'
  | 'appointment.declined'
  | 'appointment.cancelled'
  | 'appointment.completed'
  | 'appointment_note.created'
  | 'appointment_outcome.created'
  | 'appointment_reschedule.requested'
  | 'appointment_reschedule.accepted'
  | 'appointment_reschedule.declined'
  | 'appointment_reschedule.cancelled'
  | 'benefit_program.created'
  | 'benefit_program.updated'
  | 'benefit_enrollment.assigned'
  | 'benefit_enrollment.selected'
  | 'benefit_enrollment.unassigned'
  | 'benefit_usage.consume'
  | 'benefit_usage.release'
  | 'benefit_usage.adjust'
  | 'benefit_usage.reset';

export type AuditTargetType =
  | 'OrgInvite'
  | 'Therapist'
  | 'AvailabilitySlot'
  | 'AvailabilityRule'
  | 'AvailabilityRuleException'
  | 'Appointment'
  | 'AppointmentNote'
  | 'AppointmentOutcome'
  | 'AppointmentRescheduleRequest'
  | 'BenefitProgram'
  | 'EmployeeBenefitEnrollment'
  | 'BenefitUsageLedger';

export type AuditLogEntry = {
  id: string;
  orgId: string;
  actorUserId: string | null;
  actorMembershipId: string | null;
  action: AuditAction;
  targetType: AuditTargetType;
  targetId: string;
  metadata: Record<string, unknown>;
  createdAt: string;
};

export type AuditLogsResponse = {
  ok: true;
  logs: AuditLogEntry[];
};

export type RouteMetricSnapshot = {
  method: string;
  route: string;
  count: number;
  errorCount: number;
  totalDurationMs: number;
  averageDurationMs: number;
  maxDurationMs: number;
  lastStatusCode: number;
  lastDurationMs: number;
  lastSeenAt: string;
};

export type ServiceSummary = {
  service: string;
  status: string;
  startedAt: string;
  uptimeSec: number;
  memory: {
    rss: number;
    heapTotal: number;
    heapUsed: number;
    external: number;
    arrayBuffers: number;
  };
  requests: {
    total: number;
    errors: number;
    routes: RouteMetricSnapshot[];
  };
};

export type ServiceSummaryResponse = {
  ok: true;
  summary: ServiceSummary;
};