import { handleManageReportSharePost } from "@/lib/reports/report-share-route-handler";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  return handleManageReportSharePost(request, id);
}
