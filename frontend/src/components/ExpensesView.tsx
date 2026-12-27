import { useState } from "react";
import type { Expense } from "../types";
import { firstName, formatDate, money, pendingPayment } from "../helpers";
import { Avatar, Icon } from "./ui";
import { ShareStatus, type ShareActions } from "./ShareStatus";

interface Props {
  expenses: Expense[];
  me: number;
  actions: ShareActions;
  onAdd: () => void;
  onDelete: (expense: Expense) => void;
}

/** One line on where you stand in an expense. */
function standing(exp: Expense, me: number): { text: string; amount?: number; tone: string } {
  if (exp.payer_id === me) {
    const open = exp.shares.filter((s) => s.user_id !== me && !s.settled);
    if (open.length === 0) return { text: "All settled", tone: "good" };
    return { text: "You get back", amount: open.reduce((t, s) => t + s.amount, 0), tone: "good" };
  }
  const mine = exp.shares.find((s) => s.user_id === me);
  if (!mine) return { text: "Not in this one", tone: "muted" };
  if (mine.settled) return { text: "You've paid", amount: mine.amount, tone: "muted" };
  if (pendingPayment(mine)) return { text: "Waiting", amount: mine.amount, tone: "wait" };
  return { text: "You owe", amount: mine.amount, tone: "bad" };
}

function monthOf(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, { month: "long", year: "numeric" });
}

export function ExpensesView({ expenses, me, actions, onAdd, onDelete }: Props) {
  const [openId, setOpenId] = useState<number | null>(null);

  if (expenses.length === 0) {
    return (
      <div className="card empty">
        <h2>No expenses yet</h2>
        <p>Add the first thing someone paid for, and SplitMate works out who owes what.</p>
        <button className="btn" onClick={onAdd}>
          Add expense
        </button>
      </div>
    );
  }

  const months = [...new Set(expenses.map((e) => monthOf(e.created_at)))];

  return (
    <>
      {months.map((month) => (
        <section key={month}>
          <h2>{month}</h2>
          <div className="card rows flush">
            {expenses
              .filter((e) => monthOf(e.created_at) === month)
              .map((exp) => {
                const open = openId === exp.id;
                const st = standing(exp, me);
                return (
                  <article className="expense" key={exp.id}>
                    <button
                      className="expense-head"
                      aria-expanded={open}
                      aria-controls={`expense-${exp.id}`}
                      onClick={() => setOpenId(open ? null : exp.id)}
                    >
                      <Avatar id={exp.payer_id} name={exp.payer_name} />
                      <span className="row-main">
                        <span className="name">{exp.description}</span>
                        <span className="sub muted">
                          {exp.payer_id === me ? "You" : firstName(exp.payer_name)} paid {money(exp.amount)}
                        </span>
                      </span>
                      <span className={`standing ${st.tone}`}>
                        <span>{st.text}</span>
                        {st.amount !== undefined && <b>{money(st.amount)}</b>}
                      </span>
                      <Icon name="chevron" />
                    </button>

                    {open && (
                      <div className="expense-body" id={`expense-${exp.id}`}>
                        {exp.notes && <p className="note">{exp.notes}</p>}
                        <div className="rows">
                          {exp.shares.map((share) => (
                            <div className="row wrap" key={share.id}>
                              <span className="row-main">
                                <span className="name">
                                  {share.user_name}
                                  {share.user_id === me && <span className="muted"> (you)</span>}
                                </span>
                                <span className="sub muted">{money(share.amount)}</span>
                              </span>
                              <ShareStatus expense={exp} share={share} me={me} {...actions} />
                            </div>
                          ))}
                        </div>
                        <div className="expense-foot">
                          <span className="muted">{formatDate(exp.created_at)}</span>
                          {exp.invoice_url && (
                            <a className="btn quiet" href={exp.invoice_url} target="_blank" rel="noreferrer">
                              View receipt
                            </a>
                          )}
                          <button className="btn quiet danger" onClick={() => onDelete(exp)}>
                            Delete expense
                          </button>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
          </div>
        </section>
      ))}
    </>
  );
}
