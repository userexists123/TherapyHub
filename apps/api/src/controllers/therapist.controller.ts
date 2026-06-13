import type { Request, Response } from 'express';
import { isSessionMode, type SessionMode } from '../types/booking';
import { getActiveOrgContext } from '../utils/orgContext';
import {
  badRequest,
  conflict,
  forbidden,
  internalServerError,
  notFound,
} from '../utils/authResponses';
import {
  createCurrentTherapistProfile,
  discoverTherapists,
  getCurrentTherapistProfile,
  getTherapistSearchSuggestions,
  updateCurrentTherapistProfile,
  type TherapistDiscoveryFilters,
  type TherapistDiscoverySort,
  type TherapistDiscoveryTimeOfDay,
  type TherapistProfileInput,
} from '../services/therapist.service';
import type {
  TherapistProfilePatch,
  TherapistProviderTypeFilter,
} from '../models/therapist.model';
import {
  getUtcDayRangeForLocalDate,
  parseTimezoneOffsetMinutes,
} from '../utils/dateRange';

const FULL_NAME_MAX = 150;
const BIO_MAX = 2000;
const LIST_ITEM_MAX = 60;
const LIST_MAX_ITEMS = 20;
const SEARCH_QUERY_MAX = 80;
const FILTER_VALUE_MAX = 80;
const LOCATION_MAX = 120;
const SUGGESTION_LIMIT = 8;
const DEFAULT_PAGE = 1;
const DEFAULT_PAGE_SIZE = 12;
const MAX_PAGE_SIZE = 50;

const DISCOVERY_SORTS: TherapistDiscoverySort[] = [
  'relevance',
  'earliest_availability',
  'name',
];

const DISCOVERY_TIME_OF_DAY_VALUES: TherapistDiscoveryTimeOfDay[] = [
  'morning',
  'afternoon',
  'evening',
];

const PROVIDER_TYPE_VALUES: TherapistProviderTypeFilter[] = [
  'provider_org',
  'solo_provider',
];

function normalizeText(value: string) {
  return value.trim().replace(/\s+/g, ' ');
}

function validateFullName(value: unknown, required: boolean) {
  if (value == null) {
    if (required) {
      throw new Error('FULL_NAME_REQUIRED');
    }
    return undefined;
  }

  if (typeof value !== 'string') {
    throw new Error('FULL_NAME_INVALID');
  }

  const normalized = normalizeText(value);

  if (!normalized) {
    throw new Error(required ? 'FULL_NAME_REQUIRED' : 'FULL_NAME_INVALID');
  }

  if (normalized.length > FULL_NAME_MAX) {
    throw new Error('FULL_NAME_TOO_LONG');
  }

  return normalized;
}

function validateBio(value: unknown, required: boolean) {
  if (value === undefined) {
    return undefined;
  }

  if (value === null) {
    return null;
  }

  if (typeof value !== 'string') {
    throw new Error('BIO_INVALID');
  }

  const normalized = value.trim();

  if (!normalized) {
    return required ? null : null;
  }

  if (normalized.length > BIO_MAX) {
    throw new Error('BIO_TOO_LONG');
  }

  return normalized;
}

function validateStringArray(value: unknown, fieldLabel: string) {
  if (!Array.isArray(value)) {
    throw new Error(`${fieldLabel}_INVALID`);
  }

  const normalized = value
    .map((item) => {
      if (typeof item !== 'string') {
        throw new Error(`${fieldLabel}_INVALID`);
      }

      return normalizeText(item);
    })
    .filter(Boolean);

  if (normalized.length > LIST_MAX_ITEMS) {
    throw new Error(`${fieldLabel}_TOO_MANY`);
  }

  for (const item of normalized) {
    if (item.length > LIST_ITEM_MAX) {
      throw new Error(`${fieldLabel}_ITEM_TOO_LONG`);
    }
  }

  return Array.from(new Set(normalized));
}

function validateSessionModeValue(value: unknown, required: boolean) {
  if (value == null) {
    if (required) {
      throw new Error('SESSION_MODE_REQUIRED');
    }
    return undefined;
  }

  if (!isSessionMode(value)) {
    throw new Error('SESSION_MODE_INVALID');
  }

  return value as SessionMode;
}

