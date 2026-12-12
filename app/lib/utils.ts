import { Contact } from "@prisma/client";
import { rankItem } from "@tanstack/match-sorter-utils";
import { FilterFn } from "@tanstack/react-table";
import { ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

import { ContactType } from "~/lib/constants";

const DEFAULT_REDIRECT = "/";

export type Prettify<T> = {
  [K in keyof T]: T[K];
} & {};

/**
 * This should be used any time the redirect path is user-provided
 * (Like the query string on our login/signup pages). This avoids
 * open-redirect vulnerabilities.
 * @param {string} to The redirect destination
 * @param {string} defaultRedirect The redirect to use if the to is unsafe.
 */
export function safeRedirect(
  to: FormDataEntryValue | string | null | undefined,
  defaultRedirect: string = DEFAULT_REDIRECT,
) {
  if (!to || typeof to !== "string") {
    return defaultRedirect;
  }

  // Browsers treat "/\" like "//", a protocol-relative URL to another host
  if (!to.startsWith("/") || to.startsWith("//") || to.startsWith("/\\")) {
    return defaultRedirect;
  }

  return to;
}

export function cn(...inputs: Array<ClassValue>) {
  return twMerge(clsx(inputs));
}

export function normalizeEnum(value: string) {
  const wordsToKeepLowercase = ["a", "an", "the", "and", "but", "or", "for", "of"];

  return value
    .split(/[_\s]+/)
    .map((word, index) => {
      if (index === 0 || !wordsToKeepLowercase.includes(word.toLowerCase())) {
        return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
      }
      return word.toLowerCase();
    })
    .join(" ");
}

export function getSearchParam(param: string, request: Request) {
  const url = new URL(request.url);
  return url.searchParams.get(param);
}
export function getAllSearchParams(param: string, request: Request) {
  const url = new URL(request.url);
  return url.searchParams.getAll(param);
}

export function formatCurrency(value: number, decimals?: 0 | 2) {
  const decimalPlaces = (decimals ?? value % 1 !== 0) ? 2 : 0;
  const formattedValue = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: decimalPlaces,
    maximumFractionDigits: decimalPlaces,
  }).format(value);

  return formattedValue;
}

/** Parse a typed dollar amount ("$1,234.5", "-40") to unsigned cents; null if it isn't an amount. */
export function parseDollarsToCents(value: string | null | undefined): number | null {
  const cleaned = value?.replace(/[$,\s]/g, "") ?? "";
  if (!/^-?(\d+(\.\d{0,2})?|\.\d{1,2})$/.test(cleaned)) return null;
  return Math.round(Math.abs(Number(cleaned)) * 100);
}

export function formatCentsAsDollars(value: number | null | undefined, decimals: 0 | 2 = 2) {
  if (!value) {
    return formatCurrency(0, decimals);
  }
  return formatCurrency(value / 100, decimals);
}

export function formatPhoneNumber(value: string) {
  const cleaned = `${value}`.replace(/\D/g, "");
  const match = /^(\d{3})(\d{3})(\d{4})$/.exec(cleaned);
  if (match) {
    return `(${match[1]}) ${match[2]}-${match[3]}`;
  }
  return null;
}

export function getToday() {
  const today = new Date();
  const dd = String(today.getDate()).padStart(2, "0");
  const mm = String(today.getMonth() + 1).padStart(2, "0"); // January is 0
  const yyyy = today.getFullYear();
  return `${yyyy}-${mm}-${dd}`;
}

export const fuzzyFilter: FilterFn<any> = (row, columnId, value, addMeta) => {
  // eslint-disable-next-line @typescript-eslint/no-unsafe-argument
  const itemRank = rankItem(row.getValue(columnId), value);
  addMeta({ itemRank });
  return itemRank.passed;
};

export function getInitials(contact: Contact) {
  return `${contact.firstName?.charAt(0) ?? ""}${contact.lastName?.charAt(0) ?? ""}`;
}

type NamedContact = {
  firstName: string | null;
  lastName: string | null;
  organizationName?: string | null;
  typeId?: number;
};

export function contactName(contact: NamedContact) {
  const orgName = contact.organizationName?.trim();
  if (contact.typeId === ContactType.Organization && orgName) {
    return orgName;
  }
  const personal = [contact.firstName, contact.lastName]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(" ");
  return personal || orgName || "";
}

/** Members receive anonymous gifts with the contact stripped, so they only ever see "Anonymous". */
export function transactionContactName(transaction: { isAnonymous: boolean; contact: NamedContact | null }) {
  if (!transaction.contact) {
    return transaction.isAnonymous ? "Anonymous" : "";
  }
  const name = contactName(transaction.contact);
  return transaction.isAnonymous ? `${name} (Anonymous)` : name;
}

export function isArray(value: unknown): value is Array<unknown> {
  return Array.isArray(value);
}

export function capitalize(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1).toLowerCase();
}
