import { NextRequest, NextResponse } from "next/server";

import { screeningServerLog } from "@/lib/logging/screeningServerLog";
import { processReportJobs } from "@/lib/reportJobs/processReportJobs";

export const dynamic = "force-dynamic";

/**
 * Cron обработки очереди ReportJob. Auth: Bearer CRON_SECRET.
 */
export async function GET(
  req: NextRequest
): Promise<NextResponse<{ ok: true; processed: number } | { error: string }>> {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) {
    screeningServerLog("report_job_cron", "missing_secret", {});
    return NextResponse.json({ error: "Cron not configured" }, { status: 503 });
  }

  const auth = req.headers.get("authorization")?.trim() ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (token !== secret) {
    screeningServerLog("report_job_cron", "unauthorized", {});
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const startedAt = Date.now();
  const processed = await processReportJobs(5);
  screeningServerLog("report_job_cron", "finished", {
    durationMs: Date.now() - startedAt,
    processed,
  });
  return NextResponse.json({ ok: true, processed });
}

export function POST(): NextResponse<{ error: string }> {
  return NextResponse.json({ error: "Method Not Allowed" }, { status: 405 });
}