function validateNullableLocationText(value: unknown, fieldLabel: 'CITY' | 'LOCATION') {
  if (value === undefined) {
    return undefined;
  }

  if (value === null) {
    return null;
  }

  if (typeof value !== 'string') {
    throw new Error(`${fieldLabel}_INVALID`);
  }

  const normalized = normalizeText(value);

  if (!normalized) {
    return null;
  }

  if (normalized.length > LOCATION_MAX) {
    throw new Error(`${fieldLabel}_TOO_LONG`);
  }

  return normalized;
}

function parseCreateInput(body: unknown): TherapistProfileInput {
  const payload = (body ?? {}) as Record<string, unknown>;

  return {
    fullName: validateFullName(payload.fullName, true)!,
    bio: validateBio(payload.bio, true) ?? null,
    specialties: validateStringArray(payload.specialties ?? [], 'SPECIALTIES'),
    languages: validateStringArray(payload.languages ?? [], 'LANGUAGES'),
    sessionMode: validateSessionModeValue(payload.sessionMode, true)!,
    city: validateNullableLocationText(payload.city, 'CITY') ?? null,
    location: validateNullableLocationText(payload.location, 'LOCATION') ?? null,
  };
}

function parseUpdateInput(body: unknown): TherapistProfilePatch {
  const payload = (body ?? {}) as Record<string, unknown>;
  const patch: TherapistProfilePatch = {};

  if ('fullName' in payload) {
    patch.fullName = validateFullName(payload.fullName, false);
  }

  if ('bio' in payload) {
    patch.bio = validateBio(payload.bio, false) ?? null;
  }

  if ('specialties' in payload) {
    patch.specialties = validateStringArray(payload.specialties, 'SPECIALTIES');
  }

  if ('languages' in payload) {
    patch.languages = validateStringArray(payload.languages, 'LANGUAGES');
  }

  if ('sessionMode' in payload) {
    patch.sessionMode = validateSessionModeValue(payload.sessionMode, false);
  }

  if ('city' in payload) {
    patch.city = validateNullableLocationText(payload.city, 'CITY') ?? null;
  }

  if ('location' in payload) {
    patch.location = validateNullableLocationText(payload.location, 'LOCATION') ?? null;
  }

  if (Object.keys(patch).length === 0) {
    throw new Error('EMPTY_PATCH');
  }

  return patch;
}

function assertSingleQueryValue(value: unknown, errorCode: string) {
  if (Array.isArray(value)) {
    throw new Error(errorCode);
  }

  return value;
}

function parseOptionalTextQueryValue(
  query: Request['query'],
  key: string,
  maxLength: number,
  errorCode: string,
) {
  const raw = assertSingleQueryValue(query[key], 'DISCOVERY_FILTER_INVALID');

  if (typeof raw !== 'string' || !raw.trim()) {
    return undefined;
  }

  const value = normalizeText(raw);

  if (value.length > maxLength) {
    throw new Error(errorCode);
  }

  return value;
}

function parseOptionalBooleanQueryValue(query: Request['query'], key: string) {
  const raw = assertSingleQueryValue(query[key], 'DISCOVERY_FILTER_INVALID');

  if (raw == null || raw === '') {
    return undefined;
  }

  if (raw === 'true' || raw === '1') {
    return true;
  }

  if (raw === 'false' || raw === '0') {
    return false;
  }

  throw new Error('DISCOVERY_BOOLEAN_INVALID');
}

function parseOptionalPositiveIntegerQueryValue(
  query: Request['query'],
  key: string,
  fallback: number,
  max: number,
) {
  const raw = assertSingleQueryValue(query[key], 'DISCOVERY_FILTER_INVALID');

  if (raw == null || raw === '') {
    return fallback;
  }

  if (typeof raw !== 'string' || !/^\d+$/.test(raw)) {
    throw new Error('DISCOVERY_PAGINATION_INVALID');
  }

  const parsed = Number(raw);

  if (!Number.isSafeInteger(parsed) || parsed < 1) {
    throw new Error('DISCOVERY_PAGINATION_INVALID');
  }

  return Math.min(parsed, max);
}

