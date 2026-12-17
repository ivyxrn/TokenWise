import { z } from "zod";
import {
  createWorkloadDraft,
  qualityRequirementSchema,
  workloadProviderSchema,
  workloadTaskCategorySchema,
  type WorkloadDraft,
} from "@/features/workload/schemas";

export const WORKLOAD_STORAGE_KEY = "tokenwise.workloads.v1";

const storedDraftSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  provider: z.union([workloadProviderSchema, z.literal("")]),
  model: z.string(),
  requestsPerMonth: z.string(),
  avgInputTokens: z.string(),
  avgOutputTokens: z.string(),
  taskType: z.union([workloadTaskCategorySchema, z.literal("")]),
  qualityRequirement: z.union([qualityRequirementSchema, z.literal("")]),
  repeatedPrefixPercentage: z.string(),
  batchableRequestsPercentage: z.string(),
});

const storedPayloadSchema = z.object({
  version: z.literal(1),
  activeWorkloadId: z.string().min(1),
  workloads: z.array(storedDraftSchema).min(1),
});

export interface StoredWorkloadState {
  activeWorkloadId: string;
  workloads: WorkloadDraft[];
}

export const DEFAULT_WORKLOAD_STATE: StoredWorkloadState = {
  activeWorkloadId: "initial-workload-1",
  workloads: [createWorkloadDraft(1, { id: "initial-workload-1" })],
};

export function loadWorkloadsFromStorage(
  storage?: Pick<Storage, "getItem">
): StoredWorkloadState | null {
  const target =
    storage ?? (typeof window !== "undefined" ? window.localStorage : null);
  if (!target) {
    return null;
  }

  try {
    const raw = target.getItem(WORKLOAD_STORAGE_KEY);
    if (!raw) {
      return null;
    }

    const parsedJson: unknown = JSON.parse(raw);
    const result = storedPayloadSchema.safeParse(parsedJson);
    if (!result.success) {
      return null;
    }

    const workloads: WorkloadDraft[] = result.data.workloads;
    const hasActive = workloads.some(
      (item) => item.id === result.data.activeWorkloadId
    );

    return {
      activeWorkloadId: hasActive
        ? result.data.activeWorkloadId
        : workloads[0].id,
      workloads,
    };
  } catch {
    return null;
  }
}

export function saveWorkloadsToStorage(
  state: StoredWorkloadState,
  storage?: Pick<Storage, "setItem">
): void {
  const target =
    storage ?? (typeof window !== "undefined" ? window.localStorage : null);
  if (!target || state.workloads.length === 0) {
    return;
  }

  try {
    const payload = {
      version: 1 as const,
      activeWorkloadId: state.activeWorkloadId,
      workloads: state.workloads,
    };
    target.setItem(WORKLOAD_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota or private-browsing write failures cleanly.
  }
}

export function clearWorkloadsStorage(
  storage?: Pick<Storage, "removeItem">
): void {
  const target =
    storage ?? (typeof window !== "undefined" ? window.localStorage : null);
  if (!target) {
    return;
  }

  try {
    target.removeItem(WORKLOAD_STORAGE_KEY);
  } catch {
    // Ignore storage access errors cleanly.
  }
}

// Reactive client store helpers for useSyncExternalStore (SSR-safe)
const listeners = new Set<() => void>();
let cachedRaw: string | null | undefined = undefined;
let cachedState: StoredWorkloadState = DEFAULT_WORKLOAD_STATE;

function emitChange() {
  for (const listener of listeners) {
    listener();
  }
}

export function subscribeWorkloadStore(listener: () => void): () => void {
  listeners.add(listener);

  if (typeof window === "undefined") {
    return () => {
      listeners.delete(listener);
    };
  }

  const handleStorage = (event: StorageEvent) => {
    if (event.key === WORKLOAD_STORAGE_KEY || event.key === null) {
      cachedRaw = undefined;
      emitChange();
    }
  };

  window.addEventListener("storage", handleStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", handleStorage);
  };
}

export function getWorkloadStoreSnapshot(): StoredWorkloadState {
  if (typeof window === "undefined") {
    return DEFAULT_WORKLOAD_STATE;
  }

  try {
    const raw = window.localStorage.getItem(WORKLOAD_STORAGE_KEY);
    if (raw === cachedRaw) {
      return cachedState;
    }

    cachedRaw = raw;
    if (!raw) {
      cachedState = DEFAULT_WORKLOAD_STATE;
      return cachedState;
    }

    const parsed = loadWorkloadsFromStorage(window.localStorage);
    cachedState = parsed ?? DEFAULT_WORKLOAD_STATE;
    return cachedState;
  } catch {
    return cachedState;
  }
}

export function getWorkloadServerSnapshot(): StoredWorkloadState {
  return DEFAULT_WORKLOAD_STATE;
}

export function updateWorkloadStore(
  updater: (prev: StoredWorkloadState) => StoredWorkloadState
): void {
  const prev = getWorkloadStoreSnapshot();
  const next = updater(prev);
  if (next.workloads.length === 0) {
    return;
  }

  cachedState = next;
  if (typeof window !== "undefined") {
    try {
      const serialized = JSON.stringify({
        version: 1 as const,
        activeWorkloadId: next.activeWorkloadId,
        workloads: next.workloads,
      });
      window.localStorage.setItem(WORKLOAD_STORAGE_KEY, serialized);
      cachedRaw = serialized;
    } catch {
      // Keep in-memory state even if storage write is blocked.
    }
  }
  emitChange();
}
