export function money(n: number): string {
  return `₹${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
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
