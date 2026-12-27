import type { Expense, Payment, Share } from "./types";

/** "₹3,700", "₹856.10", "-₹290": paise only when there are any. */
export function money(n: number): string {
  const rounded = Math.round(n * 100) / 100;
  const digits = Number.isInteger(rounded) ? 0 : 2;
  return rounded.toLocaleString("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export interface OpenItem {
  expense: Expense;
  share: Share;
  /** "pay": you owe this one. "get": it is owed to you. */
  direction: "pay" | "get";
  pending: Payment | undefined;
}

export function pendingPayment(share: Share): Payment | undefined {
  return share.payments.find((p) => p.status === "pending");
}

/** Every unsettled share between two people, in either direction. */
export function openItems(expenses: Expense[], me: number, other: number): OpenItem[] {
  return expenses.flatMap((expense) =>
    expense.shares.flatMap((share): OpenItem[] => {
      if (share.settled) return [];
      const pending = pendingPayment(share);
      if (expense.payer_id === other && share.user_id === me)
        return [{ expense, share, direction: "pay", pending }];
      if (expense.payer_id === me && share.user_id === other)
        return [{ expense, share, direction: "get", pending }];
      return [];
    })
  );
}

export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0];
}

/** Digits only — mirrors the backend's wa.me phone normalization. */
export function normalizePhone(phone: string): string {
  return phone.replace(/\D/g, "");
}

export function initials(name: string): string {
  return name
    .split(" ")
    .map((p) => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

/**
 * Open a WhatsApp click-to-chat URL, returning whether a tab was opened.
 *
 * Browsers block `window.open()` that isn't called synchronously inside a user
 * gesture (e.g. after an `await`). Callers that need to open WhatsApp after an
 * async call should open a blank tab *synchronously* on click and hand the
 * reference in via `target`; we then just redirect it here.
 */
export function openWhatsApp(url: string, target?: Window | null): boolean {
  const win = target && !target.closed ? target : window.open("", "_blank");
  if (!win) return false;
  // Sever the opener link so the WhatsApp page can't reach back into ours.
  try {
    win.opener = null;
  } catch {
    /* cross-origin: ignore */
  }
  win.location.href = url;
  return true;
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}
