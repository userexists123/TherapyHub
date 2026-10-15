import type { BookingFundingType } from '@/types/appointment';
import type { AvailabilitySlot } from '@/types/availability';
import type { DiscoverableTherapist } from '@/types/therapist-discovery';
import {
  addDaysToLocalDateInput,
  formatLocalDateLabel,
  formatLocalTime,
} from '@/lib/date-time';
import {
  formatProviderType,
  formatSessionMode,
  getCalendarWeekForDate,
  groupSlotsByLocalDate,
} from '../utils';

type TherapistCardProps = {
  therapist: DiscoverableTherapist;
  bookingCalendarDate: string;
  todayDate: string;
  bookingSlotId: string | null;
  selectedFundingTypeBySlotId: Record<string, BookingFundingType>;
  onCalendarDateChange: (therapistId: string, date: string) => void;
  onMoveCalendar: (therapistId: string, direction: 'previous' | 'next') => void;
  onFundingTypeChange: (slotId: string, fundingType: BookingFundingType) => void;
  onRequestBooking: (slot: AvailabilitySlot, fundingType: BookingFundingType) => void;
};

export function TherapistCard({
  therapist,
  bookingCalendarDate,
  todayDate,
  bookingSlotId,
  selectedFundingTypeBySlotId,
  onCalendarDateChange,
  onMoveCalendar,
  onFundingTypeChange,
  onRequestBooking,
}: TherapistCardProps) {
  const calendarWeek = getCalendarWeekForDate(bookingCalendarDate);
  const slotsByDate = groupSlotsByLocalDate(therapist.matchingAvailabilitySlots);
  const totalSlotsInCalendarWeek = calendarWeek.days.reduce(
    (count, day) => count + (slotsByDate[day]?.length ?? 0),
    0,
  );

  return (
    <article className="rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-6 shadow-sm">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xl font-semibold text-[#4A4036]">{therapist.fullName}</h2>
            <span className="rounded-full bg-[#F7EFE7] px-3 py-1 text-xs font-medium text-[#7B6F63]">
              {formatSessionMode(therapist.sessionMode)}
            </span>
            <span className="rounded-full bg-[#F7EFE7] px-3 py-1 text-xs font-medium text-[#7B6F63]">
              {formatProviderType(therapist)}
            </span>
          </div>

          <p className="mt-1 text-sm font-medium text-[#6B5F53]">
            {therapist.organizationName}
          </p>

          {(therapist.city || therapist.location) && (
            <p className="mt-1 text-sm text-[#7B6F63]">
              {[therapist.location, therapist.city].filter(Boolean).join(', ')}
            </p>
          )}

          {therapist.bio && (
            <p className="mt-3 max-w-3xl text-sm leading-6 text-[#6B5F53]">{therapist.bio}</p>
          )}
        </div>

        {therapist.earliestAvailabilityAt && (
          <div className="rounded-xl border border-[#E5DDD2] bg-white px-4 py-3 text-sm text-[#6B5F53]">
            <p className="text-xs uppercase tracking-wide text-[#8A7C70]">Earliest availability</p>
            <p className="mt-1 font-medium text-[#4A4036]">
              {formatLocalDateLabel(therapist.earliestAvailabilityAt)} ·{' '}
              {formatLocalTime(therapist.earliestAvailabilityAt)}
            </p>
          </div>
        )}
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {therapist.specialties.map((specialty) => (
          <span
            key={specialty}
            className="rounded-full bg-[#F3ECE4] px-3 py-1 text-xs text-[#6B5F53]"
          >
            {specialty}
          </span>
        ))}
        {therapist.languages.map((language) => (
          <span
            key={language}
            className="rounded-full bg-[#EEF3EA] px-3 py-1 text-xs text-[#5F6B53]"
          >
            {language}
          </span>
        ))}
      </div>

      <div className="mt-5 border-t border-[#E5DDD2] pt-5">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
          <div>
            <h3 className="text-sm font-semibold text-[#4A4036]">Booking calendar</h3>
            <p className="mt-1 text-sm text-[#7B6F63]">
              Choose an available time, then pick whether this request should use a benefit or
              personal/self-pay funding.
            </p>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div>
              <label
                className="text-sm text-[#6B5F53]"
                htmlFor={`booking-calendar-date-${therapist.id}`}
              >
                Calendar date
              </label>
              <input
                id={`booking-calendar-date-${therapist.id}`}
                type="date"
                value={bookingCalendarDate}
                onChange={(event) => onCalendarDateChange(therapist.id, event.target.value)}
                className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-sm text-[#4A4036] transition focus:border-[#D6C3AE] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE] sm:w-auto"
              />
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onMoveCalendar(therapist.id, 'previous')}
                className="rounded-xl border border-[#D8C8B8] px-3 py-2 text-sm font-medium text-[#6B5F53] transition hover:bg-[#F7EFE7]"
              >
                Previous week
              </button>
              <button
                type="button"
                onClick={() => onCalendarDateChange(therapist.id, todayDate)}
                className="rounded-xl border border-[#D8C8B8] px-3 py-2 text-sm font-medium text-[#6B5F53] transition hover:bg-[#F7EFE7]"
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => onMoveCalendar(therapist.id, 'next')}
                className="rounded-xl border border-[#D8C8B8] px-3 py-2 text-sm font-medium text-[#6B5F53] transition hover:bg-[#F7EFE7]"
              >
                Next week
              </button>
            </div>
          </div>
        </div>

        <div className="mt-4 rounded-xl border border-[#E5DDD2] bg-white p-4">
          <div className="mb-3 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm font-medium text-[#4A4036]">
              {formatLocalDateLabel(new Date(`${calendarWeek.startDate}T00:00:00`))} -{' '}
              {formatLocalDateLabel(
                new Date(`${addDaysToLocalDateInput(calendarWeek.endDate, -1)}T00:00:00`),
              )}
            </p>
            <p className="text-xs text-[#8A7C70]">
              {totalSlotsInCalendarWeek} slot{totalSlotsInCalendarWeek === 1 ? '' : 's'} this week
            </p>
          </div>

          {therapist.matchingAvailabilitySlots.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#D8C8B8] bg-[#FFFDF9] p-5">
              <p className="text-sm text-[#7B6F63]">
                No matching slots are currently available for these filters.
              </p>
            </div>
          ) : (
            <div className="grid gap-3 lg:grid-cols-7">
              {calendarWeek.days.map((day) => {
                const daySlots = slotsByDate[day] ?? [];

                return (
                  <div
                    key={day}
                    className="min-h-36 rounded-xl border border-[#F0E8DF] bg-[#FFFDF9] p-3"
                  >
                    <div className="mb-3 border-b border-[#F0E8DF] pb-2">
                      <p className="text-xs font-semibold text-[#4A4036]">
                        {formatLocalDateLabel(new Date(`${day}T00:00:00`))}
                      </p>
                    </div>

                    {daySlots.length === 0 ? (
                      <p className="text-xs text-[#8A7C70]">No slots.</p>
                    ) : (
                      <div className="space-y-3">
                        {daySlots.map((slot) => {
                          const fundingType = selectedFundingTypeBySlotId[slot.id] ?? 'PERSONAL';

                          return (
                            <div
                              key={slot.id}
                              className="rounded-xl border border-[#E5DDD2] bg-white p-3"
                            >
                              <p className="text-sm font-semibold text-[#4A4036]">
                                {formatLocalTime(slot.startsAt)} - {formatLocalTime(slot.endsAt)}
                              </p>
                              <p className="mt-1 text-xs text-[#7B6F63]">
                                {formatSessionMode(slot.sessionMode)}
                                {slot.isGenerated
                                  ? ' · Recurring availability'
                                  : ' · One-off availability'}
                              </p>

                              <div className="mt-3 space-y-2">
                                <select
                                  aria-label="Booking funding type"
                                  value={fundingType}
                                  onChange={(event) =>
                                    onFundingTypeChange(
                                      slot.id,
                                      event.target.value as BookingFundingType,
                                    )
                                  }
                                  className="w-full rounded-lg border border-[#E5DDD2] bg-white px-2 py-2 text-xs text-[#4A4036] transition focus:border-[#D6C3AE] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]"
                                >
                                  <option value="PERSONAL">Personal / self-pay</option>
                                  <option value="ORG_BENEFIT">Use org benefit</option>
                                </select>

                                <button
                                  type="button"
                                  disabled={bookingSlotId === slot.id}
                                  onClick={() => onRequestBooking(slot, fundingType)}
                                  className="w-full rounded-lg bg-[#8B6B55] px-3 py-2 text-xs font-semibold text-[#FFF8F1] transition hover:bg-[#7B5E4B] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE] disabled:opacity-60"
                                >
                                  {bookingSlotId === slot.id ? 'Requesting...' : 'Request slot'}
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
