import type {
  CostCalculationOptions,
  PortfolioCostSummary,
} from "@/types/cost-engine";
import type { WorkloadConfig } from "@/types/workload";

export const REPORT_SCHEMA_VERSION = 1 as const;
export const MODEL_CATALOG_VERIFIED_DATE = "2026-12-17";
export const COST_ENGINE_VERSION = "1.0.0";

/**
 * Serializable calculation options saved inside persisted reports
 * (excludes runtime catalog injection and Node environment flags).
 */
export type SerializableCostCalculationOptions = Omit<
  CostCalculationOptions,
  "catalog" | "nodeEnv"
>;

export interface PersistedReportMetadata {
  /** Authoritative catalog verification date used when this report was computed. */
  catalogVerifiedDate: string;
  /** Number of catalog model entries evaluated when generating this snapshot. */
  catalogModelCount: number;
  /** Server-enforced effective pricing date (YYYY-MM-DD). */
  asOfDate: string;
  /** Calculation engine version that produced this snapshot. */
  calculationEngineVersion: string;
  /** Whether server-verified enterprise entitlements were active (`false` until auth/entitlements exist). */
  enterpriseAccessVerified: boolean;
}

/**
 * Versioned immutable report snapshot contract (Milestone A contract only;
 * database persistence to Supabase will be implemented in Milestone D).
 */
export interface PersistedCostReportV1 {
  id: string;
  schemaVersion: typeof REPORT_SCHEMA_VERSION;
  createdAt: string;
  asOfDate: string;
  catalogVerifiedDate: string;
  workloads: readonly WorkloadConfig[];
  calculationOptions: SerializableCostCalculationOptions;
  summary: PortfolioCostSummary;
  metadata: PersistedReportMetadata;
}

export interface AnalyzeWorkloadResponse {
  summary: PortfolioCostSummary;
  meta: {
    asOfDate: string;
    catalogVerifiedDate: string;
    schemaVersion: typeof REPORT_SCHEMA_VERSION;
    calculationEngineVersion: string;
    enterpriseAccessVerified: boolean;
    clientAsOfDateIgnored: boolean;
    clientEnterpriseOverrideIgnored: boolean;
  };
}
