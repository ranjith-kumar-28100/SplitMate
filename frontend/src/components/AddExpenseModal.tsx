import { useMemo, useState } from "react";
import { api } from "../api";
import type { MessagePreview, User } from "../types";
import { money, openWhatsApp } from "../helpers";

interface Props {
  users: User[];
  defaultPayerId: number | null;
  onClose: () => void;
  onSaved: () => void;
  onError: (msg: string) => void;
  showToast: (msg: string) => void;
}

export function AddExpenseModal({
  users,
  defaultPayerId,
  onClose,
  onSaved,
  onError,
  showToast,
}: Props) {
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [payerId, setPayerId] = useState<number | null>(defaultPayerId ?? users[0]?.id ?? null);
  const [selected, setSelected] = useState<Set<number>>(
    new Set(users.map((u) => u.id)) // default: split among everyone
  );
  const [custom, setCustom] = useState(false);
  const [customAmounts, setCustomAmounts] = useState<Record<number, string>>({});
  const [notes, setNotes] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [notify, setNotify] = useState(true);
  const [saving, setSaving] = useState(false);

  const numericAmount = parseFloat(amount) || 0;

  const equalShare = useMemo(() => {
    const n = selected.size;
    return n > 0 ? numericAmount / n : 0;
  }, [selected, numericAmount]);

  const customTotal = useMemo(
    () =>
      [...selected].reduce((sum, id) => sum + (parseFloat(customAmounts[id] || "0") || 0), 0),
    [selected, customAmounts]
  );

  function toggle(id: number) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function submit() {
    if (!description.trim()) return onError("Please add a description");
    if (numericAmount <= 0) return onError("Enter an amount greater than 0");
    if (!payerId) return onError("Choose who paid");
    if (selected.size === 0) return onError("Select at least one person to split with");
    if (custom && Math.abs(customTotal - numericAmount) > 0.01) {
      return onError(`Custom shares (${money(customTotal)}) must equal the total (${money(numericAmount)})`);
    }

    setSaving(true);
    try {
      const body: Parameters<typeof api.createExpense>[0] = {
        description: description.trim(),
        amount: numericAmount,
        payer_id: payerId,
        notes: notes.trim() || undefined,
      };
      if (custom) {
        body.shares = [...selected].map((id) => ({
          user_id: id,
          amount: parseFloat(customAmounts[id] || "0") || 0,
        }));
      } else {
        body.participant_ids = [...selected];
      }

      const expense = await api.createExpense(body);
      if (file) await api.uploadInvoice(expense.id, file);

      if (notify) {
        const previews: MessagePreview[] = await api.notifyExpense(expense.id);
        const unsent = previews.filter((p) => !p.sent);
        if (unsent.length > 0) {
          // "link" provider: open WhatsApp for each participant to send.
          unsent.forEach((p) => openWhatsApp(p.whatsapp_url));
          showToast(`Opened WhatsApp for ${unsent.length} member(s) to send their share.`);
        } else if (previews.length > 0) {
          showToast(`Sent WhatsApp messages to ${previews.length} member(s).`);
        }
      }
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
        <h3>Add an expense</h3>

        <div className="field">
          <label>What was it for?</label>
          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Dinner at Toit"
            autoFocus
          />
        </div>

        <div className="grid cols-2">
          <div className="field">
            <label>Amount (₹)</label>
            <input
              type="number"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
              min="0"
              step="0.01"
            />
          </div>
          <div className="field">
            <label>Paid by</label>
            <select value={payerId ?? ""} onChange={(e) => setPayerId(Number(e.target.value))}>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="field">
          <label style={{ display: "flex", justifyContent: "space-between" }}>
            <span>Split between</span>
            <label className="muted" style={{ display: "flex", gap: 6, alignItems: "center" }}>
              <input
                type="checkbox"
                checked={custom}
                onChange={(e) => setCustom(e.target.checked)}
                style={{ width: 16, height: 16 }}
              />
              custom amounts
            </label>
          </label>
          <div className="checklist">
            {users.map((u) => (
              <label className="check-item" key={u.id}>
                <input
                  type="checkbox"
                  checked={selected.has(u.id)}
                  onChange={() => toggle(u.id)}
                />
                <span>{u.name}</span>
                {custom ? (
                  <input
                    className="split-amt"
                    type="number"
                    placeholder="0.00"
                    disabled={!selected.has(u.id)}
                    value={customAmounts[u.id] ?? ""}
                    onChange={(e) =>
                      setCustomAmounts((prev) => ({ ...prev, [u.id]: e.target.value }))
                    }
                  />
                ) : (
                  selected.has(u.id) && (
                    <span className="muted split-amt" style={{ textAlign: "right" }}>
                      {money(equalShare)}
                    </span>
                  )
                )}
              </label>
            ))}
          </div>
          {custom && (
            <div className="help">
              Custom total: {money(customTotal)} / {money(numericAmount)}
            </div>
          )}
        </div>

        <div className="field">
          <label>Invoice / receipt (optional)</label>
          <input
            type="file"
            accept="image/*,.pdf"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
        </div>

        <div className="field">
          <label>Notes (optional)</label>
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
        </div>

        <label className="check-item" style={{ paddingLeft: 0 }}>
          <input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} />
          <span>Notify participants on WhatsApp about their share</span>
        </label>

        <div className="modal-actions">
          <button className="btn ghost" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button className="btn" onClick={submit} disabled={saving}>
            {saving ? "Saving…" : "Add expense"}
          </button>
        </div>
      </div>
    </div>
  );
}
