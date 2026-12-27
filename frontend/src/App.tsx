import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "./api";
import type { Expense, Invitation, Share, User } from "./types";
import { firstName, openWhatsApp } from "./helpers";
import { AddExpenseModal } from "./components/AddExpenseModal";
import { Dashboard } from "./components/Dashboard";
import { ExpensesView } from "./components/ExpensesView";
import { MembersView } from "./components/MembersView";
import { PaymentModal } from "./components/PaymentModal";
import type { ShareActions } from "./components/ShareStatus";
import { Avatar, Icon, Modal, Toast, type ToastMessage } from "./components/ui";

const TABS = [
  { id: "home", label: "Home", icon: "home" },
  { id: "expenses", label: "Expenses", icon: "receipt" },
  { id: "members", label: "Members", icon: "people" },
] as const;
type Tab = (typeof TABS)[number]["id"];

const VIEWER_KEY = "splitmate.viewer";

function savedViewer(): number | null {
  try {
    return Number(localStorage.getItem(VIEWER_KEY)) || null;
  } catch {
    return null;
  }
}

interface Question {
  title: string;
  text: string;
  button: string;
  done: string;
  run: () => Promise<void>;
}

export function App() {
  const [tab, setTab] = useState<Tab>("home");
  const [users, setUsers] = useState<User[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [viewerId, setViewerId] = useState<number | null>(savedViewer);
  const [loaded, setLoaded] = useState(false);
  const [offline, setOffline] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [adding, setAdding] = useState(false);
  const [paying, setPaying] = useState<{ share: Share; expense: Expense } | null>(null);
  const [question, setQuestion] = useState<Question | null>(null);
  const toastTimer = useRef<number>();

  const showToast = useCallback((text: string, error = false) => {
    window.clearTimeout(toastTimer.current);
    setToast({ id: Date.now(), text, error });
    toastTimer.current = window.setTimeout(() => setToast(null), error ? 7000 : 3500);
  }, []);

  const refresh = useCallback(async () => {
    try {
      const [u, e, i] = await Promise.all([api.listUsers(), api.listExpenses(), api.listInvitations()]);
      setUsers(u);
      setExpenses(e);
      setInvitations(i);
      setLoaded(true);
      setOffline(null);
    } catch (err) {
      setOffline((err as Error).message || "No answer from the server");
    }
  }, []);

  // Auto-refresh so newly-joined invitees show up without a manual reload.
  useEffect(() => {
    refresh();
    const t = setInterval(refresh, 15000);
    return () => clearInterval(t);
  }, [refresh]);

  const viewer = users.find((u) => u.id === viewerId) ?? users[0] ?? null;

  function switchViewer(id: number) {
    setViewerId(id);
    try {
      localStorage.setItem(VIEWER_KEY, String(id));
    } catch {
      /* private mode: just don't remember it */
    }
  }

  const actions = useMemo<ShareActions>(
    () => ({
      pay: (expense, share) => setPaying({ expense, share }),
      remind: async (share) => {
        // Opened now, during the click, or the browser would block it.
        const tabRef = window.open("", "_blank");
        try {
          const preview = await api.notifyShare(share.id);
          if (preview.sent) {
            tabRef?.close();
            showToast(`Reminder sent to ${preview.to_name}.`);
          } else if (!openWhatsApp(preview.whatsapp_url, tabRef)) {
            showToast("Your browser blocked WhatsApp. Allow pop-ups for this site and try again.", true);
          }
        } catch (err) {
          tabRef?.close();
          showToast((err as Error).message, true);
        }
      },
      confirm: async (paymentId) => {
        try {
          await api.confirmPayment(paymentId);
          showToast("Confirmed. That share is settled.");
          refresh();
        } catch (err) {
          showToast((err as Error).message, true);
        }
      },
    }),
    [refresh, showToast]
  );

  const askDeleteExpense = (e: Expense) =>
    setQuestion({
      title: "Delete this expense?",
      text: `“${e.description}” and its payment records will be removed for everyone.`,
      button: "Delete expense",
      done: "Expense deleted.",
      run: () => api.deleteExpense(e.id),
    });

  const askRemoveUser = (u: User) =>
    setQuestion({
      title: `Remove ${firstName(u.name)}?`,
      text: `${u.name} leaves the group, and the expenses they paid for are deleted too.`,
      button: `Remove ${firstName(u.name)}`,
      done: `${u.name} removed.`,
      run: () => api.deleteUser(u.id),
    });

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <img src="/favicon.svg" alt="" width="36" height="36" />
          <h1>SplitMate</h1>
        </div>
        {viewer && (
          <label className="viewer">
            <span className="viewer-label">Viewing as</span>
            <Avatar id={viewer.id} name={viewer.name} />
            <select value={viewer.id} onChange={(e) => switchViewer(Number(e.target.value))}>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </label>
        )}
      </header>

      <nav className="nav" aria-label="Main">
        {TABS.map((t) => (
          <button key={t.id} aria-current={tab === t.id ? "page" : undefined} onClick={() => setTab(t.id)}>
            <Icon name={t.icon} />
            {t.label}
          </button>
        ))}
        <button className="nav-add" onClick={() => setAdding(true)} disabled={!viewer}>
          <Icon name="plus" />
          <span>
            Add<span className="wide-only"> expense</span>
          </span>
        </button>
      </nav>

      {offline && (
        <div className="banner" role="alert">
          <span>
            <b>Can't reach SplitMate's server.</b> {loaded ? "What you see may be out of date." : "Check that it's running."}
          </span>
          <button className="btn quiet" onClick={refresh}>
            Try again
          </button>
        </div>
      )}

      <main>
        {!loaded && !offline && <p className="empty">Loading…</p>}
        {loaded && !viewer && tab !== "members" && (
          <div className="card empty">
            <h2>Start your group</h2>
            <p>Add yourself first, then invite the friends you share costs with.</p>
            <button className="btn" onClick={() => setTab("members")}>
              Go to members
            </button>
          </div>
        )}
        {viewer && tab === "home" && (
          <Dashboard currentUser={viewer} expenses={expenses} actions={actions} onError={setOffline} />
        )}
        {viewer && tab === "expenses" && (
          <ExpensesView
            expenses={expenses}
            me={viewer.id}
            actions={actions}
            onAdd={() => setAdding(true)}
            onDelete={askDeleteExpense}
          />
        )}
        {loaded && tab === "members" && (
          <MembersView
            users={users}
            invitations={invitations}
            me={viewer?.id ?? null}
            onChange={refresh}
            onRemove={askRemoveUser}
            showToast={showToast}
          />
        )}
      </main>

      {adding && viewer && (
        <AddExpenseModal
          users={users}
          defaultPayerId={viewer.id}
          onClose={() => setAdding(false)}
          onSaved={refresh}
          showToast={showToast}
        />
      )}
      {paying && viewer && (
        <PaymentModal
          {...paying}
          me={viewer.id}
          payeeUpi={users.find((u) => u.id === paying.expense.payer_id)?.upi_id ?? null}
          onClose={() => setPaying(null)}
          onSaved={refresh}
          showToast={showToast}
        />
      )}
      {question && (
        <ConfirmModal
          question={question}
          onClose={() => setQuestion(null)}
          onDone={() => {
            showToast(question.done);
            setQuestion(null);
            refresh();
          }}
        />
      )}
      {toast && <Toast key={toast.id} toast={toast} />}
    </div>
  );
}

function ConfirmModal({ question, onClose, onDone }: { question: Question; onClose: () => void; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    setBusy(true);
    try {
      await question.run();
      onDone();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <Modal
      title={question.title}
      busy={busy}
      error={error}
      onClose={onClose}
      onSubmit={run}
      footer={
        <>
          <button type="button" className="btn quiet" onClick={onClose} disabled={busy}>
            Keep it
          </button>
          <button className="btn destroy" disabled={busy}>
            {question.button}
          </button>
        </>
      }
    >
      <p>{question.text}</p>
    </Modal>
  );
}
