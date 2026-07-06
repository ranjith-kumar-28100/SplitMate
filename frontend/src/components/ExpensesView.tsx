import { useState } from "react";
import { api } from "../api";
import type { Expense, Share, User } from "../types";
import { formatDate, money, openWhatsApp } from "../helpers";
import { AddExpenseModal } from "./AddExpenseModal";
import { PaymentModal } from "./PaymentModal";

interface Props {
  users: User[];
  expenses: Expense[];
  currentUser: User | null;
  onChange: () => void;
  onError: (msg: string) => void;
  showToast: (msg: string) => void;
}

export function ExpensesView({ users, expenses, currentUser, onChange, onError, showToast }: Props) {
  const [showAdd, setShowAdd] = useState(false);
  const [payingShare, setPayingShare] = useState<{ share: Share; expense: Expense } | null>(null);

  async function remind(shareId: number) {
    try {
      const preview = await api.notifyShare(shareId);
      if (preview.sent) showToast(`Reminder sent to ${preview.to_name}.`);
      else openWhatsApp(preview.whatsapp_url);
    } catch (err) {
      onError((err as Error).message);
    }
  }

  async function confirmReceived(paymentId: number) {
    try {
      await api.confirmPayment(paymentId);
      showToast("Payment confirmed — share settled.");
      onChange();
    } catch (err) {
      onError((err as Error).message);
    }
  }

  async function removeExpense(id: number) {
    if (!window.confirm("Delete this expense?")) return;
    try {
      await api.deleteExpense(id);
      onChange();
    } catch (err) {
      onError((err as Error).message);
    }
  }

  return (
    <>
      <div className="section-title">
        <h2>Expenses</h2>
        <button className="btn" onClick={() => setShowAdd(true)} disabled={users.length === 0}>
          + Add expense
        </button>
      </div>

      {users.length === 0 && (
        <div className="empty">Add members first, then you can log expenses.</div>
      )}

      {users.length > 0 && expenses.length === 0 && (
        <div className="empty">No expenses yet. Add your first shared expense.</div>
      )}

      <div className="list">
        {expenses.map((exp) => (
          <div className="expense" key={exp.id}>
            <div className="head">
              <div>
                <div className="title">{exp.description}</div>
                <div className="muted">
                  {exp.payer_name} paid · {formatDate(exp.created_at)}
                  {exp.invoice_url && (
                    <>
                      {" · "}
                      <a href={exp.invoice_url} target="_blank" rel="noreferrer">
                        view receipt
                      </a>
                    </>
                  )}
                </div>
                {exp.notes && <div className="muted" style={{ marginTop: 4 }}>{exp.notes}</div>}
              </div>
              <div style={{ textAlign: "right" }}>
                <div className="amount">{money(exp.amount)}</div>
                <button
                  className="btn danger sm"
                  style={{ marginTop: 6 }}
                  onClick={() => removeExpense(exp.id)}
                >
                  Delete
                </button>
              </div>
            </div>

            <div className="shares">
              {exp.shares.map((share) => {
                const isPayer = share.user_id === exp.payer_id;
                const pending = share.payments.find((p) => p.status === "pending");
                return (
                  <div className="share-row" key={share.id}>
                    <span>
                      {share.user_name}
                      {isPayer && <span className="muted"> (paid)</span>} · {money(share.amount)}
                    </span>
                    <div className="share-actions">
                      {isPayer ? (
                        <span className="pill grey">payer</span>
                      ) : share.settled ? (
                        <span className="pill green">settled</span>
                      ) : pending ? (
                        <>
                          <span className="pill amber">
                            submitted{pending.upi_ref ? ` · ${pending.upi_ref}` : ""}
                          </span>
                          {pending.proof_url && (
                            <a
                              className="btn ghost sm"
                              href={pending.proof_url}
                              target="_blank"
                              rel="noreferrer"
                            >
                              proof
                            </a>
                          )}
                          <button className="btn sm" onClick={() => confirmReceived(pending.id)}>
                            Confirm received
                          </button>
                        </>
                      ) : (
                        <>
                          <span className="pill red">owes</span>
                          <button className="btn wa sm" onClick={() => remind(share.id)}>
                            Remind
                          </button>
                          <button
                            className="btn sm"
                            onClick={() => setPayingShare({ share, expense: exp })}
                          >
                            Record payment
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {showAdd && (
        <AddExpenseModal
          users={users}
          defaultPayerId={currentUser?.id ?? null}
          onClose={() => setShowAdd(false)}
          onSaved={onChange}
          onError={onError}
          showToast={showToast}
        />
      )}

      {payingShare && (
        <PaymentModal
          share={payingShare.share}
          payeeName={payingShare.expense.payer_name}
          payeeUpi={users.find((u) => u.id === payingShare.expense.payer_id)?.upi_id ?? null}
          onClose={() => setPayingShare(null)}
          onSaved={onChange}
          onError={onError}
        />
      )}
    </>
  );
}
