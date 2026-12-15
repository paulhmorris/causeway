import { type LoaderFunctionArgs } from "react-router";

import { db } from "~/integrations/prisma.server";
import { summaryToCsv } from "~/lib/financial-summary";
import { handleLoaderError } from "~/lib/responses.server";
import { FinancialReportService } from "~/services.server/financial-report";
import { SessionService } from "~/services.server/session";

export async function loader(args: LoaderFunctionArgs) {
  const admin = await SessionService.requireAdmin(args);
  const orgId = await SessionService.requireOrgId(args);
  const range = FinancialReportService.parseRange(new URL(args.request.url));

  try {
    const { summary } = await FinancialReportService.summarize(orgId, range);
    const org = await db.organization.findUnique({ where: { id: orgId }, select: { name: true } });
    const filename = `${org?.name ?? "causeway"}-financial-summary-${range.start}-to-${range.end}.csv`;
    return new Response(summaryToCsv(summary, range), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename.replace(/[^\w.\- ]/g, "")}"`,
      },
    });
  } catch (e) {
    handleLoaderError(e, { request: args.request, userId: admin.id, orgId });
  }
}
