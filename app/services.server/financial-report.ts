import dayjs from "dayjs";
import customParseFormat from "dayjs/plugin/customParseFormat";
import utc from "dayjs/plugin/utc";

import { db } from "~/integrations/prisma.server";
import { summarizeFinancials } from "~/lib/financial-summary";
import { Responses } from "~/lib/responses.server";

dayjs.extend(customParseFormat);
dayjs.extend(utc);

const DATE_FORMAT = "YYYY-MM-DD";

/** Year to date, in the server's clock. Links into the report pass the user's local range instead. */
function defaultRange() {
  return { start: dayjs().startOf("year").format(DATE_FORMAT), end: dayjs().format(DATE_FORMAT) };
}

export const FinancialReportService = {
  /** Reads `start`/`end` (YYYY-MM-DD) from the URL, defaulting to year to date. Throws a 400 for an invalid range. */
  parseRange(url: URL) {
    const fallback = defaultRange();
    const param = (name: string) => url.searchParams.get(name)?.trim() || null;
    const start = param("start") ?? fallback.start;
    const end = param("end") ?? fallback.end;

    const isDate = (value: string) => dayjs.utc(value, DATE_FORMAT, true).isValid();
    if (!isDate(start) || !isDate(end) || start > end) {
      throw Responses.badRequest({ message: "Invalid date range" });
    }
    return { start, end };
  },

  async summarize(orgId: string, { start, end }: { start: string; end: string }) {
    // UTC bounds, matching how transaction dates are stored.
    const gte = dayjs.utc(start).startOf("day").toDate();
    const lte = dayjs.utc(end).endOf("day").toDate();

    const transactions = await db.transaction.findMany({
      where: { orgId, voidedAt: null, date: { gte, lte } },
      select: {
        amountInCents: true,
        accountId: true,
        account: { select: { code: true, description: true } },
        categoryId: true,
        category: { select: { name: true } },
      },
    });

    const summary = summarizeFinancials(
      transactions.map((t) => ({
        amountInCents: t.amountInCents,
        accountId: t.accountId,
        accountCode: t.account.code,
        accountDescription: t.account.description,
        categoryId: t.categoryId,
        categoryName: t.category?.name ?? null,
      })),
    );
    return { summary, transactionCount: transactions.length };
  },
};
