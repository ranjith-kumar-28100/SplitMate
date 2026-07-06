import { useEffect, useState } from "react";
import { api } from "../api";
import type { User, UserBalance } from "../types";
import { initials, money } from "../helpers";

interface Props {
  currentUser: User | null;
  onError: (msg: string) => void;
}

export function Dashboard({ currentUser, onError }: Props) {
  const [balance, setBalance] = useState<UserBalance | null>(null);
  const [all, setAll] = useState<UserBalance[]>([]);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const allB = await api.allBalances();
        if (!active) return;
        setAll(allB);
        setBalance(currentUser ? allB.find((b) => b.user_id === currentUser.id) ?? null : null);
      } catch (err) {
        onError((err as Error).message);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [currentUser, onError]);

  if (!currentUser) {
    return (
      <div className="empty">
        Add your first member in the <strong>Members</strong> tab to get started.
      </div>
    );
  }

  return (
    <>
      <div className="grid cols-3">
        <div className="card stat">
          <span className="label">You are owed</span>
          <span className="value pos">{money(balance?.you_are_owed ?? 0)}</span>
        </div>
        <div className="card stat">
          <span className="label">You owe</span>
          <span className="value neg">{money(balance?.you_owe ?? 0)}</span>
        </div>
        <div className="card stat">
          <span className="label">Net balance</span>
          <span className={`value ${(balance?.net ?? 0) >= 0 ? "pos" : "neg"}`}>
            {money(balance?.net ?? 0)}
          </span>
        </div>
      </div>

      <div className="grid cols-2" style={{ marginTop: 16 }}>
        <div className="card stat">
          <span className="label">Total you've paid</span>
          <span className="value">{money(balance?.total_paid ?? 0)}</span>
        </div>
        <div className="card stat">
          <span className="label">Your total share</span>
          <span className="value">{money(balance?.total_share ?? 0)}</span>
        </div>
      </div>

      <div className="section-title">
        <h2>Who owes whom ({currentUser.name})</h2>
      </div>
      <div className="card">
        {balance && balance.breakdown.length > 0 ? (
          <div className="list">
            {balance.breakdown.map((b) => (
              <div className="row" key={b.user_id}>
                <div className="row" style={{ gap: 10 }}>
                  <div className="avatar">{initials(b.user_name)}</div>
                  <div>
                    <div>{b.user_name}</div>
                    <div className="muted">
                      {b.net > 0 ? `owes you` : `you owe them`}
                    </div>
                  </div>
                </div>
                <span className={`value ${b.net >= 0 ? "pos" : "neg"}`} style={{ fontSize: 18 }}>
                  {money(Math.abs(b.net))}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <div className="empty">All settled up here. 🎉</div>
        )}
      </div>

      <div className="section-title">
        <h2>Group overview</h2>
      </div>
      <div className="card">
        <div className="list">
          {all.map((b) => (
            <div className="row" key={b.user_id}>
              <div className="row" style={{ gap: 10 }}>
                <div className="avatar">{initials(b.user_name)}</div>
                <div>{b.user_name}</div>
              </div>
              <span className={`pill ${b.net > 0 ? "green" : b.net < 0 ? "red" : "grey"}`}>
                {b.net > 0 ? `gets back ${money(b.net)}` : b.net < 0 ? `owes ${money(-b.net)}` : "settled"}
              </span>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
