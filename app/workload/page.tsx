import type { Metadata } from "next";
import { WorkloadWorkspace } from "@/features/workload/workload-workspace";

export const metadata: Metadata = {
  title: "Configure Workloads",
  description:
    "Configure your AI workloads, models, token volumes, and optimization assumptions.",
};

export default function WorkloadPage() {
  return <WorkloadWorkspace />;
}
