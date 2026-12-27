import { useState } from "react";
import { api } from "../api";
import type { Expense, Share } from "../types";
import { firstName, money } from "../helpers";
import { Modal, Segmented } from "./ui";

interface Props {
  share: Share;
  expense: Expense;
  payeeUpi: string | null;
  me: number;
  onClose: () => void;
  onSaved: () => void;
  showToast: (msg: string, error?: boolean) => void;
}

export function PaymentModal({ share, expense, payeeUpi, me, onClose, onSaved, showToast }: Props) {
  const [method, setMethod] = useState<"upi" | "screenshot">("upi");
  const [upiRef, setUpiRef] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mine = share.user_id === me;
  const payee = firstName(expense.payer_name);

  async function submit() {
    if (method === "upi" && !upiRef.trim()) return setError("Enter the UPI reference number.");
    if (method === "screenshot" && !file) return setError("Attach the payment screenshot.");
    setError(null);
    setSaving(true);
    try {
      const payment = await api.createPayment({
        share_id: share.id,
        method,
        upi_ref: method === "upi" ? upiRef.trim() : undefined,
      });
      if (method === "screenshot" && file) {
        await api
          .uploadProof(payment.id, file)
          .then(() => showToast("Payment recorded."))
          .catch((err: Error) => showToast(`Payment recorded, but the screenshot didn't upload (${err.message}).`, true));
      } else showToast("Payment recorded.");
      onSaved();
      onClose();
    } catch (err) {
      setError((err as Error).message);
      setSaving(false);
    }
  }

  async function copyUpi() {
    try {
      await navigator.clipboard.writeText(payeeUpi!);
      showToast("UPI ID copied.");
    } catch {
      showToast("Couldn't copy it. Press and hold the UPI ID instead.", true);
    }
  }

  return (
    <Modal
      title={mine ? `Pay ${payee}` : `${firstName(share.user_name)}'s payment`}
      dirty={!!(upiRef || file)}
      busy={saving}
      error={error}
      onEdit={() => setError(null)}
      onClose={onClose}
      onSubmit={submit}
      footer={
        <button className="btn big" disabled={saving}>
          {saving ? "Saving…" : mine ? "I've paid" : "Record payment"}
        </button>
      }
    >
      <div className="pay-amount">
        <strong>{money(share.amount)}</strong>
        <span className="muted">for {expense.description}</span>
      </div>

      {mine && payeeUpi && (
        <div className="upi">
          <span>
            <small>{payee}'s UPI ID</small>
            {payeeUpi}
          </span>
          <button type="button" className="btn soft" onClick={copyUpi}>
            Copy
          </button>
        </div>
      )}

      {mine && <p className="muted lead">Pay in your UPI app, then add the reference or a screenshot here.</p>}
      <Segmented
        label="Proof of payment"
        value={method}
        onChange={setMethod}
        options={[
          { value: "upi", label: "UPI reference" },
          { value: "screenshot", label: "Screenshot" },
        ]}
      />
      {method === "upi" ? (
        <label className="field">
          <span>Reference number (UTR)</span>
          <input value={upiRef} onChange={(e) => setUpiRef(e.target.value)} placeholder="4189 2231 0046" />
        </label>
      ) : (
        <label className="field">
          <span>Payment screenshot</span>
          <input type="file" accept="image/*,.pdf" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </label>
      )}
      <p className="muted">
        {mine ? `It's settled once ${payee} confirms the money arrived.` : "Then press Confirm to settle it."}
      </p>
    </Modal>
  );
}
