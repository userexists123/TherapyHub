import type { Knex } from 'knex';
import {
  getAvailabilitySlotByIdGlobalForUpdate,
  type AvailabilitySlot,
} from '../models/availabilitySlot.model';
import { materializeGeneratedAvailabilitySlot } from './availabilityRule.service';

export const APPOINTMENT_ACTIVE_SLOT_UNIQUE_INDEX =
  'appointment_one_active_booking_per_slot_idx';
export const BOOKING_SLOT_LOCK_TTL_MS = 10000;
export const BOOKING_SLOT_LOCK_WAIT_MS = 2500;

export function isUniqueViolationForActiveSlot(err: unknown): boolean {
  if (!err || typeof err !== 'object') {
    return false;
  }

  const error = err as {
    code?: string;
    constraint?: string;
    message?: string;
  };

  return (
    error.code === '23505' &&
    (error.constraint === APPOINTMENT_ACTIVE_SLOT_UNIQUE_INDEX ||
      error.message?.includes(APPOINTMENT_ACTIVE_SLOT_UNIQUE_INDEX) === true)
  );
}

export async function resolveBookableAvailabilitySlotForUpdate(
  availabilitySlotId: string,
  trx: Knex.Transaction
): Promise<AvailabilitySlot> {
  const existingSlot = await getAvailabilitySlotByIdGlobalForUpdate(
    availabilitySlotId,
    trx
  );

  if (existingSlot) {
    return existingSlot;
  }

  const materializedSlot = await materializeGeneratedAvailabilitySlot(
    availabilitySlotId,
    trx
  );

  if (!materializedSlot) {
    throw new Error('APPOINTMENT_SLOT_NOT_FOUND');
  }

  return materializedSlot;
}