function parseOptionalSortQueryValue(query: Request['query']) {
  const raw = assertSingleQueryValue(query.sort, 'DISCOVERY_FILTER_INVALID');

  if (raw == null || raw === '') {
    return undefined;
  }

  if (typeof raw !== 'string') {
    throw new Error('DISCOVERY_SORT_INVALID');
  }

  if (!DISCOVERY_SORTS.includes(raw as TherapistDiscoverySort)) {
    throw new Error('DISCOVERY_SORT_INVALID');
  }

  return raw as TherapistDiscoverySort;
}

function parseOptionalTimeOfDayQueryValue(query: Request['query']) {
  const raw = assertSingleQueryValue(query.timeOfDay, 'DISCOVERY_FILTER_INVALID');

  if (raw == null || raw === '') {
    return undefined;
  }

  if (typeof raw !== 'string') {
    throw new Error('DISCOVERY_TIME_OF_DAY_INVALID');
  }

  if (!DISCOVERY_TIME_OF_DAY_VALUES.includes(raw as TherapistDiscoveryTimeOfDay)) {
    throw new Error('DISCOVERY_TIME_OF_DAY_INVALID');
  }

  return raw as TherapistDiscoveryTimeOfDay;
}

function parseOptionalProviderTypeQueryValue(query: Request['query']) {
  const raw = assertSingleQueryValue(query.providerType, 'DISCOVERY_FILTER_INVALID');

  if (raw == null || raw === '') {
    return undefined;
  }

  if (typeof raw !== 'string') {
    throw new Error('DISCOVERY_PROVIDER_TYPE_INVALID');
  }

  if (!PROVIDER_TYPE_VALUES.includes(raw as TherapistProviderTypeFilter)) {
    throw new Error('DISCOVERY_PROVIDER_TYPE_INVALID');
  }

  return raw as TherapistProviderTypeFilter;
}

function parseOptionalSessionModeQueryValue(query: Request['query']) {
  const raw = assertSingleQueryValue(query.sessionMode, 'DISCOVERY_FILTER_INVALID');

  if (raw == null || raw === '') {
    return undefined;
  }

  if (!isSessionMode(raw)) {
    throw new Error('SESSION_MODE_INVALID');
  }

  return raw;
}

function parseDiscoveryFilters(query: Request['query']): TherapistDiscoveryFilters {
  const dateRaw = assertSingleQueryValue(query.date, 'DISCOVERY_FILTER_INVALID');
  const filters: TherapistDiscoveryFilters = {
    page: parseOptionalPositiveIntegerQueryValue(query, 'page', DEFAULT_PAGE, Number.MAX_SAFE_INTEGER),
    pageSize: parseOptionalPositiveIntegerQueryValue(
      query,
      'pageSize',
      DEFAULT_PAGE_SIZE,
      MAX_PAGE_SIZE,
    ),
    sort: parseOptionalSortQueryValue(query),
    timeOfDay: parseOptionalTimeOfDayQueryValue(query),
    availabilityOnly: parseOptionalBooleanQueryValue(query, 'availabilityOnly'),
    providerType: parseOptionalProviderTypeQueryValue(query),
    sessionMode: parseOptionalSessionModeQueryValue(query),
  };

  const search = parseOptionalTextQueryValue(
    query,
    'q',
    SEARCH_QUERY_MAX,
    'DISCOVERY_QUERY_TOO_LONG',
  );

  if (search) {
    filters.query = search;
  }

  const specialty = parseOptionalTextQueryValue(
    query,
    'specialty',
    FILTER_VALUE_MAX,
    'DISCOVERY_SPECIALTY_TOO_LONG',
  );

  if (specialty) {
    filters.specialty = specialty;
  }

  const language = parseOptionalTextQueryValue(
    query,
    'language',
    FILTER_VALUE_MAX,
    'DISCOVERY_LANGUAGE_TOO_LONG',
  );

  if (language) {
    filters.language = language;
  }

  const city = parseOptionalTextQueryValue(
    query,
    'city',
    FILTER_VALUE_MAX,
    'DISCOVERY_CITY_TOO_LONG',
  );

  if (city) {
    filters.city = city;
  }

  if (dateRaw != null && dateRaw !== '') {
    if (typeof dateRaw !== 'string') {
      throw new Error('DISCOVERY_DATE_INVALID');
    }

    const timezoneOffsetRaw = assertSingleQueryValue(
      query.timeZoneOffsetMinutes,
      'DISCOVERY_FILTER_INVALID',
    );

    const timezoneOffsetMinutes =
      timezoneOffsetRaw == null || timezoneOffsetRaw === ''
        ? 0
        : parseTimezoneOffsetMinutes(timezoneOffsetRaw);

    const { start, end } = getUtcDayRangeForLocalDate(dateRaw, timezoneOffsetMinutes);

    filters.startsAt = start;
    filters.endsAt = end;
  }

  return filters;
}

