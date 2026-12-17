import { handleAnalyzeWorkloadPost } from "@/lib/cost-engine/analyze-route-handler";

export async function POST(request: Request) {
  return handleAnalyzeWorkloadPost(request);
}
