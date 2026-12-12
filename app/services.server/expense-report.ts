import { ReimbursementRequestStatus } from "@prisma/client";
import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";

import { createLogger } from "~/integrations/logger.server";
import { db } from "~/integrations/prisma.server";
import type { ExpenseLine } from "~/lib/expense-report";
import { TransactionService } from "~/services.server/transaction";

dayjs.extend(utc);

const logger = createLogger("ExpenseReportService");

export type ExpenseReportSummary = { created: number; totalInCents: number };

/** A rejected report whose message is safe to show the submitter. */
export class ExpenseReportError extends Error {}

export const ExpenseReportService = {
  /**
   * Submit an expense report as a batch of reimbursement requests — one per
   * line — in a single database transaction, so the report is all-or-nothing.
   *
   * Accounts, receipts and payment methods must belong to the org; members are
   * further limited to their own accounts and receipts, matching what the form offers.
   */
  async submit({
    lines,
    userId,
    orgId,
    isMember,
  }: {
    lines: Array<ExpenseLine>;
    userId: string;
    orgId: string;
    isMember: boolean;
  }) {
    if (lines.length === 0) {
      throw new ExpenseReportError("An expense report needs at least one line.");
    }

    const accountIds = [...new Set(lines.map((l) => l.accountId))];
    const ownedAccounts = await db.account.findMany({
      where: { id: { in: accountIds }, orgId, user: isMember ? { id: userId } : undefined },
      select: { id: true },
    });
    if (ownedAccounts.length !== accountIds.length) {
      throw new ExpenseReportError("One or more accounts are not available to you.");
    }

    const receiptIds = [...new Set(lines.flatMap((l) => l.receiptIds))];
    if (receiptIds.length > 0) {
      const ownedReceipts = await db.receipt.findMany({
        where: { id: { in: receiptIds }, orgId, userId: isMember ? userId : undefined },
        select: { id: true },
      });
      if (ownedReceipts.length !== receiptIds.length) {
        throw new ExpenseReportError("One or more receipts could not be found.");
      }
    }

    const methodIds = new Set((await TransactionService.getItemMethods(orgId)).map((m) => m.id));
    if (lines.some((l) => l.methodId === null || !methodIds.has(l.methodId))) {
      throw new ExpenseReportError("One or more payment methods are not valid.");
    }

    const created = await db.$transaction(
      lines.map((line) =>
        db.reimbursementRequest.create({
          data: {
            orgId,
            userId,
            status: ReimbursementRequestStatus.PENDING,
            date: dayjs.utc(line.date).startOf("day").toDate(),
            vendor: line.vendor.trim() || null,
            description: line.description.trim() || null,
            amountInCents: line.amountInCents,
            accountId: line.accountId,
            methodId: line.methodId!,
            receipts: line.receiptIds.length ? { connect: line.receiptIds.map((id) => ({ id })) } : undefined,
          },
          select: { id: true },
        }),
      ),
    );

    const summary: ExpenseReportSummary = {
      created: created.length,
      totalInCents: lines.reduce((total, line) => total + line.amountInCents, 0),
    };
    logger.info("Expense report submitted", { orgId, userId, ...summary });
    return summary;
  },
};