function parseSuggestionQuery(query: Request['query']) {
  const searchRaw = query.q;

  if (Array.isArray(searchRaw)) {
    throw new Error('SUGGESTION_QUERY_INVALID');
  }

  if (typeof searchRaw !== 'string' || !searchRaw.trim()) {
    return '';
  }

  const search = normalizeText(searchRaw);

  if (search.length > SEARCH_QUERY_MAX) {
    throw new Error('SUGGESTION_QUERY_TOO_LONG');
  }

  return search;
}

function toValidationResponse(res: Response, error: Error) {
  switch (error.message) {
    case 'FULL_NAME_REQUIRED':
      return badRequest(res, 'Full name is required.', 'VALIDATION_ERROR');
    case 'FULL_NAME_INVALID':
      return badRequest(res, 'Full name must be a non-empty string.', 'VALIDATION_ERROR');
    case 'FULL_NAME_TOO_LONG':
      return badRequest(
        res,
        `Full name must be ${FULL_NAME_MAX} characters or fewer.`,
        'VALIDATION_ERROR',
      );
    case 'BIO_INVALID':
      return badRequest(res, 'Bio must be a string or null.', 'VALIDATION_ERROR');
    case 'BIO_TOO_LONG':
      return badRequest(
        res,
        `Bio must be ${BIO_MAX} characters or fewer.`,
        'VALIDATION_ERROR',
      );
    case 'SPECIALTIES_INVALID':
      return badRequest(
        res,
        'Specialties must be an array of strings.',
        'VALIDATION_ERROR',
      );
    case 'SPECIALTIES_TOO_MANY':
      return badRequest(
        res,
        `Specialties can contain at most ${LIST_MAX_ITEMS} items.`,
        'VALIDATION_ERROR',
      );
    case 'SPECIALTIES_ITEM_TOO_LONG':
      return badRequest(
        res,
        `Each specialty must be ${LIST_ITEM_MAX} characters or fewer.`,
        'VALIDATION_ERROR',
      );
    case 'LANGUAGES_INVALID':
      return badRequest(
        res,
        'Languages must be an array of strings.',
        'VALIDATION_ERROR',
      );
    case 'LANGUAGES_TOO_MANY':
      return badRequest(
        res,
        `Languages can contain at most ${LIST_MAX_ITEMS} items.`,
        'VALIDATION_ERROR',
      );
    case 'LANGUAGES_ITEM_TOO_LONG':
      return badRequest(
        res,
        `Each language must be ${LIST_ITEM_MAX} characters or fewer.`,
        'VALIDATION_ERROR',
      );
    case 'SESSION_MODE_REQUIRED':
      return badRequest(res, 'Session mode is required.', 'VALIDATION_ERROR');
    case 'SESSION_MODE_INVALID':
      return badRequest(
        res,
        'Session mode must be one of in_person, virtual, or hybrid.',
        'VALIDATION_ERROR',
      );
    case 'CITY_INVALID':
      return badRequest(res, 'City must be a string or null.', 'VALIDATION_ERROR');
    case 'CITY_TOO_LONG':
      return badRequest(
        res,
        `City must be ${LOCATION_MAX} characters or fewer.`,
        'VALIDATION_ERROR',
      );
    case 'LOCATION_INVALID':
      return badRequest(res, 'Location must be a string or null.', 'VALIDATION_ERROR');
    case 'LOCATION_TOO_LONG':
      return badRequest(
        res,
        `Location must be ${LOCATION_MAX} characters or fewer.`,
        'VALIDATION_ERROR',
      );
    case 'EMPTY_PATCH':
      return badRequest(
        res,
        'At least one therapist profile field must be provided.',
        'VALIDATION_ERROR',
      );
    case 'DISCOVERY_FILTER_INVALID':
      return badRequest(
        res,
        'Discovery filters must be provided as single query values.',
        'VALIDATION_ERROR',
      );
    case 'DISCOVERY_DATE_INVALID':
      return badRequest(
        res,
        'date must be a valid YYYY-MM-DD value.',
        'VALIDATION_ERROR',
      );
    case 'TIMEZONE_OFFSET_INVALID':
      return badRequest(
        res,
        'timeZoneOffsetMinutes must be a valid integer minute offset.',
        'VALIDATION_ERROR',
      );
    case 'DISCOVERY_QUERY_TOO_LONG':
      return badRequest(
        res,
        `q must be ${SEARCH_QUERY_MAX} characters or fewer.`,
        'VALIDATION_ERROR',
      );
    case 'DISCOVERY_SPECIALTY_TOO_LONG':
      return badRequest(
        res,
        `specialty must be ${FILTER_VALUE_MAX} characters or fewer.`,
        'VALIDATION_ERROR',
      );
    case 'DISCOVERY_LANGUAGE_TOO_LONG':
      return badRequest(
        res,
        `language must be ${FILTER_VALUE_MAX} characters or fewer.`,
        'VALIDATION_ERROR',
      );
    case 'DISCOVERY_CITY_TOO_LONG':
      return badRequest(
        res,
        `city must be ${FILTER_VALUE_MAX} characters or fewer.`,
        'VALIDATION_ERROR',
      );
    case 'DISCOVERY_BOOLEAN_INVALID':
      return badRequest(
        res,
        'Boolean discovery filters must be true, false, 1, or 0.',
        'VALIDATION_ERROR',
      );
    case 'DISCOVERY_PAGINATION_INVALID':
      return badRequest(
        res,
        'page and pageSize must be positive integers.',
        'VALIDATION_ERROR',
      );
    case 'DISCOVERY_SORT_INVALID':
      return badRequest(
        res,
        'sort must be one of relevance, earliest_availability, or name.',
        'VALIDATION_ERROR',
      );
    case 'DISCOVERY_TIME_OF_DAY_INVALID':
      return badRequest(
        res,
        'timeOfDay must be one of morning, afternoon, or evening.',
        'VALIDATION_ERROR',
      );
    case 'DISCOVERY_PROVIDER_TYPE_INVALID':
      return badRequest(
        res,
        'providerType must be one of provider_org or solo_provider.',
        'VALIDATION_ERROR',
      );
    case 'SUGGESTION_QUERY_INVALID':
      return badRequest(
        res,
        'Suggestion query must be provided as a single query value.',
        'VALIDATION_ERROR',
      );
    case 'SUGGESTION_QUERY_TOO_LONG':
      return badRequest(
        res,
        `q must be ${SEARCH_QUERY_MAX} characters or fewer.`,
        'VALIDATION_ERROR',
      );
    default:
      return null;
  }
}

