import type { Metadata } from "next";
import { WorkloadPlaceholder } from "@/features/workload/workload-placeholder";

export const metadata: Metadata = {
  title: "Workload Intake",
  description:
    "Configure or describe your LLM workload to model token costs and optimization opportunities.",
};

export default function WorkloadPage() {
  return <WorkloadPlaceholder />;
}
