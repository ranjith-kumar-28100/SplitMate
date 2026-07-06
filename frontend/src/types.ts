export interface User {
  id: number;
  name: string;
  phone: string;
  upi_id: string | null;
  status: string;
  created_at: string;
}

export interface Share {
  id: number;
  user_id: number;
  user_name: string;
  amount: number;
  settled: boolean;
  payments: Payment[];
}

export interface Expense {
  id: number;
  description: string;
  amount: number;
  payer_id: number;
  payer_name: string;
  invoice_url: string | null;
  notes: string | null;
  created_at: string;
  shares: Share[];
}

export interface Payment {
  id: number;
  share_id: number;
  amount: number;
  method: string;
  upi_ref: string | null;
  proof_url: string | null;
  status: string;
  created_at: string;
}

export interface BalanceEntry {
  user_id: number;
  user_name: string;
  net: number;
}

export interface UserBalance {
  user_id: number;
  user_name: string;
  total_paid: number;
  total_share: number;
  you_are_owed: number;
  you_owe: number;
  net: number;
  breakdown: BalanceEntry[];
}

export interface Invitation {
  id: number;
  name: string;
  phone: string;
  status: string;
  created_at: string;
  accept_url: string;
  whatsapp_url: string;
}

export interface MessagePreview {
  to_name: string;
  to_phone: string;
  body: string;
  whatsapp_url: string;
  sent: boolean;
}
