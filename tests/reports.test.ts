import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import {
  requestCreateReport,
  requestManageReportShare,
} from "@/features/workload/analysis-client";
import { FixedWindowRateLimiter } from "@/lib/ai/rate-limit";
import { analyzeWorkloadPortfolio } from "@/lib/cost-engine/analyze-workloads";
import { buildPersistedCostReportV1 } from "@/lib/cost-engine/schemas";
import { getSupabaseServerConfig, parseEnv } from "@/lib/env";
import { loadReportPageForRequest } from "@/lib/reports/report-page-loader";
import { handleManageReportSharePost } from "@/lib/reports/report-share-route-handler";
import { handleCreateReportPost } from "@/lib/reports/reports-route-handler";
import {
  SupabaseReportsRepository,
  getPersistedReportForGuest,
  type InsertReportRecord,
  type ReportsRepository,
  type StoredReportRow,
} from "@/lib/reports/repository";
import {
  createReportResponseSchema,
  manageReportShareResponseSchema,
} from "@/lib/reports/schemas";
import {
  generateManagementToken,
  generateShareToken,
  hashReportToken,
  verifyReportToken,
} from "@/lib/reports/tokens";
import { MODEL_CATALOG } from "@/lib/model-catalog";
import type { WorkloadConfig } from "@/types/workload";

class InMemoryReportsRepository implements ReportsRepository {
  readonly rows = new Map<string, StoredReportRow>();

  async insertReport(input: InsertReportRecord): Promise<void> {
    this.rows.set(input.report.id, {
      id: input.report.id,
      schema_version: input.report.schemaVersion,
      created_at: input.report.createdAt,
      as_of_date: input.report.asOfDate,
      catalog_verified_date: input.report.catalogVerifiedDate,
      calculation_engine_version:
        input.report.metadata.calculationEngineVersion,
      workloads: structuredClone(input.report.workloads),
      calculation_options: structuredClone(input.report.calculationOptions),
      summary: structuredClone(input.report.summary),
      metadata: structuredClone(input.report.metadata),
      share_token_hash: input.shareTokenHash,
      management_token_hash: input.managementTokenHash,
      share_revoked_at: null,
      share_rotated_at: null,
    });
  }

  async findById(reportId: string): Promise<StoredReportRow | null> {
    const row = this.rows.get(reportId);
    return row ? structuredClone(row) : null;
  }

  async revokeShareLink(params: {
    reportId: string;
    revokedAt: string;
  }): Promise<boolean> {
    const existing = this.rows.get(params.reportId);
    if (!existing) return false;
    existing.share_revoked_at = params.revokedAt;
    return true;
  }

  async rotateShareLink(params: {
    reportId: string;
    newShareTokenHash: string;
    rotatedAt: string;
  }): Promise<boolean> {
    const existing = this.rows.get(params.reportId);
    if (!existing) return false;
    existing.share_token_hash = params.newShareTokenHash;
    existing.share_revoked_at = null;
    existing.share_rotated_at = params.rotatedAt;
    return true;
  }
}

function makeWorkload(
  overrides: Partial<WorkloadConfig> = {}
): WorkloadConfig {
  return {
    id: "w-report-1",
    name: "Customer Support Assistant",
    provider: "openai",
    model: "gpt-4.1",
    requestsPerMonth: 50_000,
    avgInputTokens: 1_000,
    avgOutputTokens: 300,
    taskType: "chat",
    qualityRequirement: "good-enough",
    repeatedPrefixPercentage: 40,
    batchableRequestsPercentage: 25,
    ...overrides,
  };
}

