import { handleParseWorkloadPost } from "@/lib/ai/parse-route-handler";

export async function POST(request: Request) {
  return handleParseWorkloadPost(request);
}
