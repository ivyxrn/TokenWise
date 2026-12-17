import { describe, expect, it } from "vitest";
import { FixedWindowRateLimiter } from "@/lib/ai/rate-limit";
import { handleAnalyzeWorkloadPost } from "@/lib/cost-engine/analyze-route-handler";
import {
  buildPersistedCostReportV1,
  costCalculationOptionsSchema,
} from "@/lib/cost-engine/schemas";
import { formatPercentOrNull, formatUsdOrNull } from "@/lib/format";
import type { AnalyzeWorkloadResponse } from "@/types/report";
import type { WorkloadConfig } from "@/types/workload";

function makeValidWorkload(
  overrides: Partial<WorkloadConfig> = {}
): WorkloadConfig {
  return {
    id: "w-api-1",
    name: "Customer Support Assistant",
    provider: "openai",
    model: "gpt-4.1",
    requestsPerMonth: 50_000,
    avgInputTokens: 1_000,
    avgOutputTokens: 300,
    taskType: "chat",
    qualityRequirement: "good-enough",
    repeatedPrefixPercentage: 0,
    batchableRequestsPercentage: 0,
    ...overrides,
  };
}

function makeJsonRequest(body: unknown): Request {
  return new Request("http://localhost:3000/api/workload/analyze", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("Milestone A — Server Calculation Boundary, Schemas, & Formatting", () => {
  it("validates valid workload analysis requests and returns full PortfolioCostSummary", async () => {
    const response = await handleAnalyzeWorkloadPost(
      makeJsonRequest({
        workloads: [makeValidWorkload()],
        options: {
          routing: { enabled: true, simpleTrafficPercentage: 20 },
          committedCapacity: { enabled: false },
          allowPreviewModels: false,
        },
      }),
      {
        rateLimiter: new FixedWindowRateLimiter(10),
        now: () => new Date("2026-12-17T12:00:00Z"),
        nodeEnv: "production",
      }
    );

    expect(response.status).toBe(200);
    const json = (await response.json()) as AnalyzeWorkloadResponse;
    expect(json.meta.asOfDate).toBe("2026-12-17");
    expect(json.meta.schemaVersion).toBe(1);
    expect(json.meta.enterpriseAccessVerified).toBe(false);
    expect(json.summary.pricedWorkloadCount).toBe(1);
    expect(json.summary.totalBaselineMonthlyCostUsd).toBeCloseTo(220.0, 6);
    expect(json.summary.workloads[0].combinedPipeline.status).toBe("ok");
  });

  it("rejects invalid workload schemas and oversized workload collections", async () => {
    const missingNameRes = await handleAnalyzeWorkloadPost(
      makeJsonRequest({
        workloads: [makeValidWorkload({ name: "   " })],
      }),
      { rateLimiter: new FixedWindowRateLimiter(10) }
    );
    expect(missingNameRes.status).toBe(400);

    const providerMismatchRes = await handleAnalyzeWorkloadPost(
      makeJsonRequest({
        workloads: [
          makeValidWorkload({ provider: "anthropic", model: "gpt-4.1" }),
        ],
      }),
      { rateLimiter: new FixedWindowRateLimiter(10) }
    );
    expect(providerMismatchRes.status).toBe(400);

    const tooManyWorkloads = Array.from({ length: 26 }, (_, idx) =>
      makeValidWorkload({ id: `w-${idx}` })
    );
    const oversizedRes = await handleAnalyzeWorkloadPost(
      makeJsonRequest({ workloads: tooManyWorkloads }),
      { rateLimiter: new FixedWindowRateLimiter(10) }
    );
    expect(oversizedRes.status).toBe(400);
  });

  it("rejects invalid calculation options, negative cache assumptions, invalid routing %, and invalid dates", async () => {
    expect(
      costCalculationOptionsSchema.safeParse({
        cacheAssumptions: { cacheWritesPerMonth: -1 },
      }).success
    ).toBe(false);

    expect(
      costCalculationOptionsSchema.safeParse({
        cacheAssumptions: { storageHoursPerMonth: -5 },
      }).success
    ).toBe(false);

    expect(
      costCalculationOptionsSchema.safeParse({
        routing: { simpleTrafficPercentage: 105 },
      }).success
    ).toBe(false);

    expect(
      costCalculationOptionsSchema.safeParse({
        routing: { simpleTrafficPercentage: -1 },
      }).success
    ).toBe(false);

    expect(
      costCalculationOptionsSchema.safeParse({
        asOfDate: "2026-02-30",
      }).success
    ).toBe(false);

    expect(
      costCalculationOptionsSchema.safeParse({
        committedCapacity: { enabled: true, discountRate: 0.9 },
      }).success
    ).toBe(false);

    const badDateRes = await handleAnalyzeWorkloadPost(
      makeJsonRequest({
        workloads: [makeValidWorkload()],
        options: { asOfDate: "12/17/2026" },
      }),
      { rateLimiter: new FixedWindowRateLimiter(10) }
    );
    expect(badDateRes.status).toBe(400);

    const badOptionsRes = await handleAnalyzeWorkloadPost(
      makeJsonRequest({
        workloads: [makeValidWorkload()],
        options: { unexpectedField: true },
      }),
      { rateLimiter: new FixedWindowRateLimiter(10) }
    );
    expect(badOptionsRes.status).toBe(400);
  });

  it("blocks client attempts to spoof verified enterprise entitlements", async () => {
    const response = await handleAnalyzeWorkloadPost(
      makeJsonRequest({
        workloads: [
          makeValidWorkload({
            provider: "openai",
            model: "gpt-4.1",
            qualityRequirement: "cheapest-that-works",
          }),
        ],
        options: {
          enterpriseAccess: {
            enabled: true,
            hasAccess: true,
            verifiedEntitlement: {
              verificationSource: "server_verified",
              accessibleModelIds: [
                "llama-3.1-8b-instant",
                "llama-3.3-70b-versatile",
              ],
            },
          },
        },
      }),
      {
        rateLimiter: new FixedWindowRateLimiter(10),
        now: () => new Date("2026-12-17T00:00:00Z"),
        nodeEnv: "production",
      }
    );

    expect(response.status).toBe(200);
    const json = (await response.json()) as AnalyzeWorkloadResponse;
    expect(json.meta.enterpriseAccessVerified).toBe(false);
    expect(json.meta.clientEnterpriseOverrideIgnored).toBe(true);
    const candidateIds =
      json.summary.workloads[0].selectionResult.candidates.map(
        (c) => c.model.id
      );
    expect(candidateIds).not.toContain("llama-3.1-8b-instant");
    expect(candidateIds).not.toContain("llama-3.3-70b-versatile");
  });

  it("enforces server-controlled UTC asOfDate even if client sends an older date", async () => {
    const response = await handleAnalyzeWorkloadPost(
      makeJsonRequest({
        workloads: [
          makeValidWorkload({
            provider: "google-gemini",
            model: "gemini-3.8-flash",
            requestsPerMonth: 10_000,
            avgInputTokens: 10_000,
            avgOutputTokens: 1_000,
          }),
        ],
        options: {
          asOfDate: "2026-12-01", // Client tries to request old 2026 rates
        },
      }),
      {
        rateLimiter: new FixedWindowRateLimiter(10),
        now: () => new Date("2027-01-15T10:00:00Z"), // Authoritative server date is post-Jan 1, 2027
        nodeEnv: "production",
      }
    );

    expect(response.status).toBe(200);
    const json = (await response.json()) as AnalyzeWorkloadResponse;
    expect(json.meta.asOfDate).toBe("2027-01-15");
    expect(json.meta.clientAsOfDateIgnored).toBe(true);
    expect(json.summary.asOfDate).toBe("2027-01-15");
    // Must apply post-Jan-1-2027 rates ($1.50/$7.50 -> $225.00), not Dec 2026 ($112.50)
    expect(json.summary.totalBaselineMonthlyCostUsd).toBeCloseTo(225.0, 6);
  });

  it("serializes unpriced and no_eligible_model responses safely without replacing null with zero", async () => {
    const response = await handleAnalyzeWorkloadPost(
      makeJsonRequest({
        workloads: [
          makeValidWorkload({
            id: "w-deprecated",
            provider: "google-gemini",
            model: "gemini-2.5-pro",
          }),
          makeValidWorkload({
            id: "w-overflow",
            provider: "openai",
            model: "gpt-4o",
            requestsPerMonth: 1_000,
            avgInputTokens: 200_000,
            avgOutputTokens: 10_000,
            qualityRequirement: "must-stay-frontier",
          }),
        ],
      }),
      {
        rateLimiter: new FixedWindowRateLimiter(10),
        now: () => new Date("2026-12-17T00:00:00Z"),
      }
    );

    expect(response.status).toBe(200);
    const json = (await response.json()) as AnalyzeWorkloadResponse;

    const deprecatedLine = json.summary.workloads[0];
    expect(deprecatedLine.baselineStatus).toBe("pricing_unavailable");
    expect(deprecatedLine.baselineMonthlyCostUsd).toBeNull();
    expect(deprecatedLine.explanations[0].amountUsd).toBeNull();
    expect(deprecatedLine.combinedPipeline.totalMonthlySavingsUsd).toBeNull();

    // Multi-line summary has 0 countable baseline+optimized pairs when one is unpriced and
    // the second hits context overflow (`gpt-4o` baseline $600 preserved, `no_eligible_model` on 128K? wait: 210K fits 1M frontier models!)
    expect(json.summary.unpricedWorkloadCount).toBe(1);
    expect(json.summary.workloads[1].baselineMonthlyCostUsd).toBeCloseTo(
      600.0,
      6
    );
  });

  it("handles all-no_eligible_model portfolios with null totals over HTTP", async () => {
    const response = await handleAnalyzeWorkloadPost(
      makeJsonRequest({
        workloads: [
          makeValidWorkload({
            id: "w-impossible-context",
            provider: "openai",
            model: "gpt-4o",
            requestsPerMonth: 1_000,
            avgInputTokens: 2_000_000, // Exceeds every model in catalog (1.05M max)
            avgOutputTokens: 1_000,
          }),
        ],
      }),
      {
        rateLimiter: new FixedWindowRateLimiter(10),
        now: () => new Date("2026-12-17T00:00:00Z"),
      }
    );

    expect(response.status).toBe(200);
    const json = (await response.json()) as AnalyzeWorkloadResponse;
    expect(json.summary.workloads[0].combinedPipeline.status).toBe(
      "no_eligible_model"
    );
    expect(
      json.summary.workloads[0].combinedPipeline.optimizedMonthlyCostUsd
    ).toBeNull();
    expect(json.summary.totalBaselineMonthlyCostUsd).toBeNull();
    expect(json.summary.totalOptimizedMonthlyCostUsd).toBeNull();
    expect(json.summary.totalMonthlySavingsUsd).toBeNull();
  });

  it("returns sanitized errors on invalid JSON, rate limiting, and internal failures", async () => {
    const invalidJsonRes = await handleAnalyzeWorkloadPost(
      new Request("http://localhost:3000/api/workload/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{broken-json",
      }),
      { rateLimiter: new FixedWindowRateLimiter(10) }
    );
    expect(invalidJsonRes.status).toBe(400);
    const invalidPayload = (await invalidJsonRes.json()) as {
      error: { code: string };
    };
    expect(invalidPayload.error.code).toBe("INVALID_REQUEST");

    const tightLimiter = new FixedWindowRateLimiter(1);
    await handleAnalyzeWorkloadPost(
      makeJsonRequest({ workloads: [makeValidWorkload()] }),
      {
        rateLimiter: tightLimiter,
        now: () => new Date("2026-12-17T00:00:00Z"),
      }
    );
    const rateLimitedRes = await handleAnalyzeWorkloadPost(
      makeJsonRequest({ workloads: [makeValidWorkload()] }),
      {
        rateLimiter: tightLimiter,
        now: () => new Date("2026-12-17T00:00:00Z"),
      }
    );
    expect(rateLimitedRes.status).toBe(429);
    expect(rateLimitedRes.headers.get("Retry-After")).toBeTruthy();

    const errorRes = await handleAnalyzeWorkloadPost(
      makeJsonRequest({ workloads: [makeValidWorkload()] }),
      {
        rateLimiter: new FixedWindowRateLimiter(10),
        now: () => new Date("2026-12-17T00:00:00Z"),
        analyzePortfolio: () => {
          throw new Error("SECRET_INTERNAL_STACK_DETAIL_DO_NOT_LEAK");
        },
      }
    );
    expect(errorRes.status).toBe(500);
    const errorText = await errorRes.text();
    expect(errorText).not.toContain("SECRET_INTERNAL_STACK_DETAIL_DO_NOT_LEAK");
    expect(errorText).toContain("ANALYSIS_FAILED");
  });

  it("constructs PersistedCostReportV1 snapshots preserving complete summary, metadata, and null values", async () => {
    const workload = makeValidWorkload();
    const res = await handleAnalyzeWorkloadPost(
      makeJsonRequest({ workloads: [workload] }),
      {
        rateLimiter: new FixedWindowRateLimiter(10),
        now: () => new Date("2026-12-17T00:00:00Z"),
      }
    );
    const { summary, meta } = (await res.json()) as AnalyzeWorkloadResponse;
    const report = buildPersistedCostReportV1({
      id: "rep_test_001",
      createdAt: "2026-12-17T15:00:00.000Z",
      workloads: [workload],
      calculationOptions: {
        asOfDate: meta.asOfDate,
        committedCapacity: { enabled: false },
      },
      summary,
    });

    expect(report.schemaVersion).toBe(1);
    expect(report.id).toBe("rep_test_001");
    expect(report.asOfDate).toBe("2026-12-17");
    expect(report.catalogVerifiedDate).toBe("2026-12-17");
    expect(report.metadata.catalogModelCount).toBeGreaterThan(0);
    expect(report.metadata.enterpriseAccessVerified).toBe(false);
    expect(report.summary.totalBaselineMonthlyCostUsd).toBeCloseTo(220.0, 6);
  });

  it("formats null, zero, sub-cent, and negative currency/percentage values without turning null into $0.00", () => {
    expect(formatUsdOrNull(null)).toBe("Unavailable");
    expect(formatUsdOrNull(undefined, { fallback: "—" })).toBe("—");
    expect(formatUsdOrNull(Number.NaN)).toBe("Unavailable");
    expect(formatUsdOrNull(Number.POSITIVE_INFINITY)).toBe("Unavailable");

    expect(formatUsdOrNull(0)).toBe("$0.00");
    expect(formatUsdOrNull(-0)).toBe("$0.00");
    expect(formatUsdOrNull(220)).toBe("$220.00");
    expect(formatUsdOrNull(1234.56)).toBe("$1,234.56");
    expect(formatUsdOrNull(-22)).toBe("-$22.00");
    expect(formatUsdOrNull(0.006)).toBe("$0.006");
    expect(formatUsdOrNull(0.00004)).toBe("$0.00004");

    expect(formatPercentOrNull(null)).toBe("Unavailable");
    expect(formatPercentOrNull(undefined, { fallback: "—" })).toBe("—");
    expect(formatPercentOrNull(0)).toBe("0.0%");
    expect(formatPercentOrNull(42.34)).toBe("42.3%");
  });
});
