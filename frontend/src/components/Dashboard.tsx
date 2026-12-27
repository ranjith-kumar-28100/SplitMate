import { useEffect, useState } from "react";
import { api } from "../api";
import type { Expense, User, UserBalance } from "../types";
import { firstName, formatDate, money, openItems } from "../helpers";
import { Avatar, Modal } from "./ui";
import { ShareStatus, type ShareActions } from "./ShareStatus";

interface Props {
  currentUser: User;
  expenses: Expense[];
  actions: ShareActions;
  onError: (msg: string) => void;
}

export function Dashboard({ currentUser, expenses, actions, onError }: Props) {
  const [all, setAll] = useState<UserBalance[] | null>(null);
  const [openPerson, setOpenPerson] = useState<number | null>(null);
  const me = currentUser.id;

  // "expenses" is a new list after every refresh, so balances reload with it.
  useEffect(() => {
    let active = true;
    api
      .allBalances()
      .then((b) => active && setAll(b))
      .catch((err: Error) => active && onError(err.message));
    return () => {
      active = false;
    };
  }, [expenses, onError]);

  const balance = all?.find((b) => b.user_id === me);
  if (!all || !balance) return <p className="empty">Loading balances…</p>;

  const { net, you_are_owed: owed, you_owe: owe } = balance;
  const tone = net > 0 ? "good" : net < 0 ? "bad" : "even";
  const person = all.find((b) => b.user_id === openPerson);
  const items = person ? openItems(expenses, me, person.user_id) : [];

  function personButton(otherId: number, otherNet: number) {
    const open = openItems(expenses, me, otherId);
    const toConfirm = open.some((i) => i.direction === "get" && i.pending);
    const toPay = open.filter((i) => i.direction === "pay" && !i.pending);
    const toRemind = open.filter((i) => i.direction === "get" && !i.pending);
    const sheet = () => setOpenPerson(otherId);

    if (toConfirm)
      return (
        <button className="btn" onClick={sheet}>
          Confirm
        </button>
      );
    if (otherNet < 0 && toPay.length > 0)
      return (
        <button
          className="btn"
          onClick={() => (open.length === 1 ? actions.pay(toPay[0].expense, toPay[0].share) : sheet())}
        >
          Pay
        </button>
      );
    if (otherNet > 0 && toRemind.length > 0)
      return (
        <button
          className="btn soft"
          onClick={() => (open.length === 1 ? actions.remind(toRemind[0].share) : sheet())}
        >
          Remind
        </button>
      );
    return (
      <button className="btn quiet" onClick={sheet}>
        Waiting
      </button>
    );
  }

  return (
    <>
      <section className={`summary ${tone}`} aria-label="Your balance">
        <p>{net > 0 ? "You get back" : net < 0 ? "You need to pay" : "You're all square"}</p>
        <strong>{money(Math.abs(net))}</strong>
        {owed + owe > 0 && (
          <>
            <div className="split-bar" aria-hidden="true">
              {owed > 0 && <span className="in" style={{ flexGrow: owed }} />}
              {owe > 0 && <span className="out" style={{ flexGrow: owe }} />}
            </div>
            <dl>
              <div>
                <dt>Coming to you</dt>
                <dd>{money(owed)}</dd>
              </div>
              <div>
                <dt>You owe</dt>
                <dd>{money(owe)}</dd>
              </div>
            </dl>
          </>
        )}
      </section>

      <div className="columns">
        <section>
          <h2>Between you and friends</h2>
          <div className="card rows">
            {balance.breakdown.length === 0 && (
              <p className="empty">Nothing to settle. You and your friends are even.</p>
            )}
            {[...balance.breakdown]
              .sort((a, b) => a.net - b.net)
              .map((b) => (
                <div className="row" key={b.user_id}>
                  <Avatar id={b.user_id} name={b.user_name} />
                  <button className="row-main link" onClick={() => setOpenPerson(b.user_id)}>
                    <span className="name">{b.user_name}</span>
                    <span className={b.net > 0 ? "sub good" : "sub bad"}>
                      {b.net > 0 ? "owes you" : "you owe"} <b>{money(Math.abs(b.net))}</b>
                    </span>
                  </button>
                  {personButton(b.user_id, b.net)}
                </div>
              ))}
          </div>
        </section>

        <section>
          <h2>Everyone</h2>
          <div className="card rows compact">
            {all.map((b) => (
              <div className="row" key={b.user_id}>
                <Avatar id={b.user_id} name={b.user_name} />
                <span className="row-main name">
                  {b.user_name}
                  {b.user_id === me && <span className="muted"> (you)</span>}
                </span>
                <span className={`end ${b.net > 0 ? "good" : b.net < 0 ? "bad" : "muted"}`}>
                  {b.net === 0 ? "even" : b.net > 0 ? "gets " : "owes "}
                  {b.net !== 0 && <b>{money(Math.abs(b.net))}</b>}
                </span>
              </div>
            ))}
          </div>
          <p className="footnote">
            You've paid {money(balance.total_paid)} for the group so far. Your own share of everything is{" "}
            {money(balance.total_share)}.
          </p>
        </section>
      </div>

      {person && (
        <Modal title={`You and ${firstName(person.user_name)}`} onClose={() => setOpenPerson(null)}>
          {items.length === 0 && <p className="empty">Nothing left to settle.</p>}
          <div className="rows">
            {items.map(({ expense, share, direction }) => (
              <div className="row wrap" key={share.id}>
                <div className="row-main">
                  <span className="name">{expense.description}</span>
                  <span className={direction === "get" ? "sub good" : "sub bad"}>
                    {direction === "get" ? "owes you" : "you owe"} <b>{money(share.amount)}</b>
                    <span className="muted"> · {formatDate(expense.created_at)}</span>
                  </span>
                </div>
                <ShareStatus
                  expense={expense}
                  share={share}
                  me={me}
                  {...actions}
                  pay={(e, s) => {
                    setOpenPerson(null);
                    actions.pay(e, s);
                  }}
                />
              </div>
            ))}
          </div>
        </Modal>
      )}
    </>
  );
}
