import type { Expense, Share } from "../types";
import { firstName, money, pendingPayment } from "../helpers";

export interface ShareActions {
  pay: (expense: Expense, share: Share) => void;
  remind: (share: Share) => void;
  confirm: (paymentId: number) => void;
}

interface Props extends ShareActions {
  expense: Expense;
  share: Share;
  me: number;
}

/** What happened to one share, and only the buttons that are this person's to press. */
export function ShareStatus({ expense, share, me, pay, remind, confirm }: Props) {
  const mine = share.user_id === me;
  const owedToMe = expense.payer_id === me;
  const pending = pendingPayment(share);

  if (share.user_id === expense.payer_id) return <span className="status">Paid the bill</span>;
  if (share.settled) return <span className="status good">Settled</span>;

  if (pending) {
    return (
      <div className="share-actions">
        <span className="status wait">
          {owedToMe ? "Says it's paid" : `Waiting for ${firstName(expense.payer_name)} to confirm`}
          {pending.upi_ref && <small>Ref {pending.upi_ref}</small>}
        </span>
        {pending.proof_url && (
          <a className="btn quiet" href={pending.proof_url} target="_blank" rel="noreferrer">
            See proof
          </a>
        )}
        {owedToMe && (
          <button type="button" className="btn" onClick={() => confirm(pending.id)}>
            Confirm
          </button>
        )}
      </div>
    );
  }

  if (mine) {
    return (
      <button type="button" className="btn" onClick={() => pay(expense, share)}>
        Pay {money(share.amount)}
      </button>
    );
  }
  if (owedToMe) {
    return (
      <div className="share-actions">
        <button type="button" className="btn quiet" onClick={() => pay(expense, share)}>
          Mark as paid
        </button>
        <button type="button" className="btn soft" onClick={() => remind(share)}>
          Remind
        </button>
      </div>
    );
  }
  return <span className="status">Not paid yet</span>;
}
