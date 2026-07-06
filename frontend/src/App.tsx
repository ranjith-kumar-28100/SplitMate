import { useCallback, useEffect, useState } from "react";
import { api } from "./api";
import type { Expense, Invitation, User } from "./types";
import { Dashboard } from "./components/Dashboard";
import { ExpensesView } from "./components/ExpensesView";
import { MembersView } from "./components/MembersView";

type Tab = "dashboard" | "expenses" | "members";

export function App() {
  const [tab, setTab] = useState<Tab>("dashboard");
  const [users, setUsers] = useState<User[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [currentUserId, setCurrentUserId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  }, []);

  const refresh = useCallback(async () => {
    try {
      const [u, e, i] = await Promise.all([
        api.listUsers(),
        api.listExpenses(),
        api.listInvitations(),
      ]);
      setUsers(u);
      setExpenses(e);
      setInvitations(i);
      setCurrentUserId((prev) => prev ?? (u.length ? u[0].id : null));
      setError(null);
    } catch (err) {
      setError((err as Error).message || "Failed to reach the server");
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // Auto-refresh so newly-joined invitees show up without a manual reload.
  useEffect(() => {
    const t = setInterval(refresh, 15000);
    return () => clearInterval(t);
  }, [refresh]);

  const currentUser = users.find((u) => u.id === currentUserId) || null;

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <div className="logo">💸</div>
          <div>
            <h1>SplitMate</h1>
            <p>Split expenses with friends · settle over WhatsApp</p>
          </div>
        </div>
        <div className="whoami">
          <span>Viewing as</span>
          <select
            value={currentUserId ?? ""}
            onChange={(e) => setCurrentUserId(Number(e.target.value))}
          >
            {users.length === 0 && <option value="">No members yet</option>}
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </select>
        </div>
      </header>

      <nav className="tabs">
        <button className={tab === "dashboard" ? "active" : ""} onClick={() => setTab("dashboard")}>
          Dashboard
        </button>
        <button className={tab === "expenses" ? "active" : ""} onClick={() => setTab("expenses")}>
          Expenses
        </button>
        <button className={tab === "members" ? "active" : ""} onClick={() => setTab("members")}>
          Members
        </button>
      </nav>

      {error && <div className="error-banner">⚠️ {error}</div>}

      {tab === "dashboard" && (
        <Dashboard currentUser={currentUser} onError={setError} />
      )}
      {tab === "expenses" && (
        <ExpensesView
          users={users}
          expenses={expenses}
          currentUser={currentUser}
          onChange={refresh}
          onError={setError}
          showToast={showToast}
        />
      )}
      {tab === "members" && (
        <MembersView
          users={users}
          invitations={invitations}
          onChange={refresh}
          onError={setError}
          showToast={showToast}
        />
      )}

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
