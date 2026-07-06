import type {
  Expense,
  Invitation,
  MessagePreview,
  Payment,
  User,
  UserBalance,
} from "./types";

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`/api${path}`, {
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options,
  });
  if (!res.ok) {
    let detail = res.statusText;
    try {
      const body = await res.json();
      detail = body.detail || detail;
    } catch {
      /* ignore */
    }
    throw new Error(detail);
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

async function upload<T>(path: string, file: File): Promise<T> {
  const form = new FormData();
  form.append("file", file);
  const res = await fetch(`/api${path}`, { method: "POST", body: form });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).detail || res.statusText);
  return res.json() as Promise<T>;
}

export const api = {
  // Users
  listUsers: () => request<User[]>("/users"),
  createUser: (data: { name: string; phone: string; upi_id?: string }) =>
    request<User>("/users", { method: "POST", body: JSON.stringify(data) }),
  updateUser: (id: number, data: Partial<User>) =>
    request<User>(`/users/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  deleteUser: (id: number) => request<void>(`/users/${id}`, { method: "DELETE" }),

  // Expenses
  listExpenses: () => request<Expense[]>("/expenses"),
  createExpense: (data: {
    description: string;
    amount: number;
    payer_id: number;
    participant_ids?: number[];
    shares?: { user_id: number; amount: number }[];
    notes?: string;
  }) => request<Expense>("/expenses", { method: "POST", body: JSON.stringify(data) }),
  uploadInvoice: (id: number, file: File) => upload<Expense>(`/expenses/${id}/invoice`, file),
  deleteExpense: (id: number) => request<void>(`/expenses/${id}`, { method: "DELETE" }),

  // Payments
  listPayments: (shareId: number) => request<Payment[]>(`/payments?share_id=${shareId}`),
  createPayment: (data: {
    share_id: number;
    amount?: number;
    method?: string;
    upi_ref?: string;
  }) => request<Payment>("/payments", { method: "POST", body: JSON.stringify(data) }),
  uploadProof: (id: number, file: File) => upload<Payment>(`/payments/${id}/proof`, file),
  confirmPayment: (id: number) => request<Payment>(`/payments/${id}/confirm`, { method: "POST" }),

  // Balances
  balance: (userId: number) => request<UserBalance>(`/balances/${userId}`),
  allBalances: () => request<UserBalance[]>("/balances"),

  // Invitations
  listInvitations: () => request<Invitation[]>("/invitations"),
  createInvitation: (data: { name: string; phone: string; upi_id?: string }) =>
    request<Invitation>("/invitations", { method: "POST", body: JSON.stringify(data) }),
  deleteInvitation: (id: number) => request<void>(`/invitations/${id}`, { method: "DELETE" }),

  // Messages
  notifyExpense: (expenseId: number) =>
    request<MessagePreview[]>(`/messages/notify-expense/${expenseId}`, { method: "POST" }),
  notifyShare: (shareId: number) =>
    request<MessagePreview>(`/messages/notify-share?share_id=${shareId}`, { method: "POST" }),
};
