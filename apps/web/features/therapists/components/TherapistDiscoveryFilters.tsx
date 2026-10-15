import type { KeyboardEventHandler, RefObject } from 'react';
import type { SessionMode } from '@/types/therapist';
import type {
  TherapistDiscoverySort,
  TherapistDiscoveryTimeOfDay,
  TherapistProviderTypeFilter,
  TherapistSuggestion,
} from '@/types/therapist-discovery';
import type { DiscoveryFilters } from '../types';
import { getSuggestionIcon } from '../utils';

const SESSION_MODE_OPTIONS: { value: '' | SessionMode; label: string }[] = [
  { value: '', label: 'Any session mode' },
  { value: 'virtual', label: 'Virtual' },
  { value: 'in_person', label: 'In person' },
  { value: 'hybrid', label: 'Hybrid only' },
];

const PROVIDER_TYPE_OPTIONS: {
  value: '' | TherapistProviderTypeFilter;
  label: string;
}[] = [
  { value: '', label: 'Any provider type' },
  { value: 'provider_org', label: 'Clinic / provider organization' },
  { value: 'solo_provider', label: 'Solo therapist' },
];

const TIME_OF_DAY_OPTIONS: {
  value: '' | TherapistDiscoveryTimeOfDay;
  label: string;
}[] = [
  { value: '', label: 'Any time' },
  { value: 'morning', label: 'Morning' },
  { value: 'afternoon', label: 'Afternoon' },
  { value: 'evening', label: 'Evening' },
];

const SORT_OPTIONS: { value: TherapistDiscoverySort; label: string }[] = [
  { value: 'relevance', label: 'Most relevant' },
  { value: 'earliest_availability', label: 'Earliest availability' },
  { value: 'name', label: 'Name A-Z' },
];

type TherapistDiscoveryFiltersProps = {
  filters: DiscoveryFilters;
  suggestions: TherapistSuggestion[];
  suggestionsLoading: boolean;
  suggestionsOpen: boolean;
  activeSuggestionIndex: number;
  searchInputRef: RefObject<HTMLInputElement | null>;
  hasActiveFilters: boolean;
  onUpdateFilters: (patch: Partial<DiscoveryFilters>, resetPage?: boolean) => void;
  onSearchFocus: () => void;
  onSearchBlur: () => void;
  onSearchKeyDown: KeyboardEventHandler<HTMLInputElement>;
  onSelectSuggestion: (suggestion: TherapistSuggestion) => void;
  onResetFilters: () => void;
};

