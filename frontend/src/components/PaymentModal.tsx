import { useState } from "react";
import { api } from "../api";
import type { Share } from "../types";
import { money } from "../helpers";

interface Props {
  share: Share;
  payeeName: string;
  payeeUpi: string | null;
  onClose: () => void;
  onSaved: () => void;
  onError: (msg: string) => void;
}

export function PaymentModal({ share, payeeName, payeeUpi, onClose, onSaved, onError }: Props) {
  const [method, setMethod] = useState<"upi" | "screenshot">("upi");
  const [upiRef, setUpiRef] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit() {
    if (method === "upi" && !upiRef.trim()) {
      return onError("Enter the UPI reference / transaction id");
    }
    if (method === "screenshot" && !file) {
      return onError("Attach a payment screenshot");
    }
    setSaving(true);
    try {
      const payment = await api.createPayment({
        share_id: share.id,
        method,
        upi_ref: method === "upi" ? upiRef.trim() : undefined,
      });
      if (file) await api.uploadProof(payment.id, file);
      onSaved();
      onClose();
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h3>Record payment · {money(share.amount)}</h3>
        <p className="muted" style={{ marginTop: -8 }}>
          {share.user_name} → {payeeName}
          {payeeUpi ? ` · UPI: ${payeeUpi}` : ""}
        </p>

        <div className="field">
          <label>How was it paid?</label>
          <div className="row" style={{ gap: 8 }}>
            <button
              className={`btn ${method === "upi" ? "" : "ghost"}`}
              onClick={() => setMethod("upi")}
              style={{ flex: 1 }}
            >
              UPI reference
            </button>
            <button
              className={`btn ${method === "screenshot" ? "" : "ghost"}`}
              onClick={() => setMethod("screenshot")}
              style={{ flex: 1 }}
            >
              Screenshot
            </button>
          </div>
        </div>

        {method === "upi" ? (
          <div className="field">
            <label>UPI / transaction reference</label>
            <input
              value={upiRef}
              onChange={(e) => setUpiRef(e.target.value)}
              placeholder="e.g. 4189XXXXXX or UTR"
              autoFocus
            />
          </div>
        ) : (
          <div className="field">
            <label>Payment screenshot</label>
            <input
              type="file"
              accept="image/*,.pdf"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
          </div>
        )}

        <p className="help">
          This marks the share as <strong>submitted</strong>. {payeeName} confirms it to settle.
        </p>

        <div className="modal-actions">
          <button className="btn ghost" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button className="btn" onClick={submit} disabled={saving}>
            {saving ? "Saving…" : "Submit payment"}
          </button>
        </div>
      </div>
    </div>
  );
}