function logDetailedError(label: string, err: unknown) {
  if (err && typeof err === 'object') {
    const error = err as {
      message?: string;
      code?: string;
      detail?: string;
      constraint?: string;
      table?: string;
      column?: string;
      routine?: string;
    };

    console.error(label, {
      message: error.message,
      code: error.code,
      detail: error.detail,
      constraint: error.constraint,
      table: error.table,
      column: error.column,
      routine: error.routine,
      raw: err,
    });
    return;
  }

  console.error(label, err);
}

export async function listDiscoverableTherapistsHandler(req: Request, res: Response) {
  try {
    const ctx = getActiveOrgContext(req);
    const filters = parseDiscoveryFilters(req.query);

    const discovery = await discoverTherapists(ctx.orgId, filters);

    return res.json({
      ok: true,
      therapists: discovery.therapists,
      pagination: discovery.pagination,
      sort: discovery.sort,
      filters: {
        q: filters.query ?? null,
        specialty: filters.specialty ?? null,
        language: filters.language ?? null,
        sessionMode: filters.sessionMode ?? null,
        providerType: filters.providerType ?? null,
        city: filters.city ?? null,
        date: typeof req.query.date === 'string' ? req.query.date : null,
        timeOfDay: filters.timeOfDay ?? null,
        availabilityOnly: filters.availabilityOnly ?? false,
      },
    });
  } catch (err) {
    if (err instanceof Error) {
      const validationResponse = toValidationResponse(res, err);
      if (validationResponse) {
        return validationResponse;
      }

      if (err.message === 'ACTIVE_ORG_CONTEXT_REQUIRED') {
        return forbidden(
          res,
          [],
          'No active organization context.',
          'ORG_CONTEXT_REQUIRED',
        );
      }
    }

    logDetailedError('LIST DISCOVERABLE THERAPISTS ERROR:', err);
    return internalServerError(res);
  }
}

