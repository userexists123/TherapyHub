import { getDb } from "../db/knex";
import type { Knex } from "knex";
import { scopedToOrg } from "../utils/orgScope";
import {
  isProviderOrganizationType,
  type OrganizationKind,
  type OrganizationType,
} from "./organization.model";
import type { SessionMode } from "../types/booking";

export interface Therapist {
  id: string;
  orgId: string;
  membershipId: string;
  fullName: string;
  bio: string | null;
  specialties: string[];
  languages: string[];
  sessionMode: SessionMode;
  city: string | null;
  location: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface DiscoverableTherapistRecord extends Therapist {
  organizationName: string;
  organizationType: OrganizationType;
  organizationKind: OrganizationKind;
}

export type TherapistSuggestionKind =
  | "therapist"
  | "provider"
  | "specialty"
  | "language"
  | "city";

export interface TherapistSuggestionRecord {
  id: string;
  type: TherapistSuggestionKind;
  label: string;
  value: string;
  providerName?: string;
}

export type TherapistProviderTypeFilter = "provider_org" | "solo_provider";

export interface DiscoverableTherapistSearchFilters {
  query?: string;
  specialty?: string;
  language?: string;
  sessionMode?: SessionMode;
  providerType?: TherapistProviderTypeFilter;
  city?: string;
  limit?: number;
  offset?: number;
}

export interface TherapistProfilePatch {
  fullName?: string;
  bio?: string | null;
  specialties?: string[];
  languages?: string[];
  sessionMode?: SessionMode;
  city?: string | null;
  location?: string | null;
  isActive?: boolean;
}

type TherapistRow = Omit<Therapist, "specialties" | "languages"> & {
  specialties: string[] | string | null;
  languages: string[] | string | null;
};

type DiscoverableTherapistRow = TherapistRow & {
  organizationName: string;
  organizationType: OrganizationType;
  organizationKind: OrganizationKind;
};

type SuggestionCandidate = {
  type: TherapistSuggestionKind;
  label: string;
  value: string;
  providerName?: string;
};

const PROVIDER_ORG_TYPES: OrganizationType[] = ["clinic", "solo"];
const DEFAULT_DISCOVERY_LIMIT = 100;
const DEFAULT_SUGGESTION_LIMIT = 8;
const MAX_SUGGESTION_POOL = 50;

function getExecutor(trx?: Knex.Transaction) {
  return trx ?? getDb();
}

function toTherapistRow(therapist: Therapist): TherapistRow {
  return {
    ...therapist,
    specialties: JSON.stringify(therapist.specialties),
    languages: JSON.stringify(therapist.languages),
  };
}

function toTherapistPatchRow(patch: TherapistProfilePatch) {
  return {
    ...patch,
    ...(patch.specialties !== undefined
      ? { specialties: JSON.stringify(patch.specialties) }
      : {}),
    ...(patch.languages !== undefined
      ? { languages: JSON.stringify(patch.languages) }
      : {}),
  };
}

function parseJsonStringArray(value: TherapistRow["specialties"]): string[] {
  if (Array.isArray(value)) {
    return value;
  }

  if (typeof value === "string") {
    const parsed = JSON.parse(value) as unknown;
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  }

  return [];
}

function toTherapist(row: TherapistRow): Therapist {
  return {
    ...row,
    specialties: parseJsonStringArray(row.specialties),
    languages: parseJsonStringArray(row.languages),
    city: row.city ?? null,
    location: row.location ?? null,
  };
}

function toDiscoverableTherapist(
  row: DiscoverableTherapistRow,
): DiscoverableTherapistRecord {
  const therapist = toTherapist(row);

  return {
    ...therapist,
    organizationName: row.organizationName,
    organizationType: row.organizationType,
    organizationKind: row.organizationKind,
  };
}

function normalizeSearchValue(value: string) {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

function escapeLike(value: string) {
  return value.replace(/[\\%_]/g, (character) => `\\${character}`);
}

function addJsonbArrayTextSearch(
  builder: Knex.QueryBuilder,
  tableAlias: string,
  columnName: "specialties" | "languages",
  normalizedQuery: string,
) {
  builder.orWhereRaw(
    `EXISTS (
      SELECT 1
      FROM jsonb_array_elements_text(??.??) AS item(value)
      WHERE lower(item.value) LIKE ? ESCAPE '\\'
    )`,
    [tableAlias, columnName, `%${escapeLike(normalizedQuery)}%`],
  );
}

function applySessionModeFilter(
  query: Knex.QueryBuilder,
  sessionMode: SessionMode,
) {
  if (sessionMode === "hybrid") {
    query.where("therapist.sessionMode", "hybrid");
    return;
  }

  query.whereIn("therapist.sessionMode", [sessionMode, "hybrid"]);
}

function applySearchFilters(
  query: Knex.QueryBuilder,
  filters: DiscoverableTherapistSearchFilters = {},
) {
  const normalizedQuery = filters.query
    ? normalizeSearchValue(filters.query)
    : "";
  const normalizedSpecialty = filters.specialty
    ? normalizeSearchValue(filters.specialty)
    : "";
  const normalizedLanguage = filters.language
    ? normalizeSearchValue(filters.language)
    : "";
  const normalizedCity = filters.city ? normalizeSearchValue(filters.city) : "";

  if (normalizedQuery) {
    query.andWhere((builder) => {
      builder
        .whereRaw(`lower(therapist."fullName") LIKE ? ESCAPE '\\'`, [
          `%${escapeLike(normalizedQuery)}%`,
        ])
        .orWhereRaw(`lower(organization."name") LIKE ? ESCAPE '\\'`, [
          `%${escapeLike(normalizedQuery)}%`,
        ])
        .orWhereRaw(
          `lower(coalesce(therapist."city", '')) LIKE ? ESCAPE '\\'`,
          [`%${escapeLike(normalizedQuery)}%`],
        )
        .orWhereRaw(
          `lower(coalesce(therapist."location", '')) LIKE ? ESCAPE '\\'`,
          [`%${escapeLike(normalizedQuery)}%`],
        );

      addJsonbArrayTextSearch(
        builder,
        "therapist",
        "specialties",
        normalizedQuery,
      );
      addJsonbArrayTextSearch(
        builder,
        "therapist",
        "languages",
        normalizedQuery,
      );
    });
  }

  if (normalizedSpecialty) {
    query.andWhereRaw(
      `EXISTS (
        SELECT 1
        FROM jsonb_array_elements_text(therapist."specialties") AS specialty(value)
        WHERE lower(specialty.value) = ?
      )`,
      [normalizedSpecialty],
    );
  }

  if (normalizedLanguage) {
    query.andWhereRaw(
      `EXISTS (
        SELECT 1
        FROM jsonb_array_elements_text(therapist."languages") AS language(value)
        WHERE lower(language.value) = ?
      )`,
      [normalizedLanguage],
    );
  }

  if (filters.sessionMode) {
    applySessionModeFilter(query, filters.sessionMode);
  }

  if (filters.providerType) {
    query.andWhere("organization.kind", filters.providerType);
  }

  if (normalizedCity) {
    query.andWhere((builder) => {
      builder
        .whereRaw(`lower(coalesce(therapist."city", '')) = ?`, [normalizedCity])
        .orWhereRaw(
          `lower(coalesce(therapist."location", '')) LIKE ? ESCAPE '\\'`,
          [`%${escapeLike(normalizedCity)}%`],
        );
    });
  }
}

function createDiscoverableTherapistBaseQuery(db: Knex | Knex.Transaction) {
  return db("Therapist as therapist")
    .join("Organization as organization", "organization.id", "therapist.orgId")
    .where("therapist.isActive", true)
    .whereIn("organization.type", PROVIDER_ORG_TYPES)
    .select(
      "therapist.id",
      "therapist.orgId",
      "therapist.membershipId",
      "therapist.fullName",
      "therapist.bio",
      "therapist.specialties",
      "therapist.languages",
      "therapist.sessionMode",
      "therapist.city",
      "therapist.location",
      "therapist.isActive",
      "therapist.createdAt",
      "therapist.updatedAt",
      "organization.name as organizationName",
      "organization.type as organizationType",
      "organization.kind as organizationKind",
    );
}

function scoreSuggestion(
  candidate: SuggestionCandidate,
  normalizedQuery: string,
) {
  const normalizedLabel = normalizeSearchValue(candidate.label);

  if (normalizedLabel === normalizedQuery) return 0;
  if (normalizedLabel.startsWith(normalizedQuery)) return 1;
  if (normalizedLabel.includes(normalizedQuery)) return 2;
  return 3;
}

export async function createTherapist(
  therapist: Therapist,
  trx?: Knex.Transaction,
): Promise<Therapist> {
  const db = getExecutor(trx);
  await db<TherapistRow>("Therapist").insert(toTherapistRow(therapist));
  return therapist;
}

export async function getTherapistById(
  orgId: string,
  therapistId: string,
  trx?: Knex.Transaction,
): Promise<Therapist | null> {
  const db = getExecutor(trx);
  const row =
    (await scopedToOrg<TherapistRow>(db, "Therapist", orgId)
      .andWhere({ id: therapistId })
      .first()) ?? null;

  return row ? toTherapist(row) : null;
}

export async function getTherapistByMembershipId(
  orgId: string,
  membershipId: string,
  trx?: Knex.Transaction,
): Promise<Therapist | null> {
  const db = getExecutor(trx);
  const row =
    (await scopedToOrg<TherapistRow>(db, "Therapist", orgId)
      .andWhere({ membershipId })
      .first()) ?? null;

  return row ? toTherapist(row) : null;
}

export async function listTherapistsByOrg(
  orgId: string,
  trx?: Knex.Transaction,
): Promise<Therapist[]> {
  const db = getExecutor(trx);
  const rows = await scopedToOrg<TherapistRow>(db, "Therapist", orgId).orderBy(
    "fullName",
    "asc",
  );

  return rows.map(toTherapist);
}

export async function countDiscoverableTherapistsAcrossProviderOrgs(
  filters: DiscoverableTherapistSearchFilters = {},
  trx?: Knex.Transaction,
): Promise<number> {
  const db = getExecutor(trx);
  const query = db("Therapist as therapist")
    .join("Organization as organization", "organization.id", "therapist.orgId")
    .where("therapist.isActive", true)
    .whereIn("organization.type", PROVIDER_ORG_TYPES);

  applySearchFilters(query, filters);

  const result = await query
    .count<{ count: string | number }[]>({ count: "*" })
    .first();
  return Number(result?.count ?? 0);
}

export async function listDiscoverableTherapistsAcrossProviderOrgs(
  filters: DiscoverableTherapistSearchFilters = {},
  trx?: Knex.Transaction,
): Promise<DiscoverableTherapistRecord[]> {
  const db = getExecutor(trx);
  const query = createDiscoverableTherapistBaseQuery(db);

  applySearchFilters(query, filters);

  const rows = await query
    .orderBy("therapist.fullName", "asc")
    .limit(filters.limit ?? DEFAULT_DISCOVERY_LIMIT)
    .offset(filters.offset ?? 0);

  return (rows as DiscoverableTherapistRow[])
    .map(toDiscoverableTherapist)
    .filter((therapist) =>
      isProviderOrganizationType(therapist.organizationType),
    );
}

export async function listTherapistSuggestions(
  query: string,
  limit = DEFAULT_SUGGESTION_LIMIT,
  trx?: Knex.Transaction,
): Promise<TherapistSuggestionRecord[]> {
  const normalizedQuery = normalizeSearchValue(query);

  if (!normalizedQuery) {
    return [];
  }

  const therapistRows = await listDiscoverableTherapistsAcrossProviderOrgs(
    {
      query: normalizedQuery,
      limit: MAX_SUGGESTION_POOL,
    },
    trx,
  );

  const candidates: SuggestionCandidate[] = [];

  for (const therapist of therapistRows) {
    candidates.push({
      type: "therapist",
      label: therapist.fullName,
      value: therapist.fullName,
      providerName: therapist.organizationName,
    });

    candidates.push({
      type: "provider",
      label: therapist.organizationName,
      value: therapist.organizationName,
    });

    if (therapist.city) {
      candidates.push({
        type: "city",
        label: therapist.city,
        value: therapist.city,
      });
    }

    for (const specialty of therapist.specialties) {
      candidates.push({
        type: "specialty",
        label: specialty,
        value: specialty,
      });
    }

    for (const language of therapist.languages) {
      candidates.push({
        type: "language",
        label: language,
        value: language,
      });
    }
  }

  const unique = new Map<string, SuggestionCandidate>();

  for (const candidate of candidates) {
    const normalizedLabel = normalizeSearchValue(candidate.label);

    if (!normalizedLabel.includes(normalizedQuery)) {
      continue;
    }

    const key = `${candidate.type}:${normalizedLabel}`;

    if (!unique.has(key)) {
      unique.set(key, candidate);
    }
  }

  return Array.from(unique.values())
    .sort((left, right) => {
      const scoreDelta =
        scoreSuggestion(left, normalizedQuery) -
        scoreSuggestion(right, normalizedQuery);

      if (scoreDelta !== 0) {
        return scoreDelta;
      }

      const typeDelta = left.type.localeCompare(right.type);

      if (typeDelta !== 0) {
        return typeDelta;
      }

      return left.label.localeCompare(right.label);
    })
    .slice(0, limit)
    .map((candidate, index) => ({
      id: `${candidate.type}:${normalizeSearchValue(candidate.label)}:${index}`,
      ...candidate,
    }));
}

export async function updateTherapist(
  orgId: string,
  therapistId: string,
  patch: TherapistProfilePatch,
  trx?: Knex.Transaction,
): Promise<Therapist | null> {
  const db = getExecutor(trx);

  await scopedToOrg<TherapistRow>(db, "Therapist", orgId)
    .andWhere({ id: therapistId })
    .update({
      ...toTherapistPatchRow(patch),
      updatedAt: new Date(),
    });

  return getTherapistById(orgId, therapistId, trx);
}