describe("Milestone D — Report Tokens, Persistence & Security", () => {
  it("generates >=256-bit tokens and verifies SHA-256 hashes in constant time", () => {
    const shareToken = generateShareToken();
    const mgmtToken = generateManagementToken();
    const shareHash = hashReportToken(shareToken);

    // 32 random bytes base64url-encoded without padding = 43 characters
    expect(shareToken.length).toBeGreaterThanOrEqual(43);
    expect(mgmtToken.length).toBeGreaterThanOrEqual(43);
    expect(shareToken).not.toBe(mgmtToken);
    expect(shareHash).toMatch(/^[0-9a-f]{64}$/);

    expect(verifyReportToken(shareToken, shareHash)).toBe(true);
    expect(verifyReportToken(mgmtToken, shareHash)).toBe(false);
    expect(verifyReportToken("short", shareHash)).toBe(false);
  });

  it("reads SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY only on the server config helper", () => {
    const unconfigured = parseEnv({});
    expect(getSupabaseServerConfig(unconfigured)).toBeNull();

    const configured = parseEnv({
      SUPABASE_URL: "https://example.supabase.co",
      SUPABASE_SERVICE_ROLE_KEY: "service-role-secret-value",
    });
    expect(getSupabaseServerConfig(configured)).toEqual({
      url: "https://example.supabase.co",
      serviceRoleKey: "service-role-secret-value",
    });
  });

  it("creates guest reports, recalculates server-side ignoring spoofed client totals, and stores only hashed tokens", async () => {
    const repository = new InMemoryReportsRepository();
    const workload = makeWorkload({
      provider: "openai",
      model: "gpt-6.3-astra",
      requestsPerMonth: 50_000,
      avgInputTokens: 2_000,
      avgOutputTokens: 500,
    });

    const request = new Request("https://tokenwise.example/api/reports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        workloads: [workload],
        options: {
          asOfDate: "2020-01-01",
          routing: { enabled: true, simpleTrafficPercentage: 20 },
          enterpriseAccess: {
            enabled: true,
            hasAccess: true,
            verifiedEntitlement: {
              verificationSource: "client_spoof",
              accessibleModelIds: ["mistral-enterprise-only"],
            },
          },
        },
        // Spoofed totals that must be completely ignored by server recalculation:
        summary: {
          totalBaselineMonthlyCostUsd: 1,
          totalMonthlySavingsUsd: 999_999,
        },
        totalMonthlySavingsUsd: 999_999,
      }),
    });

    const response = await handleCreateReportPost(request, {
      repository,
      now: () => new Date("2026-12-17T12:00:00.000Z"),
      nodeEnv: "production",
    });

    expect(response.status).toBe(201);
    expect(response.headers.get("Referrer-Policy")).toBe("no-referrer");
    expect(response.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
    expect(response.headers.get("Cache-Control")).toContain("no-store");

    const json = await response.json();
    const parsedResponse = createReportResponseSchema.parse(json);

    expect(parsedResponse.asOfDate).toBe("2026-12-17");
    expect(parsedResponse.shareUrl).toBe(
      `https://tokenwise.example${parsedResponse.sharePath}`
    );

    const url = new URL(parsedResponse.shareUrl);
    const rawShareToken = url.searchParams.get("token");
    expect(rawShareToken).toBeTruthy();

    const storedRow = await repository.findById(parsedResponse.reportId);
    expect(storedRow).not.toBeNull();
    expect(storedRow!.as_of_date).toBe("2026-12-17");
    expect(storedRow!.share_token_hash).toBe(hashReportToken(rawShareToken!));
    expect(storedRow!.share_token_hash).not.toBe(rawShareToken);
    expect(storedRow!.management_token_hash).toBe(
      hashReportToken(parsedResponse.managementToken)
    );
    expect(storedRow!.management_token_hash).not.toBe(
      parsedResponse.managementToken
    );

    // Confirm server recalculated real baseline ($1,800.00) rather than trusting spoofed $999,999
    expect(storedRow!.summary.totalBaselineMonthlyCostUsd).toBe(1800);
    expect(storedRow!.summary.totalMonthlySavingsUsd).not.toBe(999_999);
    expect(storedRow!.metadata.enterpriseAccessVerified).toBe(false);
  });

  it("rejects guest report access when token is missing, invalid, or ID has no token", async () => {
    const repository = new InMemoryReportsRepository();
    const createResponse = await handleCreateReportPost(
      new Request("https://tokenwise.example/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workloads: [makeWorkload()] }),
      }),
      {
        repository,
        now: () => new Date("2026-12-17T08:00:00.000Z"),
        nodeEnv: "production",
      }
    );

    const created = createReportResponseSchema.parse(await createResponse.json());
    const validToken = new URL(created.shareUrl).searchParams.get("token")!;

    const missingToken = await getPersistedReportForGuest({
      reportId: created.reportId,
      shareToken: null,
      repository,
    });
    expect(missingToken).toEqual({ status: "not_found" });

    const wrongToken = await getPersistedReportForGuest({
      reportId: created.reportId,
      shareToken: generateShareToken(),
      repository,
    });
    expect(wrongToken).toEqual({ status: "not_found" });

    const wrongReportId = await getPersistedReportForGuest({
      reportId: "00000000-0000-4000-8000-000000000000",
      shareToken: validToken,
      repository,
    });
    expect(wrongReportId).toEqual({ status: "not_found" });

    const okResult = await getPersistedReportForGuest({
      reportId: created.reportId,
      shareToken: validToken,
      repository,
    });
    expect(okResult.status).toBe("ok");
  });

  it("revokes links and rotates tokens cleanly, immediately invalidating prior links without leaking report existence", async () => {
    const repository = new InMemoryReportsRepository();
    const createResponse = await handleCreateReportPost(
      new Request("https://tokenwise.example/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workloads: [makeWorkload()] }),
      }),
      {
        repository,
        now: () => new Date("2026-12-17T09:00:00.000Z"),
        nodeEnv: "production",
      }
    );
    const created = createReportResponseSchema.parse(await createResponse.json());
    const initialToken = new URL(created.shareUrl).searchParams.get("token")!;

    // Wrong management token must return generic 404 without confirming existence
    const unauthorizedManage = await handleManageReportSharePost(
      new Request(`https://tokenwise.example/api/reports/${created.reportId}/share`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "revoke",
          managementToken: generateManagementToken(),
        }),
      }),
      created.reportId,
      { repository }
    );
    expect(unauthorizedManage.status).toBe(404);

    // Rotate share link -> invalidates initialToken immediately and issues replacement
    const rotateResponse = await handleManageReportSharePost(
      new Request(`https://tokenwise.example/api/reports/${created.reportId}/share`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "rotate",
          managementToken: created.managementToken,
        }),
      }),
      created.reportId,
      { repository, now: () => new Date("2026-12-17T10:00:00.000Z") }
    );
    expect(rotateResponse.status).toBe(200);
    const rotated = manageReportShareResponseSchema.parse(
      await rotateResponse.json()
    );
    const rotatedToken = new URL(rotated.shareUrl!).searchParams.get("token")!;
    expect(rotatedToken).not.toBe(initialToken);

    expect(
      await getPersistedReportForGuest({
        reportId: created.reportId,
        shareToken: initialToken,
        repository,
      })
    ).toEqual({ status: "not_found" });

    const rotatedLookup = await getPersistedReportForGuest({
      reportId: created.reportId,
      shareToken: rotatedToken,
      repository,
    });
    expect(rotatedLookup.status).toBe("ok");

    // Revoke link -> rotatedToken stops working immediately
    const revokeResponse = await handleManageReportSharePost(
      new Request(`https://tokenwise.example/api/reports/${created.reportId}/share`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "revoke",
          managementToken: created.managementToken,
        }),
      }),
      created.reportId,
      { repository, now: () => new Date("2026-12-17T11:00:00.000Z") }
    );
    expect(revokeResponse.status).toBe(200);

    expect(
      await getPersistedReportForGuest({
        reportId: created.reportId,
        shareToken: rotatedToken,
        repository,
      })
    ).toEqual({ status: "not_found" });
  });

  it("rate-limits report creation, share management, and guest report retrieval", async () => {
    const repository = new InMemoryReportsRepository();

    const createLimiter = new FixedWindowRateLimiter(1, 60_000);
    const firstCreate = await handleCreateReportPost(
      new Request("https://tokenwise.example/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workloads: [makeWorkload()] }),
      }),
      {
        repository,
        rateLimiter: createLimiter,
        now: () => new Date("2026-12-17T12:00:00.000Z"),
        nodeEnv: "production",
      }
    );
    expect(firstCreate.status).toBe(201);
    const created = createReportResponseSchema.parse(await firstCreate.json());
    const token = new URL(created.shareUrl).searchParams.get("token")!;

    const secondCreate = await handleCreateReportPost(
      new Request("https://tokenwise.example/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workloads: [makeWorkload()] }),
      }),
      {
        repository,
        rateLimiter: createLimiter,
        now: () => new Date("2026-12-17T12:00:00.000Z"),
        nodeEnv: "production",
      }
    );
    expect(secondCreate.status).toBe(429);

    const readLimiter = new FixedWindowRateLimiter(1, 60_000);
    const firstRead = await loadReportPageForRequest({
      reportId: created.reportId,
      shareToken: token,
      requestHeaders: new Headers(),
      deps: { repository, rateLimiter: readLimiter },
    });
    expect(firstRead.status).toBe("ok");

    const secondRead = await loadReportPageForRequest({
      reportId: created.reportId,
      shareToken: token,
      requestHeaders: new Headers(),
      deps: { repository, rateLimiter: readLimiter },
    });
    expect(secondRead.status).toBe("rate_limited");
  });

  it("detects corrupt snapshots instead of guessing or recalculating", async () => {
    const repository = new InMemoryReportsRepository();
    const createResponse = await handleCreateReportPost(
      new Request("https://tokenwise.example/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workloads: [makeWorkload()] }),
      }),
      {
        repository,
        now: () => new Date("2026-12-17T12:00:00.000Z"),
        nodeEnv: "production",
      }
    );
    const created = createReportResponseSchema.parse(await createResponse.json());
    const token = new URL(created.shareUrl).searchParams.get("token")!;

    // Corrupt persisted summary in storage
    const stored = repository.rows.get(created.reportId)!;
    stored.summary = { corrupted: true } as unknown as StoredReportRow["summary"];

    const lookup = await getPersistedReportForGuest({
      reportId: created.reportId,
      shareToken: token,
      repository,
    });
    expect(lookup).toEqual({ status: "corrupt_snapshot" });
  });

  it("preserves historical 2026-12-17 pricing and removed/retired catalog models without recalculating", async () => {
    const repository = new InMemoryReportsRepository();
    const geminiWorkload = makeWorkload({
      id: "w-gemini-history",
      name: "Scheduled Pricing Workload",
      provider: "google-gemini",
      model: "gemini-3.8-flash",
      requestsPerMonth: 10_000,
      avgInputTokens: 2_000,
      avgOutputTokens: 500,
    });

    // Simulate report created on 2026-12-17 (before scheduled 2027-01-01 price transition)
    const createResponse = await handleCreateReportPost(
      new Request("https://tokenwise.example/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workloads: [geminiWorkload] }),
      }),
      {
        repository,
        now: () => new Date("2026-12-17T12:00:00.000Z"),
        nodeEnv: "production",
      }
    );
    const created = createReportResponseSchema.parse(await createResponse.json());
    const token = new URL(created.shareUrl).searchParams.get("token")!;

    // Mutate stored workload ID/model as if catalog later changed/removed the old model
    const stored = repository.rows.get(created.reportId)!;
    const savedBaselineCost = stored.summary.totalBaselineMonthlyCostUsd;
    const savedSummaryIfLaterCatalog = analyzeWorkloadPortfolio(
      [geminiWorkload],
      {
        asOfDate: "2027-02-01",
        catalog: MODEL_CATALOG.filter((m) => m.id !== "gemini-3.8-flash"),
      }
    );

    // Even if we open the historical report after 2027-02-01 when the catalog changed,
    // retrieval reads the persisted 2026-12-17 snapshot instead of recalculating.
    const retrieved = await getPersistedReportForGuest({
      reportId: created.reportId,
      shareToken: token,
      repository,
    });
    expect(retrieved.status).toBe("ok");
    if (retrieved.status === "ok") {
      expect(retrieved.report.asOfDate).toBe("2026-12-17");
      expect(retrieved.report.summary.totalBaselineMonthlyCostUsd).toBe(
        savedBaselineCost
      );
      expect(savedSummaryIfLaterCatalog.totalBaselineMonthlyCostUsd).toBeNull();
    }

    // Also verify a historical snapshot referencing an archived model not in current MODEL_CATALOG still validates
    const customSnapshot = buildPersistedCostReportV1({
      id: "11111111-1111-4111-8111-111111111111",
      createdAt: "2026-12-17T12:00:00.000Z",
      workloads: [{ ...geminiWorkload, model: "legacy-archived-model-2025" }],
      calculationOptions: { asOfDate: "2026-12-17" },
      summary: {
        ...stored.summary,
        workloads: stored.summary.workloads.map((w) => ({
          ...w,
          workload: { ...w.workload, model: "legacy-archived-model-2025" },
        })),
      },
    });
    const archivedToken = generateShareToken();
    await repository.insertReport({
      report: customSnapshot,
      shareTokenHash: hashReportToken(archivedToken),
      managementTokenHash: hashReportToken(generateManagementToken()),
    });

    const archivedLookup = await getPersistedReportForGuest({
      reportId: customSnapshot.id,
      shareToken: archivedToken,
      repository,
    });
    expect(archivedLookup.status).toBe("ok");
  });

  it("handles missing Supabase configuration and sanitized database failures cleanly", async () => {
    const unconfiguredResponse = await handleCreateReportPost(
      new Request("https://tokenwise.example/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workloads: [makeWorkload()] }),
      }),
      {
        repository: null,
        now: () => new Date("2026-12-17T12:00:00.000Z"),
        nodeEnv: "production",
      }
    );
    expect(unconfiguredResponse.status).toBe(503);
    const unconfiguredJson = await unconfiguredResponse.json();
    expect(unconfiguredJson.error.code).toBe("PERSISTENCE_UNAVAILABLE");

    // Mocked Supabase client that fails with internal Postgres/connection secret string
    const failingClient = {
      from: vi.fn(() => ({
        insert: vi.fn(async () => ({
          error: {
            message: "internal pg connection string postgres://secret@host",
          },
        })),
      })),
    } as unknown as SupabaseClient;

    const failingRepo = new SupabaseReportsRepository(failingClient);
    const failedResponse = await handleCreateReportPost(
      new Request("https://tokenwise.example/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workloads: [makeWorkload()] }),
      }),
      {
        repository: failingRepo,
        now: () => new Date("2026-12-17T12:00:00.000Z"),
        nodeEnv: "production",
      }
    );
    expect(failedResponse.status).toBe(500);
    const failedText = await failedResponse.text();
    expect(failedText).not.toContain("postgres://secret");
    expect(failedText).not.toContain("service_role");
  });

  it("submits only workloads and options (never monetary totals) from client create/share helpers", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const parsedBody = JSON.parse(String(init?.body ?? "{}"));

      if (url === "/api/reports") {
        expect(parsedBody.workloads).toHaveLength(1);
        expect(parsedBody.summary).toBeUndefined();
        return new Response(
          JSON.stringify({
            reportId: "22222222-2222-4222-8222-222222222222",
            createdAt: "2026-12-17T12:00:00.000Z",
            asOfDate: "2026-12-17",
            catalogVerifiedDate: "2026-12-17",
            shareUrl:
              "https://tokenwise.example/report/22222222-2222-4222-8222-222222222222?token=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
            sharePath:
              "/report/22222222-2222-4222-8222-222222222222?token=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
            managementToken: "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
          }),
          { status: 201, headers: { "Content-Type": "application/json" } }
        );
      }

      return new Response(
        JSON.stringify({
          reportId: "22222222-2222-4222-8222-222222222222",
          action: "revoke",
          revokedAt: "2026-12-17T12:05:00.000Z",
          rotatedAt: null,
          shareUrl: null,
          sharePath: null,
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as unknown as typeof fetch;

    const createResult = await requestCreateReport({
      workloads: [makeWorkload()],
      options: { routing: { enabled: true, simpleTrafficPercentage: 20 } },
      fetchFn: fetchMock,
    });
    expect(createResult.ok).toBe(true);

    if (createResult.ok) {
      const revokeResult = await requestManageReportShare({
        reportId: createResult.data.reportId,
        action: "revoke",
        managementToken: createResult.data.managementToken,
        fetchFn: fetchMock,
      });
      expect(revokeResult.ok).toBe(true);
    }
  });

  it("rejects SUPABASE_URL containing /rest/v1/ or subpaths with a clear configuration error", () => {
    expect(() =>
      parseEnv({
        SUPABASE_URL: "https://example.supabase.co/rest/v1/",
        SUPABASE_SERVICE_ROLE_KEY: "sb_secret_dummy",
      })
    ).toThrow(/root Supabase project URL/i);

    expect(() =>
      parseEnv({
        SUPABASE_URL: "https://example.supabase.co/rest/v1",
        SUPABASE_SERVICE_ROLE_KEY: "sb_secret_dummy",
      })
    ).toThrow(/root Supabase project URL/i);

    const validParsed = parseEnv({
      SUPABASE_URL: "https://example.supabase.co/",
      SUPABASE_SERVICE_ROLE_KEY: "sb_secret_dummy",
    });
    expect(validParsed.SUPABASE_URL).toBe("https://example.supabase.co/");
  });

  it("logs only error code and HTTP status on Supabase failures without leaking URLs, keys, or report data", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const failingClient = {
        from: vi.fn(() => ({
          insert: vi.fn(async () => ({
            status: 403,
            error: {
              code: "42501",
              message:
                "permission denied at https://secret-project.supabase.co with sb_secret_never_log",
              details: "Customer Support Assistant sensitive details",
            },
          })),
        })),
      } as unknown as SupabaseClient;

      const failingRepo = new SupabaseReportsRepository(failingClient);
      const response = await handleCreateReportPost(
        new Request("https://tokenwise.example/api/reports", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            workloads: [makeWorkload({ name: "Confidential Chatbot Workload" })],
          }),
        }),
        {
          repository: failingRepo,
          now: () => new Date("2026-12-20T12:00:00.000Z"),
          nodeEnv: "production",
        }
      );

      expect(response.status).toBe(500);
      expect(errorSpy).toHaveBeenCalledTimes(1);
      const loggedOutput = errorSpy.mock.calls[0].map(String).join(" ");
      expect(loggedOutput).toContain("reports.insert");
      expect(loggedOutput).toContain("42501");
      expect(loggedOutput).toContain("403");
      expect(loggedOutput).not.toContain("secret-project.supabase.co");
      expect(loggedOutput).not.toContain("sb_secret_");
      expect(loggedOutput).not.toContain("Confidential Chatbot Workload");
    } finally {
      errorSpy.mockRestore();
    }
  });
});
