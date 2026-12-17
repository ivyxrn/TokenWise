import { handleCreateReportPost } from "@/lib/reports/reports-route-handler";

export async function POST(request: Request) {
  return handleCreateReportPost(request);
}