export async function listTherapistSuggestionsHandler(req: Request, res: Response) {
  try {
    getActiveOrgContext(req);
    const query = parseSuggestionQuery(req.query);

    if (!query) {
      return res.json({
        ok: true,
        suggestions: [],
      });
    }

    const suggestions = await getTherapistSearchSuggestions(query, SUGGESTION_LIMIT);

    return res.json({
      ok: true,
      suggestions,
    });
  } catch (err) {
    if (err instanceof Error) {
      const validationResponse = toValidationResponse(res, err);
      if (validationResponse) {
        return validationResponse;
      }

      if (err.message === 'ACTIVE_ORG_CONTEXT_REQUIRED') {
        return forbidden(
          res,
          [],
          'No active organization context.',
          'ORG_CONTEXT_REQUIRED',
        );
      }
    }

    logDetailedError('LIST THERAPIST SUGGESTIONS ERROR:', err);
    return internalServerError(res);
  }
}

export async function getCurrentTherapistProfileHandler(req: Request, res: Response) {
  try {
    const ctx = getActiveOrgContext(req);

    const therapist = await getCurrentTherapistProfile(ctx.orgId, ctx.membershipId);

    if (!therapist) {
      return notFound(
        res,
        'Therapist profile not found for this account.',
        'THERAPIST_PROFILE_NOT_FOUND',
      );
    }

    return res.json({
      ok: true,
      therapist,
    });
  } catch (err) {
    if (err instanceof Error && err.message === 'ACTIVE_ORG_CONTEXT_REQUIRED') {
      return forbidden(
        res,
        [],
        'No active organization context.',
        'ORG_CONTEXT_REQUIRED',
      );
    }

    logDetailedError('GET CURRENT THERAPIST PROFILE ERROR:', err);
    return internalServerError(res);
  }
}

export async function createCurrentTherapistProfileHandler(req: Request, res: Response) {
  try {
    const ctx = getActiveOrgContext(req);
    const input = parseCreateInput(req.body);

    const therapist = await createCurrentTherapistProfile(
      ctx.orgId,
      ctx.membershipId,
      input,
    );

    return res.status(201).json({
      ok: true,
      therapist,
    });
  } catch (err) {
    if (err instanceof Error) {
      const validationResponse = toValidationResponse(res, err);
      if (validationResponse) {
        return validationResponse;
      }

      if (err.message === 'ACTIVE_ORG_CONTEXT_REQUIRED') {
        return forbidden(
          res,
          [],
          'No active organization context.',
          'ORG_CONTEXT_REQUIRED',
        );
      }

      if (err.message === 'THERAPIST_PROFILE_ALREADY_EXISTS') {
        return conflict(
          res,
          'A therapist profile already exists for this account.',
          'THERAPIST_PROFILE_ALREADY_EXISTS',
        );
      }
    }

    logDetailedError('CREATE CURRENT THERAPIST PROFILE ERROR:', err);
    return internalServerError(res);
  }
}

export async function updateCurrentTherapistProfileHandler(req: Request, res: Response) {
  try {
    const ctx = getActiveOrgContext(req);
    const patch = parseUpdateInput(req.body);

    const therapist = await updateCurrentTherapistProfile(
      ctx.orgId,
      ctx.membershipId,
      patch,
    );

    return res.json({
      ok: true,
      therapist,
    });
  } catch (err) {
    if (err instanceof Error) {
      const validationResponse = toValidationResponse(res, err);
      if (validationResponse) {
        return validationResponse;
      }

      if (err.message === 'ACTIVE_ORG_CONTEXT_REQUIRED') {
        return forbidden(
          res,
          [],
          'No active organization context.',
          'ORG_CONTEXT_REQUIRED',
        );
      }

      if (err.message === 'THERAPIST_PROFILE_NOT_FOUND') {
        return notFound(
          res,
          'Therapist profile not found for this account.',
          'THERAPIST_PROFILE_NOT_FOUND',
        );
      }
    }

    logDetailedError('UPDATE CURRENT THERAPIST PROFILE ERROR:', err);
    return internalServerError(res);
  }
}