export function TherapistDiscoveryFilters({
  filters,
  suggestions,
  suggestionsLoading,
  suggestionsOpen,
  activeSuggestionIndex,
  searchInputRef,
  hasActiveFilters,
  onUpdateFilters,
  onSearchFocus,
  onSearchBlur,
  onSearchKeyDown,
  onSelectSuggestion,
  onResetFilters,
}: TherapistDiscoveryFiltersProps) {
  return (
    <section className="rounded-2xl border border-[#E5DDD2] bg-[#FFFDF9] p-5 shadow-sm">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <div className="relative">
          <label className="text-sm text-[#6B5F53]" htmlFor="therapist-search">
            Search by therapist, provider, specialty, language, or city
          </label>
          <input
            ref={searchInputRef}
            id="therapist-search"
            type="search"
            value={filters.q}
            onChange={(event) => onUpdateFilters({ q: event.target.value })}
            onFocus={onSearchFocus}
            onBlur={onSearchBlur}
            onKeyDown={onSearchKeyDown}
            className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] placeholder-[#B9AEA3] transition focus:border-[#D6C3AE] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]"
            placeholder="Try anxiety, Priya, Hindi, Bengaluru..."
            autoComplete="off"
          />

          {suggestionsOpen && (
            <div className="absolute z-20 mt-2 max-h-72 w-full overflow-y-auto rounded-xl border border-[#E5DDD2] bg-white shadow-lg">
              {suggestionsLoading ? (
                <div className="px-4 py-3 text-sm text-[#7B6F63]">Loading suggestions...</div>
              ) : suggestions.length > 0 ? (
                suggestions.map((suggestion, index) => (
                  <button
                    key={suggestion.id}
                    type="button"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => onSelectSuggestion(suggestion)}
                    className={`flex w-full items-center justify-between gap-4 px-4 py-3 text-left text-sm transition ${
                      index === activeSuggestionIndex
                        ? 'bg-[#F7EFE7] text-[#4A4036]'
                        : 'text-[#6B5F53] hover:bg-[#F7EFE7]'
                    }`}
                  >
                    <span>
                      <span className="font-medium">{suggestion.label}</span>
                      {suggestion.providerName && (
                        <span className="ml-2 text-xs text-[#8A7C70]">
                          {suggestion.providerName}
                        </span>
                      )}
                    </span>
                    <span className="rounded-full bg-[#F7EFE7] px-2 py-1 text-xs text-[#8A7C70]">
                      {getSuggestionIcon(suggestion.type)}
                    </span>
                  </button>
                ))
              ) : (
                <div className="px-4 py-3 text-sm text-[#7B6F63]">
                  No suggestions found. Press Enter to search.
                </div>
              )}
            </div>
          )}
        </div>

        <div>
          <label className="text-sm text-[#6B5F53]" htmlFor="therapist-specialty-filter">
            Specialty
          </label>
          <input
            id="therapist-specialty-filter"
            type="text"
            value={filters.specialty}
            onChange={(event) => onUpdateFilters({ specialty: event.target.value })}
            className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] placeholder-[#B9AEA3] transition focus:border-[#D6C3AE] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]"
            placeholder="e.g. Anxiety"
          />
        </div>

        <div>
          <label className="text-sm text-[#6B5F53]" htmlFor="therapist-language-filter">
            Language
          </label>
          <input
            id="therapist-language-filter"
            type="text"
            value={filters.language}
            onChange={(event) => onUpdateFilters({ language: event.target.value })}
            className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] placeholder-[#B9AEA3] transition focus:border-[#D6C3AE] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]"
            placeholder="e.g. Hindi"
          />
        </div>
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <div>
          <label className="text-sm text-[#6B5F53]" htmlFor="therapist-session-mode-filter">
            Session mode
          </label>
          <select
            id="therapist-session-mode-filter"
            value={filters.sessionMode}
            onChange={(event) =>
              onUpdateFilters({ sessionMode: event.target.value as '' | SessionMode })
            }
            className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] transition focus:border-[#D6C3AE] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]"
          >
            {SESSION_MODE_OPTIONS.map((option) => (
              <option key={option.value || 'any'} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="text-sm text-[#6B5F53]" htmlFor="therapist-provider-type-filter">
            Provider type
          </label>
          <select
            id="therapist-provider-type-filter"
            value={filters.providerType}
            onChange={(event) =>
              onUpdateFilters({
                providerType: event.target.value as '' | TherapistProviderTypeFilter,
              })
            }
            className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] transition focus:border-[#D6C3AE] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]"
          >
            {PROVIDER_TYPE_OPTIONS.map((option) => (
              <option key={option.value || 'any'} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="text-sm text-[#6B5F53]" htmlFor="therapist-city-filter">
            City / location
          </label>
          <input
            id="therapist-city-filter"
            type="text"
            value={filters.city}
            onChange={(event) => onUpdateFilters({ city: event.target.value })}
            className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] placeholder-[#B9AEA3] transition focus:border-[#D6C3AE] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]"
            placeholder="e.g. Bengaluru"
          />
        </div>

        <div>
          <label className="text-sm text-[#6B5F53]" htmlFor="therapist-sort">
            Sort
          </label>
          <select
            id="therapist-sort"
            value={filters.sort}
            onChange={(event) =>
              onUpdateFilters({ sort: event.target.value as TherapistDiscoverySort })
            }
            className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] transition focus:border-[#D6C3AE] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]"
          >
            {SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <div>
          <label className="text-sm text-[#6B5F53]" htmlFor="therapist-date-filter">
            Date
          </label>
          <input
            id="therapist-date-filter"
            type="date"
            value={filters.date}
            onChange={(event) => onUpdateFilters({ date: event.target.value })}
            className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] transition focus:border-[#D6C3AE] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]"
          />
        </div>

        <div>
          <label className="text-sm text-[#6B5F53]" htmlFor="therapist-time-of-day-filter">
            Time of day
          </label>
          <select
            id="therapist-time-of-day-filter"
            value={filters.timeOfDay}
            onChange={(event) =>
              onUpdateFilters({
                timeOfDay: event.target.value as '' | TherapistDiscoveryTimeOfDay,
              })
            }
            className="mt-1 w-full rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-[#4A4036] transition focus:border-[#D6C3AE] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]"
          >
            {TIME_OF_DAY_OPTIONS.map((option) => (
              <option key={option.value || 'any'} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        <label className="mt-7 flex items-center gap-3 rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-sm text-[#6B5F53]">
          <input
            type="checkbox"
            checked={filters.availabilityOnly}
            onChange={(event) => onUpdateFilters({ availabilityOnly: event.target.checked })}
            className="h-4 w-4 rounded border-[#D6C3AE] text-[#8B6B55] focus:ring-[#D6C3AE]"
          />
          Show available therapists only
        </label>

        <div className="mt-7 flex items-center justify-end gap-3">
          {hasActiveFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              className="rounded-xl border border-[#D8C8B8] px-4 py-2 text-sm font-medium text-[#6B5F53] transition hover:bg-[#F7EFE7]"
            >
              Reset filters
            </button>
          )}

          <select
            aria-label="Results per page"
            value={filters.pageSize}
            onChange={(event) => onUpdateFilters({ pageSize: Number(event.target.value) }, true)}
            className="rounded-xl border border-[#E5DDD2] bg-white px-3 py-2 text-sm text-[#4A4036] transition focus:border-[#D6C3AE] focus:outline-none focus:ring-2 focus:ring-[#D6C3AE]"
          >
            <option value={6}>6 / page</option>
            <option value={12}>12 / page</option>
            <option value={24}>24 / page</option>
            <option value={50}>50 / page</option>
          </select>
        </div>
      </div>
    </section>
  );
}
