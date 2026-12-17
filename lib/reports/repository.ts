import type { SupabaseClient } from "@supabase/supabase-js";
import { persistedCostReportV1Schema, reportIdSchema } from "@/lib/reports/schemas";
import { createSupabaseAdminClient } from "@/lib/reports/supabase-admin";
import { verifyReportToken } from "@/lib/reports/tokens";
import type {
  PersistedCostReportV1,
  PersistedReportMetadata,
  SerializableCostCalculationOptions,
} from "@/types/report";
import type { PortfolioCostSummary } from "@/types/cost-engine";
import type { WorkloadConfig } from "@/types/workload";

export interface StoredReportRow {
  id: string;
  schema_version: number;
  created_at: string;
  as_of_date: string;
  catalog_verified_date: string;
  calculation_engine_version: string;
  workloads: readonly WorkloadConfig[];
  calculation_options: SerializableCostCalculationOptions;
  summary: PortfolioCostSummary;
  metadata: PersistedReportMetadata;
  share_token_hash: string;
  management_token_hash: string;
  share_revoked_at: string | null;
  share_rotated_at: string | null;
}

export interface InsertReportRecord {
  report: PersistedCostReportV1;
  shareTokenHash: string;
  managementTokenHash: string;
}

export interface ReportsRepository {
  insertReport(input: InsertReportRecord): Promise<void>;
  findById(reportId: string): Promise<StoredReportRow | null>;
  revokeShareLink(params: { reportId: string; revokedAt: string }): Promise<boolean>;
  rotateShareLink(params: {
    reportId: string;
    newShareTokenHash: string;
    rotatedAt: string;
  }): Promise<boolean>;
}

const REPORT_SELECT_COLUMNS = [
  "id",
  "schema_version",
  "created_at",
  "as_of_date",
  "catalog_verified_date",
  "calculation_engine_version",
  "workloads",
  "calculation_options",
  "summary",
  "metadata",
  "share_token_hash",
  "management_token_hash",
  "share_revoked_at",
  "share_rotated_at",
].join(", ");

export class SupabaseReportsRepository implements ReportsRepository {
  constructor(private readonly client: SupabaseClient) {}

  async insertReport(input: InsertReportRecord): Promise<void> {
    const { report, shareTokenHash, managementTokenHash } = input;
    const validated = persistedCostReportV1Schema.safeParse(report);
    if (!validated.success) {
      throw new Error("Refused to persist invalid report snapshot.");
    }

    const { error } = await this.client.from("reports").insert({
      id: report.id,
      schema_version: report.schemaVersion,
      created_at: report.createdAt,
      as_of_date: report.asOfDate,
      catalog_verified_date: report.catalogVerifiedDate,
      calculation_engine_version: report.metadata.calculationEngineVersion,
      workloads: report.workloads,
      calculation_options: report.calculationOptions,
      summary: report.summary,
      metadata: report.metadata,
      share_token_hash: shareTokenHash,
      management_token_hash: managementTokenHash,
    });

    if (error) {
      throw new Error("Database insert failed.");
    }
  }

  async findById(reportId: string): Promise<StoredReportRow | null> {
    const parsedId = reportIdSchema.safeParse(reportId);
    if (!parsedId.success) {
      return null;
    }

    const { data, error } = await this.client
      .from("reports")
      .select(REPORT_SELECT_COLUMNS)
      .eq("id", parsedId.data)
      .maybeSingle();

    if (error) {
      throw new Error("Database lookup failed.");
    }

    return (data as StoredReportRow | null) ?? null;
  }

  async revokeShareLink(params: {
    reportId: string;
    revokedAt: string;
  }): Promise<boolean> {
    const parsedId = reportIdSchema.safeParse(params.reportId);
    if (!parsedId.success) {
      return false;
    }

    const { data, error } = await this.client
      .from("reports")
      .update({
        share_revoked_at: params.revokedAt,
      })
      .eq("id", parsedId.data)
      .select("id")
      .maybeSingle();

    if (error) {
      throw new Error("Database revocation failed.");
    }

    return Boolean(data);
  }

  async rotateShareLink(params: {
    reportId: string;
    newShareTokenHash: string;
    rotatedAt: string;
  }): Promise<boolean> {
    const parsedId = reportIdSchema.safeParse(params.reportId);
    if (!parsedId.success) {
      return false;
    }

    const { data, error } = await this.client
      .from("reports")
      .update({
        share_token_hash: params.newShareTokenHash,
        share_revoked_at: null,
        share_rotated_at: params.rotatedAt,
      })
      .eq("id", parsedId.data)
      .select("id")
      .maybeSingle();

    if (error) {
      throw new Error("Database share rotation failed.");
    }

    return Boolean(data);
  }
}

export function getDefaultReportsRepository(): ReportsRepository | null {
  const client = createSupabaseAdminClient();
  if (!client) {
    return null;
  }
  return new SupabaseReportsRepository(client);
}

export type GuestReportLookupResult =
  | {
      status: "ok";
      report: PersistedCostReportV1;
    }
  | {
      status: "not_found";
    }
  | {
      status: "corrupt_snapshot";
    }
  | {
      status: "unavailable";
    };

/**
 * Retrieves and validates a persisted report for a guest bearer share token.
 * Missing ID, missing token, wrong token, or revoked token all map identically
 * to `not_found` so existence of private reports is never leaked.
 */
export async function getPersistedReportForGuest(params: {
  reportId: string;
  shareToken: string | null | undefined;
  repository?: ReportsRepository | null;
}): Promise<GuestReportLookupResult> {
  const parsedId = reportIdSchema.safeParse(params.reportId);
  if (!parsedId.success) {
    return { status: "not_found" };
  }

  if (!params.shareToken) {
    return { status: "not_found" };
  }

  const repository =
    params.repository === undefined
      ? getDefaultReportsRepository()
      : params.repository;

  if (!repository) {
    return { status: "unavailable" };
  }

  let row: StoredReportRow | null;
  try {
    row = await repository.findById(parsedId.data);
  } catch {
    return { status: "unavailable" };
  }

  if (!row) {
    return { status: "not_found" };
  }

  if (row.share_revoked_at !== null) {
    return { status: "not_found" };
  }

  if (!verifyReportToken(params.shareToken, row.share_token_hash)) {
    return { status: "not_found" };
  }

  const candidateSnapshot: unknown = {
    id: row.id,
    schemaVersion: row.schema_version,
    createdAt: row.created_at,
    asOfDate: row.as_of_date,
    catalogVerifiedDate: row.catalog_verified_date,
    workloads: row.workloads,
    calculationOptions: row.calculation_options,
    summary: row.summary,
    metadata: row.metadata,
  };

  const validated = persistedCostReportV1Schema.safeParse(candidateSnapshot);
  if (!validated.success) {
    return { status: "corrupt_snapshot" };
  }

  return {
    status: "ok",
    report: validated.data,
  };
}
